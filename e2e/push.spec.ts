import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { seed, demoMembers } from "../src/seed";
import { defaultEmailPreferences } from "../shared/email";

type Mode = "default" | "granted" | "denied" | "unsupported" | "no-worker" | "unregistered" | "disabled" | "anonymous";
async function harness(page: Page, mode: Mode = "default") {
  const fixture = seed();
  const member = demoMembers[0];
  const requests: string[] = [];
  let registered = mode === "granted" ? "https://fcm.googleapis.com/test-device" : "";
  await page.addInitScript(({ fixture, member, mode }) => {
    const f = (window as any).pushFixture = { ...fixture, member, requests: 0, gestures: [] as boolean[], subscribed: 0, unsubscribed: 0,
      subscription: null as { endpoint: string; toJSON(): object; unsubscribe(): Promise<boolean> } | null,
      permission: (["granted", "unregistered"].includes(mode) ? "granted" : mode === "denied" ? "denied" : "default") as NotificationPermission,
      now: Date.UTC(2026, 11, 28) };
    Date.now = () => f.now;
    class Notifications {
      static get permission() { return f.permission; }
      static requestPermission() {
        f.requests++; f.gestures.push(navigator.userActivation.isActive);
        f.permission = "granted";
        return Promise.resolve("granted");
      }
    }
    Object.defineProperty(window, "Notification", { configurable: true, value: Notifications });
    Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
    const subscription = {
      endpoint: "https://fcm.googleapis.com/test-device",
      toJSON: () => ({ endpoint: "https://fcm.googleapis.com/test-device", expirationTime: null, keys: { p256dh: "a".repeat(87), auth: "b".repeat(22) } }),
      unsubscribe: async () => { f.unsubscribed++; f.subscription = null; return true; },
    };
    f.subscription = ["granted", "unregistered"].includes(mode) ? subscription : null;
    const worker = { pushManager: {
      getSubscription: async () => f.subscription,
      subscribe: async () => { f.subscribed++; f.subscription = subscription; return subscription; },
    } };
    if (mode === "no-worker") delete (Object.getPrototypeOf(navigator) as any).serviceWorker;
    else Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: Object.assign(new EventTarget(), { ready: Promise.resolve(worker) }) });
    if (mode === "unsupported") delete (window as any).PushManager;
  }, { fixture, member, mode });
  await page.route(/\/firebase_auth\.js/, route => route.fulfill({ contentType: "text/javascript", body: `
    const user=${mode === "anonymous" ? "null" : "{uid:'demo',getIdToken:async()=> 'local-test'}"};
    export const getAuth=()=>({currentUser:user}); export class GoogleAuthProvider {}
    export const onAuthStateChanged=(_,next)=>{queueMicrotask(()=>next(user));return()=>{}};
    export const signInWithPopup=async()=>{};export const signOut=async()=>{};
  ` }));
  await page.route(/\/firebase_firestore\.js/, route => route.fulfill({ contentType: "text/javascript", body: `
    export const getFirestore=()=>({});
    export const collection=(_, ...parts)=>({path:parts.join('/'),type:'collection'});
    export const doc=(_, ...parts)=>({path:parts.join('/'),type:'document'});
    export const query=(ref,..._)=>ref;export const documentId=()=>'';
    export const orderBy=()=>{};export const limit=()=>{};export const startAfter=()=>{};export const where=()=>{};
    export function onSnapshot(ref,...args){
      const f=window.pushFixture, next=args.find(a=>typeof a==='function'); let stopped=false;
      queueMicrotask(()=>{if(stopped)return;
        const kind=ref.path.split('/').at(-1), values=kind==='members'?[f.member]:(f[kind]??[]);
        const value=ref.path==='members/demo'?f.member:f.boards.find(b=>'boards/'+b.id===ref.path)??{};
        const docs=values.map(v=>({id:v.id,data:()=>v}));
        next({id:ref.path.split('/').at(-1),exists:()=>true,data:()=>value,docs,size:docs.length,docChanges:()=>docs.map(doc=>({doc})),metadata:{fromCache:false}});
      });return()=>{stopped=true};
    }
  ` }));
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const method = route.request().method();
    requests.push(`${method} ${path}`);
    if (path === "/push") {
      if (method === "POST") registered = route.request().postDataJSON().endpoint;
      if (method === "DELETE") registered = "";
      return route.fulfill({ json: method === "GET" ? { enabled: mode !== "disabled", publicKey: "BA".repeat(43), registeredEndpoint: registered } : { ok: true } });
    }
    const json = path === "/boards" ? fixture.boards : path === "/email" ? { preferences: defaultEmailPreferences, configured: false, needsReview: 0 } : path === "/inbox" ? { proposals: [], notifications: [] } : path === "/integrations" || path === "/health" ? {} : [];
    await route.fulfill({ json });
  });
  await page.goto("/app");
  if (mode !== "anonymous") await expect(page.getByRole("button", { name: "Configurações", exact: true })).toBeVisible();
  return requests;
}
const card = (page: Page) => page.getByRole("region", { name: "Os avisos do Farol, perto de você" });
async function settings(page: Page) {
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  return page.getByRole("region", { name: "Notificações neste aparelho", exact: true });
}

