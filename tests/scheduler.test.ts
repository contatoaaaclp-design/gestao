import { describe, it, expect, vi } from "vitest";
import { DB, type Env } from "../worker/db";
import { scanDeadlines } from "../worker/scheduler";
import { processAutomationEvent } from "../worker/operations";
import { newItem, type Board } from "../shared/model";

function fixture(counts: number[]) {
  const db = new DB({} as Env);
  const records = new Map<string, any>();
  counts.forEach((count, b) => {
    const id = `b${b.toString().padStart(2, "0")}`;
    records.set(`boards/${id}`, { id } as Board);
    for (let n = 0; n < count; n++) {
      const itemId = `i${n.toString().padStart(3, "0")}`;
      records.set(`boards/${id}/items/${itemId}`, { ...newItem(id, itemId, "Novos"), id: itemId });
    }
  });
  vi.spyOn(db, "get").mockImplementation(async p => { db.requestCount++; return structuredClone(records.get(p) ?? null); });
  vi.spyOn(db, "set").mockImplementation(async (p, v) => { db.requestCount++; records.set(p, structuredClone(v)); });
  vi.spyOn(db, "scan").mockImplementation(async (p, n, after = "") => {
    db.requestCount++;
    return [...records.entries()].filter(([key]) => key.startsWith(p + "/") && !key.slice(p.length + 1).includes("/"))
      .map(([, value]) => structuredClone(value)).sort((a, b) => a.id.localeCompare(b.id))
      .filter(value => value.id > after).slice(0, n);
  });
  vi.spyOn(db, "list").mockResolvedValue([]);
  return { db, records };
}

describe("agendamento em lotes", () => {
  it("percorre os 73 itens e quadros vazios em rodadas limitadas sem repetir itens", async () => {
    const { db } = fixture([23, 20, 11, 8, 4, 7, 0, 0, 0, 0, 0, 0]);
    const seen: string[] = [];
    const actualScan = vi.mocked(db.scan).getMockImplementation()!;
    vi.spyOn(db, "scan").mockImplementation(async (p, n, after) => {
      const rows = await actualScan(p, n, after);
      if (p.endsWith("/items")) seen.push(...rows.map((row: any) => p + "/" + row.id));
      return rows;
    });
    let processed = 0;
    for (let round = 0; round < 5; round++) {
      db.requestCount = 0;
      const count = await scanDeadlines(db);
      expect(count).toBeLessThanOrEqual(25);
      processed += count;
      if (processed === 73) break;
    }
    expect(processed).toBe(73);
    expect(new Set(seen).size).toBe(73);
  });

  it("continua depois do último documento processado mesmo com exclusão entre rodadas", async () => {
    const { db, records } = fixture([40]);
    expect(await scanDeadlines(db)).toBe(25);
    records.delete("boards/b00/items/i024");
    db.requestCount = 0;
    expect(await scanDeadlines(db)).toBe(15);
  });

  it("não perde os itens restantes quando o orçamento de chamadas interrompe uma página", async () => {
    const { db, records } = fixture([8]);
    const actualList = vi.mocked(db.list).getMockImplementation()!;
    vi.spyOn(db, "list").mockImplementation(async (p, n) => {
      db.requestCount = 18;
      return actualList(p, n);
    });
    for (const [path, value] of records) if (path.includes("/items/")) value.due = "2020-01-01";
    expect(await scanDeadlines(db)).toBe(1);
    expect(records.get("scheduler/deadlines").itemAfter).toBe("i000");
    db.requestCount = 0;
    vi.mocked(db.list).mockImplementation(async () => []);
    expect(await scanDeadlines(db)).toBe(7);
  });

  it("processa cinco eventos por rodada e respeita o limite de chamadas", async () => {
    const { db } = fixture([]);
    const events = Array.from({ length: 7 }, (_, n) => ({ id: String(n), boardId: "missing" }));
    vi.mocked(db.list).mockImplementation(async (_p, n) => events.slice(0, n));
    vi.spyOn(db, "remove").mockImplementation(async () => { db.requestCount += 8; });
    await processAutomationEvent(db, 100);
    expect(db.list).toHaveBeenCalledWith("automationEvents", 5);
    expect(db.remove).toHaveBeenCalledTimes(2);
  });

  it("esvazia cinco eventos leves na mesma rodada", async () => {
    const { db } = fixture([]);
    vi.mocked(db.list).mockResolvedValue(Array.from({ length: 5 }, (_, n) => ({ id: String(n), boardId: "missing" })));
    vi.spyOn(db, "remove").mockResolvedValue(undefined);
    await processAutomationEvent(db, 5);
    expect(db.remove).toHaveBeenCalledTimes(5);
  });

  it("reserva chamadas para concluir dez regras sem perder o próximo item", async () => {
    const { db, records } = fixture([3]);
    for (const [path, value] of records) if (path.includes("/items/")) value.due = "2020-01-01";
    vi.spyOn(db, "versioned").mockImplementation(async p => {
      db.requestCount++;
      return { data: records.get(p), updateTime: "v1" };
    });
    vi.mocked(db.list).mockImplementation(async () => {
      db.requestCount++;
      return Array.from({ length: 10 }, (_, n) => ({ id: String(n), enabled: true, trigger: "overdue", action: "notify", value: "Prazo vencido" }));
    });
    expect(await scanDeadlines(db)).toBe(1);
    expect(db.requestCount).toBeLessThan(49);
    expect(records.get("scheduler/deadlines").itemAfter).toBe("i000");
    expect([...records.keys()].filter(p => p.startsWith("automationRuns/"))).toHaveLength(10);
  });

  it("usa cursor por nome de documento exclusivo na consulta Firestore", async () => {
    const db = new DB({ FIREBASE_PROJECT_ID: "demo-gestao" } as Env);
    const request = vi.spyOn(db, "request").mockResolvedValue([]);
    await db.scan("boards/b/items", 25, "last");
    const query = JSON.parse(request.mock.calls[0][1]!.body as string).structuredQuery;
    expect(query.orderBy[0].field.fieldPath).toBe("__name__");
    expect(query.startAt.before).toBe(false);
    expect(query.startAt.values[0].referenceValue.endsWith("/boards/b/items/last")).toBe(true);
    expect(query.limit).toBe(25);
  });
});
