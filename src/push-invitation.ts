export const pushInvitationKey = "farol-push-invitation-v1";
export const pushSessionKey = "farol-push-invitation-session-v1";
export const pushInvitationInterval = 7 * 24 * 60 * 60 * 1000;
type Store = Pick<Storage, "getItem" | "setItem">;

// Device preference, deliberately independent of the signed-in account.
// Count impressions: reloads and abandoned cards cannot spam either.
export function claimPushInvitation(storage: Store, session: Store, now = Date.now()) {
  try {
    if (session.getItem(pushSessionKey)) return false;
    const raw = storage.getItem(pushInvitationKey);
    const previous = raw ? JSON.parse(raw) : { count: 0, shownAt: 0 };
    if (!Number.isInteger(previous.count) || previous.count < 0 ||
        !Number.isFinite(previous.shownAt) || previous.shownAt < 0 ||
        previous.count >= 3 ||
        (previous.count > 0 && now - previous.shownAt < pushInvitationInterval)) return false;
    // Fail closed if persistence is unavailable; manual activation stays in Settings.
    storage.setItem(pushInvitationKey, JSON.stringify({ count: previous.count + 1, shownAt: now }));
    session.setItem(pushSessionKey, "shown");
    return true;
  } catch { return false; }
}