test("primeira abertura explica Push, é acessível e só pede permissão no clique de teclado", async ({ page }, info) => {
  const requests = await harness(page);
  await expect(card(page)).toBeVisible();
  expect(await page.evaluate(() => (window as any).pushFixture.requests)).toBe(0);
  const audit = await new AxeBuilder({ page }).include(".push-invitation").analyze();
  expect(audit.violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
  await page.screenshot({ path: info.outputPath("push-first-open.png") });
  const activate = card(page).getByRole("button", { name: "Ativar notificações" });
  await activate.focus(); await expect(activate).toBeFocused(); await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Notificações ativas neste aparelho." })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  expect(requests.filter(r => r === "POST /push")).toHaveLength(1);
  expect(await page.evaluate(() => { const f = (window as any).pushFixture; return { requests: f.requests, gestures: f.gestures, subscribed: f.subscribed }; })).toEqual({ requests: 1, gestures: [true], subscribed: 1 });
  await expect(await settings(page)).toContainText("Ativo neste aparelho");
});

test("Agora não respeita sessão, sete dias e teto de três por aparelho", async ({ page }) => {
  const requests = await harness(page);
  await expect(card(page)).toBeVisible();
  await card(page).getByRole("button", { name: "Agora não" }).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload(); await expect(await settings(page)).toContainText("Desativado");
  await expect(card(page)).toHaveCount(0);
  async function nextSession(days: number) {
    await page.evaluate(days => {
      sessionStorage.removeItem("farol-push-invitation-session-v1");
      const value = JSON.parse(localStorage.getItem("farol-push-invitation-v1")!);
      value.shownAt = Date.now() - days * 86400000;
      localStorage.setItem("farol-push-invitation-v1", JSON.stringify(value));
    }, days);
    await page.reload();
  }
  await nextSession(6); await expect(await settings(page)).toContainText("Desativado"); await expect(card(page)).toHaveCount(0);
  for (let i = 0; i < 2; i++) {
    await nextSession(7); await expect(card(page)).toBeVisible();
    await card(page).getByRole("button", { name: "Agora não" }).click();
  }
  await nextSession(8); await expect(await settings(page)).toContainText("Desativado"); await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("farol-push-invitation-v1")!).count)).toBe(3);
  expect(requests.filter(r => r === "POST /push")).toHaveLength(0);
});

test("permissão concedida e inscrição registrada: sem convite, estado ativo e desativação", async ({ page }) => {
  const requests = await harness(page, "granted");
  const panel = await settings(page);
  await expect(panel).toContainText("Ativo neste aparelho"); await expect(card(page)).toHaveCount(0);
  await panel.getByRole("button", { name: "Desativar notificações" }).click();
  await expect(panel).toContainText("Desativado");
  expect(requests).toContain("DELETE /push");
  expect(await page.evaluate(() => (window as any).pushFixture.unsubscribed)).toBe(1);
  expect(await page.evaluate(() => (window as any).pushFixture.requests)).toBe(0);
});

test("inscrição só no navegador não é ativa; Configurações registra sem novo pedido nativo", async ({ page }) => {
  const requests = await harness(page, "unregistered");
  const panel = await settings(page);
  await expect(panel).toContainText("Desativado"); await expect(card(page)).toHaveCount(0);
  await panel.getByRole("button", { name: "Ativar notificações" }).click();
  await expect(panel).toContainText("Ativo neste aparelho");
  expect(requests).toContain("POST /push");
  expect(await page.evaluate(() => (window as any).pushFixture.requests)).toBe(0);
});

