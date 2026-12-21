export type Recurrence = {
  enabled: boolean;
  frequency: "weekly" | "fortnightly" | "monthly";
  start: string;
  next: string;
  owner: string;
  createdBy: string;
  updatedAt: string;
};
export function nextOccurrence(
  date: string,
  frequency: Recurrence["frequency"],
  anchor: string,
) {
  const value = new Date(date + "T12:00:00Z");
  if (frequency !== "monthly")
    value.setUTCDate(value.getUTCDate() + (frequency === "weekly" ? 7 : 14));
  else {
    const month = value.getUTCMonth() + 1,
      year = value.getUTCFullYear();
    const day = Math.min(
      Number(anchor.slice(8, 10)),
      new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
    );
    value.setUTCDate(1);
    value.setUTCMonth(month);
    value.setUTCDate(day);
  }
  return value.toISOString().slice(0, 10);
}
