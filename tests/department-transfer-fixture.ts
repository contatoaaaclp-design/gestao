import { googleFixture } from "./google-fixture";
import { departmentAccounts } from "../shared/marine";
import { type Actor } from "../worker/auth";

export async function transferFixture() {
  const f = googleFixture();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = f.mockFetch;
  try { await f.connect(); } finally { globalThis.fetch = originalFetch; }
  Object.assign(f.board, { id: "shared-transfer", accessPolicy: "shared", department: "", visibility: "team", name: "Demandas" });
  Object.assign(f.item, { boardId: f.board.id, owner: "", department: "Marketing", due: "2027-01-15" });
  f.records.set(`boards/${f.board.id}`, structuredClone(f.board));
  const itemPath = `boards/${f.board.id}/items/${f.item.id}`;
  f.records.set(itemPath, structuredClone(f.item));
  const actors: Record<string, Actor> = { Mesa: f.actor };
  for (const department of ["Marketing", "Produtos", "Eventos"]) {
    const account = departmentAccounts.find(a => a.department === department)!;
    const member = { ...account, id: department.toLowerCase(), name: department, teamIds: [account.teamId], active: true, capacity: 40 };
    f.records.set(`members/${member.id}`, member);
    f.records.set(`integrations/${member.id}-google`, { ...f.records.get("integrations/mesa-google"), userId: member.id, email: member.email });
    actors[department] = { uid: member.id, member, connector: false, scopes: [], boardIds: [] };
  }
  return { ...f, itemPath, actors, current: () => f.records.get(itemPath) };
}
