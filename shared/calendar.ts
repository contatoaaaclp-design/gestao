import type { Board, Item } from "./model";

export type CalendarReference = { userId: string; eventId: string; generation?: number };
export type CalendarLink = CalendarReference & {
  enabled: boolean; fingerprint: string; error?: string; syncedAt?: string;
  automatic?: boolean; intendedDepartment?: string; actualDepartment?: string; fallbackReason?: string;
  syncState?: "pending" | "syncing" | "synced" | "removed" | "error";
  previous?: CalendarReference; eventRemoved?: boolean;
  leaseId?: string; leaseUntil?: string; attempts?: number; nextAttemptAt?: string | null;
  lastAttemptFingerprint?: string;
};
const directorates = ["Esportes", "Eventos", "Marketing", "Produtos", "Sociocultural"];

export function calendarDepartment(board: Board, item: Pick<Item, "department" | "owner">, ownerDepartment = "") {
  // Minutes and Finance remain institutional even if their item is assigned.
  if (board.accessPolicy === "mesa" || /(?:^|-)(atas|financeiro)(?:-|$)/i.test(board.id)) return "Mesa";
  if (board.accessPolicy === "department") return directorates.includes(board.department ?? "") ? board.department! : "Mesa";
  if (ownerDepartment === "Mesa") return "Mesa";
  // A confirmed transfer changes the owning department even when the person stays.
  if (directorates.includes(item.department ?? "")) return item.department!;
  if (directorates.includes(ownerDepartment)) return ownerDepartment;
  return directorates.includes(item.department ?? "") ? item.department! : "Mesa";
}

export function calendarSyncStatus(item: Item, fingerprintMatches: boolean) {
  const link = item.googleCalendar;
  if (!link) return { state: "not_sent", intendedDepartment: null, actualDepartment: null, fallbackReason: null,
    error: null, syncedAt: null, nextAttemptAt: null, action: "Envie pelo item ou confirme uma proposta com prazo." };
  return { state: link.error ? "error" : !fingerprintMatches || link.syncState === "pending" || link.syncState === "syncing" ? "pending" : link.syncState === "removed" || !link.enabled ? "not_sent" : "synced",
    intendedDepartment: link.intendedDepartment ?? null, actualDepartment: link.actualDepartment ?? null,
    fallbackReason: link.fallbackReason || null, error: link.error || null, syncedAt: link.syncedAt || null,
    nextAttemptAt: link.nextAttemptAt ?? null,
    action: link.error ? "Confira a conexão da Agenda indicada e tente novamente pelo item." : link.fallbackReason ? "Conecte a Agenda da diretoria. O Farol tentará migrar o evento após a próxima verificação." : null };
}
