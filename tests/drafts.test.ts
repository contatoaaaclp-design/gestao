import { expect, it } from "vitest";
import { draftKey, readDraft, writeDraft, clearDrafts } from "../src/drafts";
import { newItem } from "../shared/model";
it("recupera rascunho e versão original, limpa ao salvar e isola por usuário", () => {
  const storage = {
    getItem(key: string) {
      return (this as any)[key] ?? null;
    },
    setItem(key: string, value: string) {
      (this as any)[key] = value;
    },
    removeItem(key: string) {
      delete (this as any)[key];
    },
  } as unknown as Storage;
  const item = newItem("board", "Original"),
    key = draftKey("ana", item);
  writeDraft(storage, key, {
    draft: { ...item, name: "Editado" },
    dirty: true,
    text: "Comentário pendente",
  });
  expect(
    readDraft(storage, key, { ...item, updatedAt: "nova-versao" })?.draft,
  ).toMatchObject({ name: "Editado", updatedAt: item.updatedAt });
  expect(readDraft(storage, draftKey("bruno", item), item)).toBeNull();
  writeDraft(storage, key, { draft: item, dirty: false, text: "" });
  expect(readDraft(storage, key, item)).toBeNull();
  writeDraft(storage, key, { draft: item, dirty: true, text: "" });
  storage.setItem("other-setting", "preservar");
  clearDrafts(storage);
  expect(storage.getItem(key)).toBeNull();
  expect(storage.getItem("other-setting")).toBe("preservar");
});
