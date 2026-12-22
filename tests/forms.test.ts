import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { DB, type Env } from "../worker/db";
import { manageForm, publicForm, formCsv } from "../worker/forms";
import { defaultForm, publicFormSchema } from "../shared/forms";
import { canAccess, type Board } from "../shared/model";

export const formBoard = { id: "products", name: "Uniformes", groups: ["Pedidos"], columns: [{ id: "size", name: "Tamanho", type: "text" }], department: "Produtos", accessPolicy: "department", teamIds: ["produtos"], visibility: "private", memberIds: [], module: "work" } as unknown as Board;
let records: Map<string, any>, db: DB;
beforeEach(() => {
  records = new Map([["boards/products", formBoard]]);
  db = new DB({ APP_ORIGIN: "https://farol.test", SUPABASE_URL: "https://storage.test", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test" } as Env);
  vi.spyOn(db, "get").mockImplementation(async p => structuredClone(records.get(p) ?? null));
  vi.spyOn(db, "versioned").mockImplementation(async p => records.has(p) ? { data: structuredClone(records.get(p)), updateTime: "v1" } : null);
  vi.spyOn(db, "commit").mockImplementation(async writes => { for (const w of writes) records.set(w.path, structuredClone(w.data)); });
  vi.spyOn(db, "remove").mockImplementation(async p => { records.delete(p); });
  vi.spyOn(db, "page").mockImplementation(async p => ({ items: [...records].filter(([k]) => k.startsWith(p + "/")).map(([, v]) => structuredClone(v)), nextPageToken: "" }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function configure() {
  const config = defaultForm(formBoard);
  config.fields.push({ id: "size", label: "Tamanho", help: "", type: "text", required: true, target: "size", options: [] }, { id: "file", label: "Comprovante", help: "", type: "file", required: true, target: "", options: [] });
  const result = await manageForm(db, formBoard, "POST", { config }, "https://farol.test") as { url: string };
  return result.url.split("/").at(-1)!;
}
it.each(["reordered", "changed"])("valida versão estável na configuração e no envio do formulário: %s", async version => {
  await manageForm(db, formBoard, "POST", { config: defaultForm(formBoard) }, "https://farol.test");
  const board = structuredClone(records.get("boards/products"));
  vi.mocked(db.versioned).mockImplementation(async path => {
    if (!records.has(path)) return null;
    const data = structuredClone(records.get(path));
    return { data: path === "boards/products"
      ? version === "changed" ? { ...data, updatedAt: "2099-01-01" } : Object.fromEntries(Object.entries(data).reverse())
      : data, updateTime: "v1" };
  });
  const manage = () => manageForm(db, board, "POST", { config: defaultForm(board) }, "https://farol.test");
  const submit = () => {
    const data = new FormData(); data.set("name", "Solicitação");
    return publicForm(new Request(`https://farol.test/forms/${board.formKey}`, { method: "POST", body: data }), db, board.formKey, async () => {});
  };
  if (version === "changed") {
    await expect(manage()).rejects.toMatchObject({ status: 409 });
    await expect(submit()).rejects.toMatchObject({ status: 409 });
    expect([...records.keys()].some(path => path.includes("/items/"))).toBe(false);
  } else {
    await expect(manage()).resolves.toHaveProperty("url");
    expect((await submit()).status).toBe(200);
    expect([...records.values()].some(value => value.name === "Solicitação")).toBe(true);
  }
});
it("configura, recebe anexo privado, mapeia colunas e preserva respostas após regenerar/revogar", async () => {
  const key = await configure();
  const upload = vi.fn().mockResolvedValue(Response.json({})); vi.stubGlobal("fetch", upload);
  const data = new FormData(); data.set("name", "Uniforme Ana"); data.set("size", "M"); data.set("file", new File(["comprovante"], "comprovante.txt"));
  const limit = vi.fn();
  const response = await publicForm(new Request(`https://farol.test/forms/${key}`, { method: "POST", body: data }), db, key, limit);
  expect(response.status).toBe(200); expect(limit).toHaveBeenCalledOnce();
  const item = [...records].find(([k]) => k.startsWith("boards/products/items/"))![1];
  expect(item).toMatchObject({ name: "Uniforme Ana", group: "Pedidos", values: { size: "M" }, formResponse: { answers: { size: "M", file: "comprovante.txt" } } });
  expect(upload.mock.calls[0][0]).toContain("/storage/v1/object/gestao/products/");
  expect([...records.keys()].some(k => k.startsWith("boards/products/attachments/"))).toBe(true);
  const page = await (await publicForm(new Request(`https://farol.test/forms/${key}`), db, key, limit)).text();
  expect(page).not.toContain("Uniforme Ana"); expect(page).not.toContain("comprovante.txt");
  expect(canAccess(formBoard, "eventos", "member", ["eventos"])).toBe(false);
  expect(await (await formCsv(db, formBoard)).text()).toContain('"M"');
  const board = records.get("boards/products");
  await manageForm(db, board, "POST", { regenerate: true }, "https://farol.test");
  await expect(publicForm(new Request(`https://farol.test/forms/${key}`), db, key, limit)).rejects.toMatchObject({ status: 404 });
  await manageForm(db, records.get("boards/products"), "DELETE", {}, "https://farol.test");
  expect((await manageForm(db, records.get("boards/products"), "GET", {}, "https://farol.test") as any).count).toBe(1);
  expect(records.has(`boards/products/items/${item.id}`)).toBe(true);
});
it("rejeita campos inválidos, e-mail ausente e mapeamento incompatível", async () => {
  expect(publicFormSchema.safeParse({ ...defaultForm(formBoard), requireEmail: true }).success).toBe(false);
  const config = defaultForm(formBoard); config.fields[0].target = "unknown";
  await expect(manageForm(db, formBoard, "POST", { config }, "https://farol.test")).rejects.toMatchObject({ status: 400 });
});
it("honeypot não grava e encerramento não recebe respostas", async () => {
  const key = await configure(), data = new FormData(); data.set("website", "spam");
  await publicForm(new Request(`https://farol.test/forms/${key}`, { method: "POST", body: data }), db, key, async () => {});
  expect([...records.keys()].filter(k => k.includes("/items/"))).toHaveLength(0);
  const board = records.get("boards/products"); board.publicForm.closesAt = "2000-01-01T00:00:00Z";
  const response = await publicForm(new Request(`https://farol.test/forms/${key}`, { method: "POST", body: data }), db, key, async () => { throw Error("should not reach"); });
  expect(await response.text()).toContain("encerrado");
});
it("aplica validação de e-mail, opções e tamanho máximo antes de gravar", async () => {
  const config = defaultForm(formBoard);
  config.requireEmail = true;
  config.fields.push({ id: "email", label: "E-mail", type: "email", required: true, target: "", help: "", options: [] }, { id: "sport", label: "Modalidade", type: "select", required: true, target: "", help: "", options: ["Natação"] });
  const result = await manageForm(db, formBoard, "POST", { config }, "https://farol.test") as { url: string };
  const key = result.url.split("/").at(-1)!;
  for (const [email, sport] of [["inválido", "Natação"], ["ana@example.test", "Outra"]]) {
    const data = new FormData(); data.set("name", "Ana"); data.set("email", email); data.set("sport", sport);
    await expect(publicForm(new Request(result.url, { method: "POST", body: data }), db, key, async () => {})).rejects.toMatchObject({ status: 400 });
  }
  await expect(publicForm(new Request(result.url, { method: "POST", headers: { "Content-Length": String(12 * 1024 * 1024), "Content-Type": "multipart/form-data; boundary=test" }, body: "x" }), db, key, async () => {})).rejects.toMatchObject({ status: 413 });
  expect([...records.keys()].filter(k => k.includes("/items/"))).toHaveLength(0);
});
