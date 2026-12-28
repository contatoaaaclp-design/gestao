import { z } from "zod";
export const modules = ["work", "crm", "dev", "service"] as const;
export type Module = (typeof modules)[number];
export const statuses = [
  "Não iniciado",
  "Em andamento",
  "Parado",
  "Bloqueado",
  "Feito",
] as const;
export const priorities = ["Baixa", "Média", "Alta", "Urgente"] as const;
export type Status = (typeof statuses)[number];
export type Priority = (typeof priorities)[number];
export function localDate(value: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export type Column = {
  id: string;
  name: string;
  type:
    | "text"
    | "number"
    | "date"
    | "checkbox"
    | "formula"
    | "link"
    | "relation"
    | "mirror"
    | "select"
    | "tags"
    | "currency"
    | "location";
  options?: { id: string; name: string; color: string }[];
  formula?: string;
  targetBoardId?: string;
  relationColumnId?: string;
  mirrorColumnId?: string;
};
export type Board = {
  eventClosed?: boolean;
  accessPolicy?: "shared" | "department" | "mesa";
  department?: string;
  driveUrl?: string;
  eventStart?: string;
  eventEnd?: string;
  dateNote?: string;
  id: string;
  name: string;
  description: string;
  module: Module;
  color: string;
  workspace: string;
  folder?: string;
  goal?: number;
  businessHours?: { start: number; end: number; days: number[] };
  cannedResponses?: string[];
  groups: string[];
  columns: Column[];
  visibility: "team" | "private";
  memberIds: string[];
  teamIds?: string[];
  archived?: boolean;
  readOnly?: boolean;
  publicForm?: import("./forms").PublicForm;
  formEnabled?: boolean;
  formKey?: string;
  createdAt: string;
  updatedAt: string;
};
export type Item = {
  dueToDefine?: boolean;
  blockedReason?: string;
  nextStep?: string;
  googleCalendar?: import("./calendar").CalendarLink;
  googleDrive?: { fileId: string; url: string; name: string }[];
  reminderUserId?: string;
  managedRecord?: { kind: string; id: string };
  formResponse?: { submittedAt: string; answers: Record<string, string | number | boolean>; labels: Record<string, string> };
  responsiblePerson?: string;
  department?: string;
  meetingDate?: string;
  sourceMeetingId?: string;
  sourceBoardId?: string;
  sourceActionId?: string;
  calendarEventId?: string;
  expectedUpdatedAt?: string;
  id: string;
  boardId: string;
  name: string;
  group: string;
  status: Status;
  priority: Priority;
  owner: string;
  start: string;
  due: string;
  description: string;
  values: Record<string, string | number | boolean>;
  dependencies: string[];
  parentId: string;
  estimate: number;
  minutes: number;
  archived: boolean;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  slaHours?: number;
  sprint?: string;
  kind?: string;
  githubUrl?: string;
  githubNumber?: number;
};
export type Comment = {
  id: string;
  boardId: string;
  itemId: string;
  text: string;
  author: string;
  createdAt: string;
};
export type Attachment = {
  id: string;
  boardId: string;
  itemId: string;
  name: string;
  path: string;
  size: number;
  createdAt: string;
};
export type Activity = {
  changeKind?: "created" | "updated";
  before?: import("./weekly").ItemSnapshot;
  after?: import("./weekly").ItemSnapshot;
  id: string;
  boardId: string;
  itemId: string;
  text: string;
  author: string;
  createdAt: string;
};
export type Automation = {
  actions?: import("./automations").AutomationAction[];
  createdBy?: string;
  id: string;
  boardId: string;
  name: string;
  trigger: "status" | "overdue" | "created";
  condition: string;
  action: "notify" | "status";
  value: string;
  enabled: boolean;
};
export type Notification = {
  id: string;
  userId: string;
  text: string;
  boardId: string;
  read: boolean;
  createdAt: string;
};
export type Document = {
  id: string;
  boardId: string;
  title: string;
  content: string;
  updatedAt: string;
};
export type Member = {
  department?: string;
  teamIds?: string[];
  id: string;
  email: string;
  name: string;
  role: "admin" | "member";
  active: boolean;
  capacity: number;
};
export type Team = { id: string; name: string; memberIds: string[] };
export type Proposal = {
  source?: "connector" | "interactive";
  expiryReminderAt?: string;
  requestFingerprint?: string;
  updatedAt?: string;
  department?: string;
  executedAt?: string;
  credentialName?: string;
  tokenId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reviewedBy?: string;
  reviewedAt?: string;
  boardName?: string;
  itemName?: string;
  sourceUpdatedAt?: string;
  id: string;
  userId: string;
  boardId: string;
  itemId: string;
  action: "create" | "update" | "comment" | "rename_group" | "archive";
  payload: Record<string, unknown>;
  state: "pending" | "approved" | "rejected" | "expired";
  createdAt: string;
  idempotencyKey: string;
};
export const itemInput = z.object({
  dueToDefine: z.boolean().optional(),
  blockedReason: z.string().max(2000).optional(),
  nextStep: z.string().max(2000).optional(),
  responsiblePerson: z.string().max(120).optional(),
  department: z.enum(["", "Mesa", "Esportes", "Eventos", "Marketing", "Sociocultural", "Produtos"]).optional(),
  meetingDate: z.union([z.literal(""), z.iso.date()]).optional(),
  name: z.string().trim().min(1).max(240),
  group: z.string().max(120).optional(),
  status: z.enum(statuses).optional(),
  priority: z.enum(priorities).optional(),
  owner: z.string().max(180).optional(),
  start: z.union([z.literal(""), z.iso.date()]).optional(),
  due: z.union([z.literal(""), z.iso.date()]).optional(),
  description: z.string().max(20000).optional(),
  values: z
    .record(
      z.string(),
      z.union([z.string().max(10000), z.number().finite(), z.boolean()]),
    )
    .optional(),
  dependencies: z.array(z.string()).max(100).optional(),
  parentId: z.string().optional(),
  estimate: z.number().min(0).max(100000).optional(),
  minutes: z.number().min(0).max(10000000).optional(),
  archived: z.boolean().optional(),
  deleted: z.boolean().optional(),
  sprint: z.string().max(120).optional(),
  kind: z.string().max(120).optional(),
  slaHours: z.number().min(1).max(8760).optional(),
  githubUrl: z.string().max(2000).optional(),
});
export const museItemInput = itemInput
  .pick({
    name: true,
    group: true,
    description: true,
    status: true,
    priority: true,
    owner: true,
    due: true,
    department: true,
    responsiblePerson: true,
  })
  .extend({values:z.object({notes:z.string().max(10000).optional(),link:z.union([z.literal(""),z.url().refine(value=>["https:","http:"].includes(new URL(value).protocol))]).optional()}).strict().optional()})
  .strict();
export function newItem(boardId: string, name: string, group = "Novos"): Item {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    boardId,
    name,
    group,
    status: "Não iniciado",
    priority: "Média",
    owner: "",
    start: "",
    department: "",
    due: "",
    description: "",
    values: {},
    dependencies: [],
    parentId: "",
    estimate: 0,
    minutes: 0,
    archived: false,
    deleted: false,
    createdAt: now,
    updatedAt: now,
  };
}
export const visibleItems = (items: Item[]) =>
  items.filter((i) => !i.deleted && !i.archived && !i.managedRecord);
