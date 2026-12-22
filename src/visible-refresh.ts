import { databaseQuotaMessage, dataErrorMessage } from "../shared/errors";

// Coalesce bursts, serialize requests, and defer content reads while hidden.
// The slow fallback also repairs a missed signal or an older server deployment.
export function visibleRefresh(load: () => Promise<void>, fail: (error: unknown) => void, intervalMs = 15 * 60_000) {
  let stopped = false, busy = false, dirty = false, blocked = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retryMs = 5_000;
  const active = () => document.visibilityState === "visible" && navigator.onLine;
  const schedule = (delay = 100) => {
    if (stopped || busy || blocked || !dirty || !active() || timer) return;
    timer = setTimeout(() => { timer = undefined; void run(); }, delay);
  };
  const invalidate = () => { dirty = true; schedule(); };
  async function run() {
    if (stopped || busy || blocked || !active()) return;
    dirty = false;
    busy = true;
    try {
      await load();
      retryMs = 5_000;
    } catch (error) {
      if (!stopped) fail(error);
      blocked = dataErrorMessage(error, "") === databaseQuotaMessage;
      dirty = true;
      retryMs = Math.min(retryMs * 2, 5 * 60_000);
    } finally {
      busy = false;
      schedule(retryMs);
    }
  }
  const resume = () => { if (active()) invalidate(); };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", resume);
  const fallback = setInterval(invalidate, intervalMs);
  invalidate();
  return {
    invalidate,
    stop() {
      stopped = true;
      clearTimeout(timer);
      clearInterval(fallback);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    },
  };
}
