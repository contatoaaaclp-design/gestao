import { test, expect } from "@playwright/test";
import { DB, type Env, HttpError } from "../worker/db";
import { defaultForm } from "../shared/forms";
import type { Board, Item } from "../shared/model";
import { manageForm, publicForm } from "../worker/forms";
import { boardAccess, type Actor } from "../worker/auth";
import AxeBuilder from "@axe-core/playwright";

test("monta formulário, envia anexo privado e bloqueia acesso de outra diretoria", async ({ page }) => {
  const board = { id: "produtos", name: "Uniformes Marine", department: "Produtos", accessPolicy: "department", teamIds: ["produtos"], visibility: "private", memberIds: [], groups: ["Pedidos"], columns: [{ id: "size", name: "Tamanho", type: "text" }], module: "work" } as unknown as Board;
  const records = new Map<string, any>([["boards/produtos", board]]);
  const db = new DB({ SUPABASE_URL: "https://storage.test", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test" } as Env);
  db.get = async <T,>(p: string) => structuredClone(records.get(p) ?? null) as T | null;
  db.versioned = async <T,>(p: string) => records.has(p) ? { data: structuredClone(records.get(p)) as T, updateTime: "v1" } : null;
  db.commit = async writes => { for (const w of writes) records.set(w.path, structuredClone(w.data)); };
  const config = defaultForm(board);
  config.fields.push({ id: "size", label: "Tamanho", type: "text", target: "size", help: "Use P, M ou G", required: true, options: [] }, { id: "file", label: "Comprovante", type: "file", target: "", help: "", required: true, options: [] });
  const result = await manageForm(db, board, "POST", { config }, "http://127.0.0.1:5173") as { url: string };
  const key = result.url.split("/").at(-1)!;
  // Exercise the production handler, with only DB and Supabase transport replaced.
  const realFetch = globalThis.fetch;
  let uploaded = false;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://storage.test/storage/v1/object/gestao/")) { uploaded = true; return Response.json({}); }
    return realFetch(input, init);
  };
  try {
    await page.route("**/forms/*", async route => {
      const r = route.request();
      const req = new Request(r.url(), { method: r.method(), headers: r.headers(), ...(r.method() === "POST" ? { body: new Uint8Array(r.postDataBuffer()!) } : {}) });
      const response = await publicForm(req, db, key, async () => {});
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
    });
    await page.goto(result.url);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
    await page.getByLabel("Assunto").fill("Pedido Ana");
    await page.getByLabel("Tamanho").fill("M");
    await page.getByLabel("Comprovante").setInputFiles({ name: "comprovante.txt", mimeType: "text/plain", buffer: Buffer.from("Pagamento") });
    await page.getByRole("button", { name: "Enviar solicitação" }).click();
    await expect(page.getByRole("status")).toContainText("Recebemos");
    const item = [...records].find(([p]) => p.startsWith("boards/produtos/items/"))![1] as Item;
    expect(item).toMatchObject({ name: "Pedido Ana", group: "Pedidos", values: { size: "M" } });
    expect(uploaded).toBe(true);
    const outsider = { uid: "eventos", member: { id: "eventos", role: "member", active: true, department: "Eventos", teamIds: ["eventos"] }, connector: false, boardIds: [], scopes: [] } as unknown as Actor;
    await expect(boardAccess(db, outsider, board.id)).rejects.toBeInstanceOf(HttpError);
    // Downloads require boardAccess before downloadFile; no route exposes them publicly.
    expect([...records.keys()].filter(p => p.includes("/attachments/"))).toHaveLength(1);
    await page.goto(result.url);
    await expect(page.locator("body")).not.toContainText("Pedido Ana");
    await expect(page.locator("body")).not.toContainText("comprovante.txt");
  } finally { globalThis.fetch = realFetch; }
});
