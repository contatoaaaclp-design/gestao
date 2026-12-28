import { afterEach, expect, it, vi } from "vitest";
import { transferFixture } from "./department-transfer-fixture";
import { proposeTransfer } from "../worker/department-transfer";
import { approveProposal, saveItem } from "../worker/operations";
import { readInbox } from "../worker/inbox";
import { validateProposalPayload } from "../worker/connector-tracking";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
async function setup() {
  const f = await transferFixture(); vi.stubGlobal("fetch", f.mockFetch);
  const propose = () => proposeTransfer(f.db, f.actors.Marketing, f.board.id, f.item.id, { department: "Produtos", sourceUpdatedAt: f.current().updatedAt });
  return { ...f, propose };
}

it("origem propõe, destino recebe e confirma somente a diretoria; repetir não duplica", async () => {
  const f = await setup(), original = structuredClone(f.current());
  const p = await f.propose();
  expect(f.current()).toEqual(original);
  expect((await readInbox(f.db, f.actors.Produtos)).proposals.map(p => p.id)).toContain(p.id);
  expect((await readInbox(f.db, f.actors.Eventos)).proposals).toEqual([]);
  await expect(approveProposal(f.db, f.actors.Marketing, p.id, true)).rejects.toMatchObject({ status: 403 });
  await expect(approveProposal(f.db, f.actors.Eventos, p.id, true)).rejects.toMatchObject({ status: 403 });
  await approveProposal(f.db, f.actors.Produtos, p.id, true);
  expect(f.current()).toMatchObject({ department: "Produtos", name: original.name, owner: original.owner, due: original.due, values: original.values });
  expect(f.records.get(`proposals/${p.id}`)).toMatchObject({ state: "approved", reviewedBy: "produtos" });
  await approveProposal(f.db, f.actors.Produtos, p.id, true);
  expect(f.events.size).toBe(1);
});

it("destino recusa, item permanece na origem e proponente recebe aviso", async () => {
  const f = await setup(), p = await f.propose();
  await approveProposal(f.db, f.actors.Produtos, p.id, false);
  expect(f.current().department).toBe("Marketing");
  expect(f.events.size).toBe(0);
  expect((await readInbox(f.db, f.actors.Marketing)).notifications).toContainEqual(expect.objectContaining({ text: expect.stringContaining("recusada") }));
});

it("destino não confirma proposta de diretoria junto com outro campo; mesa pode", async () => {
  const f = await setup(), p = await f.propose();
  const token = { userId: "mesa", scopes: ["read", "propose"], boardScope: "all", boardIds: [], expiresAt: null, revoked: false };
  f.records.set("connectorTokens/mesa-test", token);
  f.records.set(`proposals/${p.id}`, { ...p, source: undefined, userId: "mesa", tokenId: "mesa-test", payload: { department: "Produtos", name: "Novo nome" } });
  await expect(approveProposal(f.db, f.actors.Produtos, p.id, true)).rejects.toMatchObject({ status: 403 });
  expect(f.records.get(`proposals/${p.id}`).state).toBe("pending");
  await approveProposal(f.db, f.actor, p.id, true);
  expect(f.current()).toMatchObject({ department: "Produtos", name: "Novo nome" });
});

it("mesa confirma transferência da tela e reatribui diretamente", async () => {
  const f = await setup(), p = await f.propose();
  await approveProposal(f.db, f.actor, p.id, true);
  await saveItem(f.db, f.actor, f.board, f.item.id, { ...f.current(), department: "Eventos" });
  expect(f.current().department).toBe("Eventos");
});

it("manter responsável antigo não devolve edição nem diretoria à origem", async () => {
  const f = await setup();
  f.records.set(f.itemPath, { ...f.current(), owner: f.actors.Marketing.uid });
  const p = await f.propose();
  await approveProposal(f.db, f.actors.Produtos, p.id, true);
  expect(f.current()).toMatchObject({ department: "Produtos", owner: "marketing", googleCalendar: { actualDepartment: "Produtos" } });
  await expect(saveItem(f.db, f.actors.Marketing, f.board, f.item.id, { name: "Origem tentou editar" })).rejects.toMatchObject({ status: 403 });
  await saveItem(f.db, f.actors.Produtos, f.board, f.item.id, { name: "Destino editou" });
  expect(f.current()).toMatchObject({ department: "Produtos", name: "Destino editou" });
});

it("criar ou trocar responsável continua atribuindo sua diretoria quando não há diretoria explícita", async () => {
  const f = await setup();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
  const created = await saveItem(f.db, f.actor, f.board, "assigned-new", { name: "Demanda nova", owner: "marketing" });
  expect(created.department).toBe("Marketing");
  const moved = await saveItem(f.db, f.actor, f.board, created.id, { name: created.name, owner: "produtos" });
  expect(moved.department).toBe("Produtos");
  expect(moved.updatedAt > created.updatedAt).toBe(true);
  const notices = [...f.records.values()].filter(value => value.emailOnly && value.email?.itemId === created.id);
  expect(notices).toHaveLength(2);
  expect(new Set(notices.map(value => value.id)).size).toBe(2);
});

it("diretoria não edita item alheio nem transfere diretamente; mensagem orienta o fluxo", async () => {
  const f = await setup();
  await expect(saveItem(f.db, f.actors.Produtos, f.board, f.item.id, { ...f.current(), name: "Alheio" })).rejects.toMatchObject({ status: 403 });
  await expect(saveItem(f.db, f.actors.Marketing, f.board, f.item.id, { ...f.current(), department: "Produtos" })).rejects.toThrow("Proponha a transferência");
  await expect(proposeTransfer(f.db, f.actors.Eventos, f.board.id, f.item.id, { department: "Produtos", sourceUpdatedAt: f.current().updatedAt })).rejects.toMatchObject({ status: 403 });
});

it("validação do conector permite só saída da própria diretoria e somente department", async () => {
  const f = await setup();
  await expect(validateProposalPayload(f.db, f.actors.Marketing, f.board, { department: "Produtos" }, f.current(), "update")).resolves.toBeUndefined();
  for (const payload of [{ department: "Produtos", name: "Outro" }, { department: "Mesa" }])
    await expect(validateProposalPayload(f.db, f.actors.Marketing, f.board, payload, f.current(), "update")).rejects.toMatchObject({ status: 403 });
});

it("proposta stale ou expirada não transfere e não confirma automaticamente", async () => {
  const f = await setup(), p = await f.propose();
  f.records.set(f.itemPath, { ...f.current(), updatedAt: "2027-01-02T10:00:00Z" });
  await expect(approveProposal(f.db, f.actors.Produtos, p.id, true)).rejects.toMatchObject({ status: 409 });
  f.records.get(`proposals/${p.id}`).createdAt = "2000-01-01";
  expect(await approveProposal(f.db, f.actors.Produtos, p.id, true)).toMatchObject({ state: "expired" });
  expect(f.current().department).toBe("Marketing");
});

it.each(["mesa", "department"])("transferência não abre acesso a quadros restritos: %s", async policy => {
  const f = await setup();
  f.records.set(`boards/${f.board.id}`, { ...f.board, accessPolicy: policy, department: "Marketing" });
  await expect(f.propose()).rejects.toMatchObject({ status: 403 });
});
