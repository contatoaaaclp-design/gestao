import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { visibleRefresh } from "../src/visible-refresh";
import { databaseQuotaMessage } from "../shared/errors";

let doc: EventTarget & { visibilityState: string }, win: EventTarget, network: { onLine: boolean };
beforeEach(() => {
  vi.useFakeTimers();
  doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  win = new EventTarget(); network = { onLine: true };
  vi.stubGlobal("document", doc); vi.stubGlobal("window", win); vi.stubGlobal("navigator", network);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("uma hora ociosa faz quatro consultas de segurança em vez de sessenta", async () => {
  const load = vi.fn().mockResolvedValue(undefined);
  const refresh = visibleRefresh(load, vi.fn());
  await vi.advanceTimersByTimeAsync(60 * 60_000 - 1);
  expect(load).toHaveBeenCalledTimes(4);
  refresh.stop();
});

it("agrupa sinais e adia o conteúdo em abas ocultas ou sem rede, retomando ao voltar", async () => {
  const load = vi.fn().mockResolvedValue(undefined);
  const refresh = visibleRefresh(load, vi.fn());
  for (let n = 0; n < 20; n++) refresh.invalidate();
  await vi.advanceTimersByTimeAsync(100);
  expect(load).toHaveBeenCalledTimes(1);
  doc.visibilityState = "hidden";
  for (let n = 0; n < 20; n++) refresh.invalidate();
  await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
  expect(load).toHaveBeenCalledTimes(1);
  doc.visibilityState = "visible"; doc.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(100);
  expect(load).toHaveBeenCalledTimes(2);
  network.onLine = false; refresh.invalidate();
  await vi.advanceTimersByTimeAsync(15 * 60_000);
  expect(load).toHaveBeenCalledTimes(2);
  network.onLine = true; win.dispatchEvent(new Event("online"));
  await vi.advanceTimersByTimeAsync(100);
  expect(load).toHaveBeenCalledTimes(3);
  refresh.stop();
  refresh.invalidate(); doc.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  expect(load).toHaveBeenCalledTimes(3);
});

it("serializa consultas e preserva um sinal recebido enquanto a requisição estava em andamento", async () => {
  let release!: () => void;
  const load = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve; })).mockResolvedValue(undefined);
  const refresh = visibleRefresh(load, vi.fn());
  await vi.advanceTimersByTimeAsync(100);
  refresh.invalidate(); refresh.invalidate();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(load).toHaveBeenCalledTimes(1);
  release(); await vi.advanceTimersByTimeAsync(5_000);
  expect(load).toHaveBeenCalledTimes(2);
  refresh.stop();
});

it("usa espera progressiva em falhas transitórias e não repete após erro de cota", async () => {
  const fail = vi.fn(), load = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValue(undefined);
  const refresh = visibleRefresh(load, fail);
  await vi.advanceTimersByTimeAsync(100);
  await vi.advanceTimersByTimeAsync(9_999);
  expect(load).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(load).toHaveBeenCalledTimes(2);
  load.mockRejectedValue(new Error(databaseQuotaMessage));
  refresh.invalidate(); await vi.advanceTimersByTimeAsync(100);
  expect(load).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
  refresh.invalidate(); await vi.advanceTimersByTimeAsync(100);
  expect(load).toHaveBeenCalledTimes(3);
  expect(fail).toHaveBeenCalledTimes(2);
  refresh.stop();
});
