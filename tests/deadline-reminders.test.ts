import { afterEach, expect, it, vi } from "vitest";
import { deadlineMilestone } from "../shared/deadline-reminders";
import { scanDeadlines } from "../worker/scheduler";
import { scanProposalExpiry } from "../worker/proposal-notifications";
import { newItem } from "../shared/model";
import { DB } from "../worker/db";

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
it("um mês respeita fim de mês, e os outros marcos são 15/7/1 dias", () => {
  expect(deadlineMilestone("2027-03-31", "2027-02-28")).toBe("month");
  expect(deadlineMilestone("2028-03-31", "2028-02-29")).toBe("month");
  expect(deadlineMilestone("2027-01-25", "2027-01-10")).toBe("15");
  expect(deadlineMilestone("2027-01-17", "2027-01-10")).toBe("7");
  expect(deadlineMilestone("2027-01-11", "2027-01-10")).toBe("1");
  expect(deadlineMilestone("2027-01-13", "2027-01-10")).toBeNull();
});
function fixture() {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
  const board: any = { id: "marine-test", name: "Diretoria", accessPolicy: "shared", visibility: "team", memberIds: [], groups: ["Novos"] };
  const members: any[] = [{ id: "mesa", role: "admin", department: "Mesa", email: "contato.aaaclp@gmail.com", active: true }, { id: "sports", role: "member", department: "Esportes", email: "esportes.aaaclp@gmail.com", active: true }];
  const records = new Map<string, any>([[`boards/${board.id}`, board], ...members.map(m => [`members/${m.id}`, m] as [string, any])]);
  const db = new DB({} as any);
  vi.spyOn(db, "get").mockImplementation(async p => structuredClone(records.get(p) ?? null));
  vi.spyOn(db, "versioned").mockImplementation(async p => records.has(p) ? { data: structuredClone(records.get(p)), updateTime: "v1" } : null);
  vi.spyOn(db, "set").mockImplementation(async (p, v) => { records.set(p, structuredClone(v)); });
  vi.spyOn(db, "commit").mockImplementation(async writes => { for (const w of writes) records.set(w.path, structuredClone(w.data)); });
  vi.spyOn(db, "list").mockImplementation(async p => p === "members" ? members : []);
  vi.spyOn(db, "scan").mockImplementation(async (p, n, after = "") => [...records].filter(([key]) => key.startsWith(p + "/") && !key.slice(p.length + 1).includes("/"))
    .map(([, value]) => structuredClone(value)).filter(v => v.id > after).sort((a,b) => a.id.localeCompare(b.id)).slice(0, n));
  const add = (patch: any) => records.set(`boards/${board.id}/items/a`, { ...newItem(board.id, "Demanda", "Novos"), id: "a", owner: "sports", department: "Esportes", createdAt: "2027-01-01T12:00:00Z", ...patch });
  return { board, records, db, add, notices: () => [...records].filter(([p]) => p.startsWith("notifications/")).map(([, v]) => v) };
}
it("escala bloqueio à mesa a partir de dois dias de atraso com motivo e sem repetir", async () => {
  const f = fixture(); f.add({ status: "Bloqueado", due: "2027-01-08", blockedReason: "Falta aprovação", nextStep: "Mesa revisar" });
  await scanDeadlines(f.db); await scanDeadlines(f.db); await scanDeadlines(f.db);
  expect(f.notices()).toHaveLength(1);
  expect(f.notices()[0]).toMatchObject({ userId: "mesa", text: expect.stringContaining("Falta aprovação") });
  expect(f.notices()[0].text).toContain("Mesa revisar");
  expect(f.db.commit).toHaveBeenCalledTimes(1);
});
it("prazo a definir recebe cobrança posterior semanal, sem releitura de todos os itens", async () => {
  const f = fixture(); f.add({ due: "" }); await scanDeadlines(f.db); await scanDeadlines(f.db);
  expect(f.notices()).toHaveLength(1); expect(f.notices()[0]).toMatchObject({ userId: "sports", text: expect.stringContaining("Prazo a definir") });
  expect(f.db.list).not.toHaveBeenCalledWith(expect.stringContaining("/items"), expect.anything());
});
it("proposta recebe aviso no último dia sem renovar validade nem repetir o aviso", async () => {
  const f = fixture();
  f.records.set("proposals/p", { id: "p", boardId: f.board.id, userId: "sports", department: "Esportes", state: "pending", createdAt: "2027-01-04T12:00:00Z" });
  await scanProposalExpiry(f.db); await scanProposalExpiry(f.db);
  expect(f.records.get("proposals/p")).toMatchObject({ createdAt: "2027-01-04T12:00:00Z", state: "pending", expiryReminderAt: expect.any(String) });
  expect(f.notices()).toHaveLength(2);
  expect(f.notices().every(n => n.proposalEvent === "expiring")).toBe(true);
});
