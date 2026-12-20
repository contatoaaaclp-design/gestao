import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { adminDb } from "./admin";
import { seedMarine } from "./seed-marine";
import { digest, now } from "../worker/db";
import { type Board, type Item, newItem, statuses } from "../shared/model";
import { departments } from "../shared/marine";
const targetIds: Record<string, string> = {
  "primeiro-semestre-2027": "semestre-1",
  "segundo-semestre-2027": "semestre-2",
  "copa-unesp-2027-sao-vicente": "copa-unesp",
  "inter-2027": "inter",
  "atas-e-reunioes-2027": "atas",
  "marketing-e-instagram-2027": "marketing-instagram",
};
const sourceItem = z
  .object({
    external_id: z.string().min(1),
    title: z.string().min(1).max(240),
    group: z.string().min(1),
    responsavel: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    prazo: z.string().nullable().optional(),
    diretoria: z.string().nullable().optional(),
    notas: z.string().nullable().optional(),
    link: z.string().nullable().optional(),
  })
  .passthrough();
const sourceSchema = z
  .object({
    boards: z.array(
      z.object({
        name: z.string(),
        slug: z.string(),
        item_count: z.number().int(),
        items: z.array(sourceItem),
      }),
    ),
    total_items: z.literal(73),
  })
  .passthrough();
export async function mapMarineItem(
  source: z.infer<typeof sourceItem>,
  board: Board,
  datePolicy: "confirm" | "tasks",
) {
  const id = "import-" + (await digest(source.external_id)).slice(0, 40);
  const item: Item = {
    ...newItem(board.id, source.title, source.group),
    id,
    department: departments.includes(source.diretoria as any)
      ? source.diretoria!
      : "",
    values: { notes: source.notas ?? "", link: source.link ?? "" },
    description: "",
    status: statuses.includes(source.status as any)
      ? (source.status as Item["status"])
      : "Não iniciado",
  };
  const date = (source.prazo ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)))
    item.due = datePolicy === "confirm" && date.startsWith("2027-") ? "" : date;
  if (!item.due)
    item.description =
      "Prazo e data a confirmar. Nenhum evento criado na Agenda.";
  if(source.status && !statuses.includes(source.status as any)) item.description += `\nStatus original '${source.status}': correspondência a confirmar.`;
  if(source.responsavel) item.description += "\nResponsável de origem sem correspondência de conta: a confirmar.";
  if (board.id === "marine-2027-atas") {
    const date = source.title.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
    if (date) item.meetingDate = `${date[3]}-${date[2]}-${date[1]}`;
  }
  return item;
}
export async function importMarine(
  file: string,
  apply = false,
  datePolicy?: "confirm" | "tasks",
) {
  const source = sourceSchema.parse(
    JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")),
  );
  const count = source.boards.reduce((n, b) => n + b.items.length, 0);
  const ids = source.boards.flatMap((b) => b.items.map((i) => i.external_id));
  if (
    source.boards.length !== 6 ||
    count !== 73 ||
    new Set(ids).size !== 73 ||
    source.boards.some(
      (b) => !targetIds[b.slug] || b.item_count !== b.items.length,
    )
  )
    throw Error(
      "Contagens, quadros ou IDs inválidos; importação interrompida antes de gravar.",
    );
  const dateConflicts = source.boards.flatMap((b) =>
    b.items
      .filter((i) => i.prazo?.startsWith("2027-"))
      .map((i) => ({ board: b.name, item: i.title, originalDue: i.prazo })),
  );
  const unresolved = source.boards.flatMap((b) =>
    b.items
      .filter(
        (i) =>
          !statuses.includes(i.status as any) ||
          i.responsavel ||
          (i.diretoria && !departments.includes(i.diretoria as any)),
      )
      .map((i) => ({
        board: b.name,
        item: i.title,
        status: i.status,
        responsible: i.responsavel,
        department: i.diretoria,
      })),
  );
  await mkdir(".migration", { recursive: true });
  if (!apply) {
    const report = {
      mode: "dry-run",
      boards: source.boards.map((b) => ({
        name: b.name,
        targetBoardId: `marine-2027-${targetIds[b.slug]}`,
        expected: b.item_count,
      })),
      items: count,
      dateConflicts,
      unresolved,
      warnings: source.warnings ?? [],
      financialFields:
        "extra_monday preservado apenas em migrationSources (mesa), fora das células compartilhadas",
    };
    await writeFile(
      ".migration/marine-dry-run.json",
      JSON.stringify(report, null, 2),
    );
    return report;
  }
  if (dateConflicts.length && !datePolicy)
    throw Error(
      "Escolha --date-policy=confirm (sem prazo 2027) ou --date-policy=tasks (preservar como prazo de tarefa), após revisar o relatório.",
    );
  const db = await adminDb();
  await seedMarine(db);
  const counts = [];
  for (const b of source.boards) {
    const board = (await db.get<Board>(
      `boards/marine-2027-${targetIds[b.slug]}`,
    ))!;
    const groups = [
      ...new Set([...board.groups, ...b.items.map((i) => i.group)]),
    ];
    if (JSON.stringify(groups) !== JSON.stringify(board.groups)) {
      board.groups = groups;
      board.updatedAt = now();
      await db.set(`boards/${board.id}`, board);
    }
    let created = 0,
      existing = 0,
      verified = 0;
    for (const raw of b.items) {
      const item = await mapMarineItem(raw, board, datePolicy ?? "confirm");
      const path = `boards/${board.id}/items/${item.id}`;
      if (await db.get(path)) existing++;
      else {
        await db.commit([{ path, data: item, create: true }]);
        created++;
      }
      // Original source can contain budgets. It is never stored in a shared item.
      const sourcePath = `migrationSources/${item.id}`;
      if (!(await db.get(sourcePath)))
        await db.commit([
          {
            path: sourcePath,
            data: {
              id: item.id,
              boardId: board.id,
              original: raw,
              importedAt: now(),
            },
            create: true,
          },
        ]);
      if (await db.get(path)) verified++;
    }
    counts.push({
      boardId: board.id,
      name: board.name,
      expected: b.item_count,
      created,
      existing,
      verified,
      match: verified === b.item_count,
    });
  }
  const report = {
    id: "marine-2027",
    mode: "applied",
    source: String(source.source ?? "arquivo informado"),
    finishedAt: now(),
    datePolicy,
    counts,
    totalExpected: 73,
    totalVerified: counts.reduce((n, b) => n + b.verified, 0),
    match: counts.every((b) => b.match),
    unresolved,
    dateConflicts,
    notes:
      "Responsáveis sem UID permanecem a confirmar. Dados originais e campos financeiros preservados em migrationSources, exclusivos da mesa. Eventos Google não foram criados.",
  };
  await db.set("migrationReports/marine-2027", report);
  await writeFile(
    ".migration/marine-report.json",
    JSON.stringify(report, null, 2),
  );
  return report;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = process.argv[2];
  if (!file) throw Error("Informe o caminho do JSON exportado.");
  const policy = process.argv
    .find((a) => a.startsWith("--date-policy="))
    ?.split("=")[1];
  if (policy && !["confirm", "tasks"].includes(policy))
    throw Error("Política de datas inválida.");
  importMarine(file, process.argv.includes("--apply"), policy as any)
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    });
}
