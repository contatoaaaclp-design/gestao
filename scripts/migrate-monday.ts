import { mkdir, readFile, writeFile } from "node:fs/promises";
import { adminDb } from "./admin";
import {
  type Board,
  type Item,
  type Column,
  type Member,
  newItem,
  statuses,
} from "../shared/model";
import { digest } from "../worker/db";
const root = ".migration";
const fields =
  "id name created_at updated_at group { id title } column_values { id type text value } assets { id name public_url file_size }";
const token = process.env.MONDAY_API_TOKEN;
async function monday(query: string, variables: object = {}) {
  if (!token) throw Error("Defina MONDAY_API_TOKEN no ambiente.");
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch("https://api.monday.com/v2", {
      method: "POST",
      headers: {
        Authorization: token,
        "Content-Type": "application/json",
        "API-Version": "2026-10",
      },
      body: JSON.stringify({ query, variables }),
    });
    const result = (await response.json()) as any;
    if (
      response.status === 429 ||
      result.errors?.some(
        (e: any) => e.extensions?.code === "COMPLEXITY_BUDGET_EXHAUSTED",
      )
    ) {
      await new Promise((r) =>
        setTimeout(
          r,
          Math.min(
            60000,
            Number(response.headers.get("Retry-After") ?? 15) * 1000,
          ),
        ),
      );
      continue;
    }
    if (!response.ok || result.errors)
      throw Error(
        "A API monday recusou a consulta. Verifique permissões e a versão da API. Nenhum token foi registrado.",
      );
    return result.data;
  }
  throw Error(
    "Cota temporária do monday excedida. Execute novamente mais tarde.",
  );
}
async function allBoards() {
  const result: any[] = [];
  for (let page = 1; ; page++) {
    const d = await monday(
      "query($page:Int!){boards(limit:50,page:$page){id name description board_kind state groups{id title} columns{id title type settings_str} subscribers{id name email}}}",
      { page },
    );
    if (!d.boards.length) break;
    result.push(...d.boards);
  }
  return result;
}
async function inventory() {
  await mkdir(root, { recursive: true });
  const boards = await allBoards();
  let count = 0,
    totalBytes = 0;
  const snapshot: any = {
    version: 1,
    exportedAt: new Date().toISOString(),
    boards: [],
    warnings: [
      "Automações, permissões e integrações precisam de revisão manual.",
      "Workdocs não são incluídos por este importador; exporte-os separadamente.",
      "Fórmulas e espelhamentos são preservados como valores de texto; revise antes da troca.",
    ],
  };
  for (const board of boards) {
    const collected: any[] = [];
    let first = true,
      cursor: string | null = null;
    do {
      const d: any = first
        ? await monday(
            `query($ids:[ID!]!){boards(ids:$ids){items_page(limit:50){cursor items{${fields} subitems{${fields}}}}}}`,
            { ids: [board.id] },
          )
        : await monday(
            `query($cursor:String!){next_items_page(limit:50,cursor:$cursor){cursor items{${fields} subitems{${fields}}}}}`,
            { cursor },
          );
      const page: any = first ? d.boards[0].items_page : d.next_items_page;
      collected.push(...page.items);
      cursor = page.cursor;
      first = false;
    } while (cursor);
    const flattened = collected.flatMap((i) => [
      i,
      ...(i.subitems ?? []).map((s: any) => ({
        ...s,
        parentId: i.id,
        group: i.group,
      })),
    ]);
    const updates: Record<string, any[]> = {};
    for (const item of flattened) {
      updates[item.id] = [];
      for (let page = 1; ; page++) {
        const d = await monday(
          "query($ids:[ID!]!,$page:Int!){items(ids:$ids){updates(limit:100,page:$page){id text_body created_at creator{name} assets{id name public_url file_size}}}}",
          { ids: [item.id], page },
        );
        const batch = d.items[0]?.updates ?? [];
        updates[item.id].push(...batch);
        if (batch.length < 100) break;
      }
      count++;
      const assets = [
        ...(item.assets ?? []),
        ...updates[item.id].flatMap((u) => u.assets ?? []),
      ];
      totalBytes += assets.reduce(
        (n: number, a: any) => n + (a.file_size ?? 0),
        0,
      );
    }
    snapshot.boards.push({ ...board, items: flattened, updates });
    console.log(`Inventariado: ${board.name} (${flattened.length} itens).`);
    await writeFile(`${root}/snapshot.json`, JSON.stringify(snapshot, null, 2));
  }
  const report = {
    boards: boards.length,
    items: count,
    attachmentBytes: totalBytes,
    warnings: snapshot.warnings,
  };
  await writeFile(`${root}/report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  console.log(
    "Simulação concluída. Revise .migration/report.json e crie .migration/mapping.json antes de aplicar.",
  );
}
const parse = (s: string | null) => {
  try {
    return JSON.parse(s ?? "null");
  } catch {
    return null;
  }
};
function mapColumn(c: any): Column {
  return {
    id: c.id,
    name: c.title,
    type:
      c.type === "numbers"
        ? "number"
        : c.type === "date"
          ? "date"
          : c.type === "checkbox"
            ? "checkbox"
            : c.type === "link"
              ? "link"
              : "text",
  };
}
export function mapItem(source: any, board: Board, mapping: any): Item {
  const item = {
    ...newItem(board.id, source.name, source.group?.title ?? board.groups[0]),
    id: "monday-" + source.id,
    createdAt: source.created_at ?? new Date().toISOString(),
    updatedAt: source.updated_at ?? new Date().toISOString(),
    parentId: source.parentId ? "monday-" + source.parentId : "",
  };
  for (const c of source.column_values ?? []) {
    const value = parse(c.value);
    item.values[c.id] =
      c.type === "numbers"
        ? Number(c.text) || 0
        : c.type === "checkbox"
          ? value?.checked === "true"
          : (c.text ?? "");
    if (c.type === "people") {
      const person = value?.personsAndTeams?.find(
        (p: any) => p.kind === "person",
      );
      if (person) item.owner = mapping.users?.[String(person.id)] ?? "";
    }
    if (c.type === "date" && value?.date) item.due = value.date;
    if (c.type === "timeline" && value?.from) {
      item.start = value.from;
      item.due = value.to ?? "";
    }
    if (c.type === "status") {
      const mapped = mapping.statuses?.[c.text];
      if (mapped && statuses.includes(mapped)) item.status = mapped;
    }
    if (c.type === "dependency") {
      item.dependencies = (value?.linkedPulseIds ?? []).map(
        (p: any) => "monday-" + p.linkedPulseId,
      );
    }
  }
  return item;
}
async function apply() {
  const db = await adminDb();
  const snapshot = JSON.parse(await readFile(`${root}/snapshot.json`, "utf8"));
  const mapping = JSON.parse(await readFile(`${root}/mapping.json`, "utf8"));
  if (mapping.reviewed !== true)
    throw Error("Revise o inventário e defina reviewed:true no mapping.json.");
  const applyFiles = process.argv.includes("--files");
  if (
    applyFiles &&
    (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)
  )
    throw Error("Configure Supabase para migrar anexos.");
  const users = await db.list<Member>("members", 100);
  const allowedIds = new Set(users.map((u) => u.id));
  if (
    Object.values(mapping.users ?? {}).some(
      (uid) => !allowedIds.has(uid as string),
    )
  )
    throw Error("Mapeamento contém usuários que ainda não existem no Gestão.");
  let processed: any = {};
  try {
    processed = JSON.parse(await readFile(`${root}/checkpoint.json`, "utf8"));
  } catch {}
  const failures: any[] = [];
  for (const source of snapshot.boards) {
    if (mapping.boards?.[source.id]?.skip) continue;
    const existing = await db.get<Board>(`boards/monday-${source.id}`);
    if (existing && !process.argv.includes("--refresh")) {
      console.log(
        `Quadro já importado: ${source.name}. Itens não serão sobrescritos; use --refresh para atualizar explicitamente.`,
      );
    }
    const board: Board = {
      id: "monday-" + source.id,
      name: source.name,
      description: source.description ?? "",
      module: mapping.boards?.[source.id]?.module ?? "work",
      color: "#7464ed",
      workspace: "Importado do monday",
      groups: source.groups.map((g: any) => g.title),
      columns: source.columns
        .filter((c: any) => c.type !== "name")
        .slice(0, 40)
        .map(mapColumn),
      visibility: "private",
      memberIds:
        mapping.boards?.[source.id]?.memberIds ??
        ([
          ...new Set(
            (source.subscribers ?? [])
              .map((u: any) => mapping.users?.[String(u.id)])
              .filter(Boolean),
          ),
        ] as string[]),
      archived: source.state === "archived",
      createdAt: snapshot.exportedAt,
      updatedAt: new Date().toISOString(),
    };
    if (!board.groups.length) board.groups = ["Importados"];
    if (source.columns.length > 41)
      failures.push({
        board: source.id,
        reason:
          "Colunas além do limite de 40 preservadas no snapshot original.",
      });
    if (!existing || process.argv.includes("--refresh"))
      await db.set(`boards/${board.id}`, board);
    for (const sourceItem of source.items) {
      const key = source.id + "-" + sourceItem.id;
      if (
        processed[key] &&
        !process.argv.includes("--refresh") &&
        (!applyFiles || processed[key].files === true)
      )
        continue;
      const failuresBefore = failures.length;
      const item = mapItem(sourceItem, board, mapping);
      const itemPath = `boards/${board.id}/items/${item.id}`;
      if (!(await db.get(itemPath)) || process.argv.includes("--refresh"))
        await db.set(itemPath, item);
      const updates = source.updates[sourceItem.id] ?? [];
      for (const update of updates) {
        await db.set(`boards/${board.id}/comments/monday-${update.id}`, {
          id: "monday-" + update.id,
          boardId: board.id,
          itemId: item.id,
          text: update.text_body ?? "",
          author: update.creator?.name ?? "Usuário monday",
          createdAt: update.created_at,
        });
      }
      const assets = [
        ...(sourceItem.assets ?? []),
        ...updates.flatMap((u: any) => u.assets ?? []),
      ];
      for (const asset of [
        ...new Map(assets.map((a: any) => [a.id, a])).values(),
      ] as any[]) {
        if (!applyFiles) {
          failures.push({
            item: sourceItem.id,
            asset: asset.id,
            reason: "Anexo pendente: execute com --files.",
          });
          continue;
        }
        try {
          if (asset.file_size > 10 * 1024 * 1024)
            throw Error("Arquivo maior que 10 MB.");
          const fid = "monday-" + asset.id;
          const attachmentPath = `boards/${board.id}/attachments/${fid}`;
          if (await db.get(attachmentPath)) continue;
          if (
            !asset.public_url ||
            new URL(asset.public_url).protocol !== "https:"
          )
            throw Error("URL de download indisponível.");
          const response = await fetch(asset.public_url);
          if (!response.ok)
            throw Error(
              "Download indisponível; gere um novo inventário para renovar URLs.",
            );
          const bytes = await response.arrayBuffer();
          if (bytes.byteLength > 10 * 1024 * 1024)
            throw Error("Arquivo maior que 10 MB.");
          const path = `${board.id}/${item.id}/${fid}/${asset.name.replace(/[^\p{L}\p{N}._-]/gu, "_")}`;
          const upload = await fetch(
            process.env.SUPABASE_URL + "/storage/v1/object/gestao/" + path,
            {
              method: "POST",
              headers: {
                Authorization:
                  "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY,
                apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
                "Content-Type": "application/octet-stream",
                "x-upsert": "true",
              },
              body: bytes,
            },
          );
          if (!upload.ok) throw Error("Falha no upload ou cota insuficiente.");
          await db.set(attachmentPath, {
            id: fid,
            boardId: board.id,
            itemId: item.id,
            name: asset.name,
            path,
            size: bytes.byteLength,
            createdAt: new Date().toISOString(),
          });
        } catch (e) {
          failures.push({
            item: sourceItem.id,
            asset: asset.id,
            reason: (e as Error).message,
          });
        }
      }
      processed[key] = {
        data: true,
        files: applyFiles && failures.length === failuresBefore,
      };
      await writeFile(`${root}/checkpoint.json`, JSON.stringify(processed));
    }
    console.log(`Aplicado: ${source.name}.`);
  }
  await writeFile(
    `${root}/migration-result.json`,
    JSON.stringify(
      {
        finishedAt: new Date().toISOString(),
        failures,
        processed: Object.keys(processed).length,
      },
      null,
      2,
    ),
  );
  console.log(
    `Importação concluída com ${failures.length} pendências. Revise .migration/migration-result.json antes da troca.`,
  );
}
async function main() {
  if (process.argv.includes("--apply")) await apply();
  else await inventory();
}
if (!process.env.VITEST)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
