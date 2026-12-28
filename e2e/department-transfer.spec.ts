import { expect, test } from "@playwright/test";
import { transferFixture } from "../tests/department-transfer-fixture";
import { proposeTransfer } from "../worker/department-transfer";
import { approveProposal } from "../worker/operations";
import { googleRoute, scanGoogleCalendar } from "../worker/google";
import { readInbox } from "../worker/inbox";

for (const owner of ["", "marketing"]) test(`Marketing propõe, Produtos confirma e Agenda migra sem duplicar (responsável: ${owner || "sem pessoa"})`, async () => {
  const f = await transferFixture(), originalFetch = globalThis.fetch;
  globalThis.fetch = f.mockFetch;
  try {
    f.records.set(f.itemPath, { ...f.current(), owner });
    const req = f.request("calendar");
    await googleRoute(req, f.db, f.actor, new URL(req.url).pathname.replace("/api/v1", ""));
    const previousEvent = f.current().googleCalendar.eventId;
    expect(f.current().googleCalendar.actualDepartment).toBe("Marketing");
    const p = await proposeTransfer(f.db, f.actors.Marketing, f.board.id, f.item.id, { department: "Produtos", sourceUpdatedAt: f.current().updatedAt });
    expect(f.current().department).toBe("Marketing");
    expect(f.events.size).toBe(1);
    const inbox = await readInbox(f.db, f.actors.Produtos);
    expect(inbox.proposals.map(p => p.id)).toContain(p.id);
    await approveProposal(f.db, f.actors.Produtos, p.id, true);
    expect(f.current()).toMatchObject({ department: "Produtos", googleCalendar: { actualDepartment: "Produtos", syncState: "synced" } });
    expect(f.events.has(previousEvent)).toBe(false);
    expect(f.events.size).toBe(1);
    await approveProposal(f.db, f.actors.Produtos, p.id, true);
    await scanGoogleCalendar(f.db, f.board, f.current());
    expect(f.events.size).toBe(1);
    const removal = f.calls.findIndex(c => c.method === "DELETE" && c.url.endsWith(previousEvent));
    const creation = f.calls.findIndex(c => c.method === "POST" && c.url.includes("calendar/") && JSON.parse(c.body).id === f.current().googleCalendar.eventId);
    expect(creation).toBeGreaterThan(removal);
    expect(removal).toBeGreaterThan(-1);
  } finally { globalThis.fetch = originalFetch; }
});