test("permissão negada: sem convite ou pedido repetido, orientação visível em Configurações", async ({ page }) => {
  await harness(page, "denied");
  const panel = await settings(page);
  await expect(panel).toContainText("Bloqueado pelo navegador"); await expect(panel).toContainText("permita notificações para o Farol");
  await expect(panel.getByRole("button", { name: "Ativar notificações" })).toHaveCount(0);
  await expect(card(page)).toHaveCount(0);
  await page.reload(); await expect(await settings(page)).toContainText("Bloqueado pelo navegador");
  expect(await page.evaluate(() => (window as any).pushFixture.requests)).toBe(0);
});

for (const mode of ["unsupported", "no-worker"] as const) test(`sem suporte (${mode}): sem convite, erro ou chamada Push`, async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  const requests = await harness(page, mode);
  await expect(await settings(page)).toContainText("Este navegador não oferece Web Push");
  await expect(card(page)).toHaveCount(0);
  expect(requests.some(r => r.includes("/push"))).toBe(false); expect(errors).toEqual([]);
});

test("falha no registro não confirma ativação; permite tentar novamente nas Configurações", async ({ page }) => {
  await harness(page);
  await page.route("**/api/v1/push", route => route.request().method() === "POST"
    ? route.fulfill({ status: 503, json: { error: "Sem conexão com o serviço." } }) : route.fallback());
  await card(page).getByRole("button", { name: "Ativar notificações" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível ativar" })).toBeVisible();
  const panel = await settings(page); await expect(panel).toContainText("Desativado");
  await page.unroute("**/api/v1/push");
  await panel.getByRole("button", { name: "Ativar notificações" }).click();
  await expect(panel).toContainText("Ativo neste aparelho");
  expect(await page.evaluate(() => (window as any).pushFixture.requests)).toBe(1);
});

test("serviço não configurado: não convida nem solicita permissão", async ({ page }) => {
  await harness(page, "disabled");
  const panel = await settings(page);
  await expect(panel).toContainText("aguarda a configuração institucional");
  await expect(panel.getByRole("button", { name: "Ativar notificações" })).toBeDisabled();
  await expect(card(page)).toHaveCount(0);
});

test("abertura sem login não convida nem consulta inscrição", async ({ page }) => {
  const requests = await harness(page, "anonymous");
  await expect(page.getByRole("button", { name: "Entrar", exact: true }).first()).toBeVisible();
  await expect(card(page)).toHaveCount(0); expect(requests.some(r => r.includes("/push"))).toBe(false);
});

test("revalida inscrição no servidor ao voltar a Configurações após expiração", async ({ page }) => {
  await harness(page, "granted");
  await expect(await settings(page)).toContainText("Ativo neste aparelho");
  await page.getByRole("button", { name: "Gestão do trabalho", exact: true }).click();
  await page.route("**/api/v1/push", route => route.request().method() === "GET"
    ? route.fulfill({ json: { enabled: true, publicKey: "BA".repeat(43), registeredEndpoint: "" } }) : route.fallback());
  await expect(await settings(page)).toContainText("Desativado");
  await page.unroute("**/api/v1/push");
  const panel = page.getByRole("region", { name: "Notificações neste aparelho", exact: true });
  await panel.getByRole("button", { name: "Ativar notificações" }).click();
  await expect(panel).toContainText("Ativo neste aparelho");
  expect(await page.evaluate(() => {
    const f = (window as any).pushFixture;
    return { subscribed: f.subscribed, unsubscribed: f.unsubscribed };
  })).toEqual({ subscribed: 1, unsubscribed: 1 });
  expect(await page.evaluate(() => (window as any).pushFixture.requests)).toBe(0);
});

test("revalida inscrição ao retornar ao app sem manter estado ativo antigo", async ({ page }) => {
  await harness(page, "granted");
  const panel = await settings(page);
  await expect(panel).toContainText("Ativo neste aparelho");
  await page.route("**/api/v1/push", route => route.request().method() === "GET"
    ? route.fulfill({ json: { enabled: true, publicKey: "BA".repeat(43), registeredEndpoint: "" } }) : route.fallback());
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(panel).toContainText("Desativado");
  expect(await page.evaluate(() => (window as any).pushFixture.requests)).toBe(0);
});
