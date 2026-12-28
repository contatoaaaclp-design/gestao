// Explicit collection allowlists: credentials and authentication data never enter exports.
export const boardBackupKinds = [
  "savedViews",
  "items",
  "comments",
  "automations",
  "documents",
  "activities",
  "attachments",
  "templates",
  "finance",
  "financeSnapshots",
  "guestViews",
  "meetingReviews",
  "eventRecords",
  "eventBadges",
  "productVariants",
  "productOrders",
  "productSettings",
  "budgets",
  "bankImportSettings",
  "materials",
  "offices",
  "retrospective",
] as const;
export const protectedBackupKinds = [
  "proposals",
  "migrationSources",
  "migrationReports",
  "organization",
  "handovers",
  "dashboardPreferences",
  "weeklyClosures",
  "meetingActions",
  "officeCounters",
] as const;
export function backupSafe(value: any): any {
  if (Array.isArray(value)) return value.map(backupSafe);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key]) => !/password|senha|token|secret|credential|formKey/i.test(key),
      )
      .map(([key, entry]) => [key, backupSafe(entry)]),
  );
}
export function backupOverdue(createdAt?: string, time = Date.now()) {
  return (
    !createdAt ||
    !Number.isFinite(Date.parse(createdAt)) ||
    time - Date.parse(createdAt) > 35 * 86400000
  );
}
