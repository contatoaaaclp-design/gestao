import { it, expect } from "vitest";
import * as Y from "yjs";
it("mescla edições simultâneas sem perder o texto de outro usuário", () => {
  const initial = new Y.Doc();
  initial.getText("content").insert(0, "Projeto");
  const a = new Y.Doc(),
    b = new Y.Doc();
  Y.applyUpdate(a, Y.encodeStateAsUpdate(initial));
  Y.applyUpdate(b, Y.encodeStateAsUpdate(initial));
  a.getText("content").insert(0, "Novo ");
  b.getText("content").insert(7, " da equipe");
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  expect(a.getText("content").toString()).toBe("Novo Projeto da equipe");
  expect(b.getText("content").toString()).toBe(a.getText("content").toString());
});
