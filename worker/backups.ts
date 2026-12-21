import { DB, HttpError, now, id } from "./db";
import { admin, type Actor } from "./auth";
import { storage } from "./files";
import {
  boardBackupKinds,
  protectedBackupKinds,
  backupSafe,
} from "../shared/backup";
import { localDate } from "../shared/model";

type Job = {
  id: string;
  startedAt: string;
  month: string;
  by: string;
  stage: number;
  after: string;
  leaseUntil: string;
  blocked?: boolean;
  error?: string;
};
export type BackupInfo = {
  id: string;
  createdAt: string;
  size: number;
  by: string;
};
const objectPath = (key: string) => `/object/gestao/backups/${key}.json`;
const month = () => localDate().slice(0, 7);
const emptyBackup = (startedAt: string) => ({
  version: 1,
  exportedAt: startedAt,
  boards: [],
  members: [],
  teams: [],
  collections: {},
  protectedCollections: {},
});

export async function startBackup(db: DB, by: string) {
  const existing = await db.versioned<Job>("scheduler/backup");
  if (existing?.data.id && !existing.data.blocked)
    return { id: existing.data.id, running: true };
  const job: Job = {
    id: existing?.data.blocked ? existing.data.id : id(),
    startedAt: now(),
    month: month(),
    by,
    stage: 0,
    after: "",
    leaseUntil: "",
    blocked: false,
    error: "",
  };
  await db.commit([
    {
      path: "scheduler/backup",
      data: job,
      ...(existing ? { updateTime: existing.updateTime } : { create: true }),
    },
  ]);
  return { id: job.id, running: true };
}

// One collection page per cron tick. No unbounded loop or 50-subrequest overflow.
// Staging is private and never appears in the download list until complete.
export async function tickBackup(db: DB) {
  if (!db.env.SUPABASE_URL || !db.env.SUPABASE_SERVICE_ROLE_KEY) return;
  let prior = await db.versioned<Job>("scheduler/backup");
  if (!prior?.data.id) {
    if ((await db.get<any>("scheduler/backupMonth"))?.month === month()) return;
    await startBackup(db, "cron");
    prior = await db.versioned<Job>("scheduler/backup");
  }
  if (!prior || prior.data.blocked || prior.data.leaseUntil > now()) return;
  const job = {
    ...prior.data,
    leaseUntil: new Date(Date.now() + 120000).toISOString(),
  };
  try {
    await db.commit([
      { path: "scheduler/backup", data: job, updateTime: prior.updateTime },
    ]);
  } catch (error) {
    if (error instanceof HttpError && error.status === 409) return;
    throw error;
  }
  try {
    const data: any =
      job.stage === 0 && !job.after
        ? emptyBackup(job.startedAt)
        : await (await storage(db, objectPath(job.id))).json();
    const sources = [
      "members",
      "teams",
      "boards",
      ...protectedBackupKinds,
      ...data.boards.flatMap((b: any) =>
        boardBackupKinds.map((kind) => `boards/${b.id}/${kind}`),
      ),
    ];
    const source = sources[job.stage];
    if (source) {
      const rows = await db.scan<any>(source, 100, job.after);
      let target: any[];
      if (["members", "teams", "boards"].includes(source))
        target = data[source];
      else if (!source.includes("/"))
        target = data.protectedCollections[source] ??= [];
      else {
        const [, boardId, kind] = source.split("/");
        target = (data.collections[boardId] ??= {})[kind] ??= [];
      }
      // Replace the page on retries after a successful upload but failed checkpoint.
      const ids = new Set(rows.map((r: any) => r.id));
      const merged = [
        ...target.filter((r: any) => !ids.has(r.id)),
        ...backupSafe(rows),
      ];
      target.splice(0, target.length, ...merged);
      if (rows.length === 100) job.after = rows.at(-1)!.id;
      else {
        job.stage++;
        job.after = "";
      }
      const text = JSON.stringify(data);
      const size = new TextEncoder().encode(text).byteLength;
      if (size > 10 * 1024 * 1024)
        throw new HttpError(
          413,
          "Backup excedeu 10 MB. Exporte manualmente e revise a cota gratuita.",
        );
      await storage(db, objectPath(job.id), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-upsert": "true" },
        body: text,
      });
      await db.set("scheduler/backup", { ...job, leaseUntil: "" });
      return;
    }
    const size = new TextEncoder().encode(JSON.stringify(data)).byteLength;
    await db.set(`backups/${job.id}`, {
      id: job.id,
      createdAt: now(),
      size,
      by: job.by,
    });
    // Keep exactly the latest three completed copies. Delete object before metadata.
    const copies = (await db.list<BackupInfo>("backups", 100)).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    for (const old of copies.slice(3)) {
      await storage(db, "/object/gestao", {
        method: "DELETE",
        body: JSON.stringify({ prefixes: [`backups/${old.id}.json`] }),
      });
      await db.remove(`backups/${old.id}`);
    }
    await db.set("scheduler/backupMonth", { month: job.month });
    await db.set("scheduler/backup", { id: "" });
  } catch (error) {
    await db.set("scheduler/backup", {
      ...prior.data,
      leaseUntil: "",
      errorAt: now(),
      blocked: error instanceof HttpError && error.status === 413,
      error:
        error instanceof HttpError
          ? error.message
          : "Falha temporária; nova tentativa no próximo ciclo.",
    });
    throw error;
  }
}

export async function backupRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  if (!/^\/backups(?:\/[^/]+)?$/.test(path)) return null;
  admin(actor);
  if (actor.member.department && actor.member.department !== "Mesa")
    throw new HttpError(403, "Backup exclusivo da mesa.");
  if (path === "/backups" && request.method === "POST")
    return Response.json(await startBackup(db, actor.uid), { status: 202 });
  if (path === "/backups" && request.method === "GET") {
    const copies = (await db.list<BackupInfo>("backups", 100)).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    const job = await db.get<any>("scheduler/backup");
    return Response.json(
      {
        copies,
        running: !!job?.id && !job?.blocked,
        error: job?.error ?? "",
        configured: !!db.env.SUPABASE_URL && !!db.env.SUPABASE_SERVICE_ROLE_KEY,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const key = path.slice(9);
  if (request.method === "GET" && /^[\w-]{1,180}$/.test(key)) {
    if (!(await db.get(`backups/${key}`)))
      throw new HttpError(404, "Backup não encontrado.");
    const stored = await storage(db, objectPath(key));
    return new Response(stored.body, {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="farol-backup-${key}.json"`,
        "Cache-Control": "no-store",
      },
    });
  }
  throw new HttpError(405, "Método não permitido.");
}
