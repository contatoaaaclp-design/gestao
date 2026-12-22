import { z } from "zod";
import { itemInput, type Item } from "../shared/model";
const prefix = "farol-draft:";
const schema = z.object({
  dirty: z.boolean(),
  text: z.string().max(10000),
  draft: itemInput.extend({ name: z.string().max(240), updatedAt: z.string() }),
});
export const draftKey = (uid: string, item: Item) =>
  `${prefix}${uid}:${item.boardId}:${item.id}`;
export function draftStorage(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}
export function readDraft(
  storage: Storage | undefined,
  key: string,
  item: Item,
) {
  try {
    const value = schema.parse(JSON.parse(storage?.getItem(key) ?? "null"));
    return { ...value, draft: { ...item, ...value.draft } as Item };
  } catch {
    return null;
  }
}
export function writeDraft(
  storage: Storage | undefined,
  key: string,
  value: { draft: Item; dirty: boolean; text: string },
) {
  try {
    if (value.dirty || value.text) storage?.setItem(key, JSON.stringify(value));
    else storage?.removeItem(key);
  } catch {
    /* Editing remains available when browser storage is full/disabled. */
  }
}
export function clearDrafts(storage: Storage | undefined) {
  try {
    if (storage)
      for (const key of Object.keys(storage))
        if (key.startsWith(prefix)) storage.removeItem(key);
  } catch {
    /* Storage may be disabled. */
  }
}