export const percent = (items: Item[]) =>
  items.length
    ? Math.round(
        (items.filter((i) => i.status === "Feito").length / items.length) *
          100,
      )
    : 0;
export function overdue(item: Item, today = localDate()) {
  return (
    !!item.due &&
    item.due < today &&
    item.status !== "Feito" &&
    !item.archived &&
    !item.deleted
  );
}
export function canAccess(
  board: Board,
  uid: string,
  role: string,
  teamIds: string[] = [],
) {
  if (board.accessPolicy === "mesa") return role === "admin";
  if (board.accessPolicy === "department")
    return role === "admin" || (board.teamIds ?? []).some((id) => teamIds.includes(id));
  return (
    role === "admin" ||
    board.visibility === "team" ||
    board.memberIds.includes(uid) ||
    (board.teamIds ?? []).some((id) => teamIds.includes(id))
  );
}
export function memberDepartment(member: Member) {
  return member.department ?? "";
}
export function canReviewProposal(board: Board, member: Member, proposerId: string, department = "") {
  return member.active && canAccess(board, member.id, member.role, member.teamIds) &&
    (member.role === "admin" || (board.accessPolicy === "department" && member.department === board.department) ||
      (board.accessPolicy === "shared" && !!department && department === member.department) || (!board.accessPolicy && member.id === proposerId));
}
export const departmentNames = ["Mesa", "Esportes", "Eventos", "Marketing", "Sociocultural", "Produtos"] as const;
// A transfer proposal changes ONLY the department, to a different known department.
// It is the one proposal the destination department may confirm while the item
// still belongs to the origin; any extra field keeps the normal own-department rule.
export function isDepartmentTransfer(action: string, payload: Record<string, unknown> | undefined, currentDepartment: string | undefined) {
  if (action !== "update" || !payload) return false;
  const keys = Object.keys(payload);
  return keys.length === 1 && keys[0] === "department" &&
    typeof payload.department === "string" &&
    (departmentNames as readonly string[]).includes(payload.department) &&
    !!currentDepartment && payload.department !== currentDepartment;
}
export function canEditBoard(board: Board, member: Member) {
  if (board.readOnly) return false;
  if (!member.active || !canAccess(board, member.id, member.role, member.teamIds)) return false;
  if (member.role === "admin") return true;
  if (board.accessPolicy === "shared" || board.accessPolicy === "mesa") return false;
  return board.accessPolicy !== "department" || board.department === memberDepartment(member);
}
export function canEditItem(board: Board, item: Pick<Item, "owner" | "department">, member: Member) {
  if ((item as Item).managedRecord) return false;
  if (board.readOnly) return false;
  if (!member.active || !canAccess(board, member.id, member.role, member.teamIds)) return false;
  if (member.role === "admin") return true;
  if (board.accessPolicy === "shared") return !!memberDepartment(member) && (item.department === memberDepartment(member) || item.owner === member.id);
  return canEditBoard(board, member);
}
export function dependsOnCycle(
  items: Item[],
  itemId: string,
  dependencies: string[],
): boolean {
  const seen = new Set<string>();
  function visit(id: string): boolean {
    if (id === itemId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return (items.find((i) => i.id === id)?.dependencies ?? []).some(visit);
  }
  return dependencies.some(visit);
}
// Small arithmetic parser: column references use {id}; no eval or executable expressions.
export function formula(
  expression: string,
  values: Record<string, unknown>,
): number | null {
  try {
    const source = expression.replace(/\{([\w-]+)\}/g, (_, id: string) =>
      String(Number(values[id] ?? 0)),
    );
    if (source.length > 500 || /[^\d.\s+*/()\-]/.test(source)) return null;
    const tokens = source.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+*/-]/g) ?? [];
    if (tokens.join("") !== source.replace(/\s/g, "")) return null;
    let p = 0;
    function atom(): number {
      const t = tokens[p++];
      if (t === "-") return -atom();
      if (t === "+") return atom();
      if (t === "(") {
        const n = sum();
        if (tokens[p++] !== ")") throw Error();
        return n;
      }
      if (!t || !/^[\d.]/.test(t)) throw Error();
      return Number(t);
    }
    function product(): number {
      let n = atom();
      while (tokens[p] === "*" || tokens[p] === "/") {
        const op = tokens[p++];
        const r = atom();
        n = op === "*" ? n * r : n / r;
      }
      return n;
    }
    function sum(): number {
      let n = product();
      while (tokens[p] === "+" || tokens[p] === "-") {
        const op = tokens[p++];
        const r = product();
        n = op === "+" ? n + r : n - r;
      }
      return n;
    }
    const result = sum();
    return p === tokens.length && Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}
