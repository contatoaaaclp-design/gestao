import { afterEach, expect, it, vi } from "vitest";
import { DB, type Env } from "../worker/db";
import {
  proposalNoticeWrites,
  expireProposal,
  proposalExpired,
} from "../worker/proposal-notifications";
import { allowedPushEndpoint, flushPush } from "../worker/push";
import { marineBoards } from "../shared/marine";
import { canReviewProposal, newItem } from "../shared/model";
import { scanDeadlines } from "../worker/scheduler";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const mesa = {
  id: "mesa",
  name: "Mesa",
  email: "mesa@example.test",
  active: true,
  capacity: 0,
  role: "admin" as const,
  department: "Mesa",
  teamIds: ["mesa"],
};
const sports = {
  ...mesa,
  id: "sports",
  role: "member" as const,
  department: "Esportes",
  teamIds: ["dir-esportes"],
};
const events = {
  ...sports,
  id: "events",
  department: "Eventos",
  teamIds: ["dir-eventos"],
};
it("notifica mesa e diretoria dona, sem expor propostas a outra diretoria", async () => {
  const db = new DB({} as Env);
  vi.spyOn(db, "list").mockResolvedValue([
    mesa,
    sports,
    events,
    { ...mesa, id: "suspended", active: false },
  ]);
  const board = marineBoards("2027-01-01").find(
    (b) => b.department === "Esportes",
  )!;
  const writes = await proposalNoticeWrites(db, board, {
    id: "p",
    userId: "sports",
  });
  expect(writes.flatMap(w => "userId" in w.data ? [w.data.userId] : [])).toEqual(["mesa", "sports"]);
  expect(writes.filter(w => w.path.startsWith("inboxSignals/")).map(w => w.path)).toEqual(["inboxSignals/mesa", "inboxSignals/sports"]);
  expect(canReviewProposal(board, events, "events")).toBe(false);
  const shared = marineBoards("2027-01-01")[0];
  expect(canReviewProposal(shared, sports, "sports")).toBe(false);
});
it("expira após sete dias com histórico e avisos na mesma gravação condicionada", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-08T12:00:00Z"));
  const db = new DB({} as Env),
    board = marineBoards("2027-01-01")[0];
  const proposal: any = {
    id: "p",
    boardId: board.id,
    itemId: "i",
    userId: "mesa",
    state: "pending",
    createdAt: "2027-01-01T12:00:00Z",
  };
  vi.spyOn(db, "versioned").mockResolvedValue({
    data: proposal,
    updateTime: "v1",
  });
  vi.spyOn(db, "get").mockResolvedValue(board);
  vi.spyOn(db, "list").mockResolvedValue([mesa, sports]);
  vi.spyOn(db, "commit").mockResolvedValue(undefined);
  expect(await expireProposal(db, proposal)).toBe(true);
  const writes = vi.mocked(db.commit).mock.calls[0][0];
  expect(writes[0]).toMatchObject({
    updateTime: "v1",
    data: { state: "expired" },
  });
  expect(
    writes.some((w) => w.path.includes("activities/proposal-expired-p")),
  ).toBe(true);
  expect(
    writes.filter((w) => w.path.startsWith("notifications/")),
  ).toHaveLength(1);
  expect(
    proposalExpired({ ...proposal, createdAt: "2027-01-01T12:00:01Z" }),
  ).toBe(false);
});
it.each([31, 15, 7, 1])(
  "avisa prazo a distância %i e não repete no mesmo dia",
  async (distance) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-10T12:00:00Z"));
    const board = marineBoards("2027-01-01")[0],
      due = new Date(Date.parse("2027-01-10") + distance * 86400000)
        .toISOString()
        .slice(0, 10);
    const item = {
      ...newItem(board.id, "Prazo", board.groups[0]),
      id: "i",
      owner: "mesa",
      due,
    };
    const db = new DB({} as Env),
      records = new Map<string, any>();
    vi.spyOn(db, "get").mockImplementation(async (p) =>
      p === "members/mesa" ? mesa : (records.get(p) ?? null),
    );
    vi.spyOn(db, "set").mockImplementation(async (p, v) => {
      records.set(p, v);
    });
    vi.spyOn(db, "commit").mockImplementation(async writes => {
      for (const write of writes) records.set(write.path, structuredClone(write.data));
    });
    vi.spyOn(db, "scan").mockImplementation(async (path, _n, after) =>
      path === "boards" ? (after ? [] : [board]) : [item],
    );
    vi.spyOn(db, "list").mockResolvedValue([]);
    await scanDeadlines(db);
    records.delete("scheduler/deadlines");
    await scanDeadlines(db);
    expect(
      [...records.keys()].filter((k) => k.startsWith("notifications/")),
    ).toHaveLength(1);
  },
);
it("aceita somente endpoints de provedores push conhecidos e HTTPS", () => {
  expect(
    allowedPushEndpoint("https://fcm.googleapis.com/fcm/send/device"),
  ).toBe(true);
  for (const endpoint of [
    "http://fcm.googleapis.com/a",
    "https://localhost/a",
    "https://fcm.googleapis.com.evil.test/a",
    "https://user@fcm.googleapis.com/a",
    "https://fcm.googleapis.com:8080/a",
  ])
    expect(allowedPushEndpoint(endpoint)).toBe(false);
});
it("não envia push quando o responsável perdeu acesso ao quadro", async () => {
  const db = new DB({
    VAPID_PUBLIC_KEY: "x",
    VAPID_PRIVATE_KEY: "x",
    VAPID_SUBJECT: "mailto:contato.aaaclp@gmail.com",
  } as Env);
  vi.spyOn(db, "query").mockResolvedValue([
    {
      id: "n",
      userId: "events",
      boardId: "private",
      pushState: "pending",
      createdAt: new Date().toISOString(),
    },
  ]);
  vi.spyOn(db, "get").mockImplementation(async (p) =>
    p.startsWith("members/")
      ? events
      : p.startsWith("boards/")
        ? marineBoards("2027-01-01").find((b) => b.department === "Esportes")!
        : { endpoint: "https://fcm.googleapis.com/fcm/send/a" },
  );
  vi.spyOn(db, "set").mockResolvedValue(undefined);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await flushPush(db);
  expect(fetch).not.toHaveBeenCalled();
  expect(db.set).toHaveBeenCalledWith(
    "notifications/n",
    expect.objectContaining({ pushState: "done" }),
  );
});
