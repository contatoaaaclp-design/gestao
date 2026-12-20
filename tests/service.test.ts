import { expect, it } from "vitest";
import { businessMinutes } from "../shared/service";
it("desconta noites e finais de semana no SLA", () => {
  expect(businessMinutes("2026-12-18T20:00:00Z", "2026-12-21T13:00:00Z")).toBe(
    120,
  );
});
it("considera expediente personalizado", () => {
  expect(
    businessMinutes("2026-12-20T12:00:00Z", "2026-12-20T16:00:00Z", {
      start: 8,
      end: 12,
      days: [0],
    }),
  ).toBe(180);
});