export function csv(rows: string[][]) {
  return (
    "\uFEFF" +
    rows
      .map((r) =>
        r
          .map((v) => {
            const safe = /^[=+@\-\t\r]/.test(v) ? "'" + v : v;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
export function parseCsv(text: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === delimiter && !quoted) {
      row.push(field);
      field = "";
    } else if (c === "\n" && !quoted) {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (quoted) throw Error("CSV com aspas não fechadas.");
  if (field || row.length) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}
export function criticalPath(items: Item[]) {
  const map = new Map(items.map((i) => [i.id, i]));
  const memo = new Map<string, { days: number; path: string[] }>();
  const visiting = new Set<string>();
  function score(id: string): { days: number; path: string[] } {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) throw Error("Dependência circular");
    visiting.add(id);
    const item = map.get(id)!;
    const prior = item.dependencies
      .filter((d) => map.has(d))
      .map(score)
      .sort((a, b) => b.days - a.days)[0] ?? { days: 0, path: [] };
    const days =
      item.start && item.due
        ? Math.max(
            1,
            Math.ceil(
              (Date.parse(item.due) - Date.parse(item.start)) / 86400000,
            ) + 1,
          )
        : 1;
    const result = { days: prior.days + days, path: [...prior.path, id] };
    visiting.delete(id);
    memo.set(id, result);
    return result;
  }
  return (
    items.map((i) => score(i.id)).sort((a, b) => b.days - a.days)[0]?.path ?? []
  );
}
