import { test, expect, type Page } from "@playwright/test";
import { seed, demoMembers } from "../src/seed";
import { mkdir, writeFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";

test("aviso mantém contraste durante a animação de entrada", async ({ page }) => {
  await page.goto("/demo");
  await page.addStyleTag({ content: ".toast { animation-duration:100s!important; animation-timing-function:linear!important; animation-fill-mode:both!important; }" });
  await page.getByLabel("Status de Definir objetivos do trimestre", { exact: true }).selectOption("Em andamento");
  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();
  await toast.evaluate(async element => {
    const animation = element.getAnimations()[0];
    if (!animation) throw Error("A animação de entrada precisa estar ativa neste teste.");
    await animation.ready; animation.pause(); animation.currentTime = 30000;
  });
  const audit = await new AxeBuilder({ page }).analyze();
  expect(audit.violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
});

// Real React components/provider, mocked auth/Firestore transport and API.
// No institutional data, writes, tokens or billable reads.
async function harness(page: Page, transfer = false) {
  page.on("pageerror", error => console.error("harness page error:", error.message));
  const fixture = seed();
  const board = fixture.boards[0], item = fixture.items.find(i => i.boardId === board.id)!;
  if (transfer) { board.accessPolicy = "shared"; board.department = ""; item.department = "Marketing"; item.owner = ""; }
  await page.addInitScript(({ board, item, member }) => {
    (window as any).feedbackFixture = { board, item, member, subscriptions: [], delivered: 0 };
  }, { board, item, member: transfer ? { ...demoMembers[0], role: "member", department: "Marketing" } : demoMembers[0] });
  await page.route(/\/firebase_auth\.js/, route => route.fulfill({ contentType: "text/javascript", body: `
    const user={uid:'demo',getIdToken:async()=> 'local-test'};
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
      const f=window.feedbackFixture, next=args.find(a=>typeof a==='function');
      f.subscriptions.push(ref.path);let stopped=false;
      queueMicrotask(()=>{if(stopped)return;
        const values=ref.path==='members'?[f.member]:ref.path.endsWith('/items')?[f.item]:[];
        const value=ref.path==='members/demo'?f.member:ref.path==='boards/'+f.board.id?f.board:{};
        const docs=values.map(v=>({id:v.id,data:()=>v}));f.delivered+=ref.type==='document'?1:docs.length;
        next({id:ref.path.split('/').at(-1),exists:()=>true,data:()=>value,docs,size:docs.length,docChanges:()=>docs.map(doc=>({doc})),metadata:{fromCache:false}});
      });return()=>{stopped=true};
    }
  ` }));
  await page.route("**/src/main.tsx*", async route => {
    // Match Vite's HMR URLs so dynamically loaded details share the same context.
    const source = await (await route.fetch()).text();
    const moduleUrl = (name: string) => source.match(new RegExp(`["'](/src/${name}\\.tsx[^"']*)["']`))?.[1] ?? `/src/${name}.tsx`;
    await route.fulfill({ contentType: "text/javascript", body: `
    import React from '/node_modules/.vite/deps/react.js';
    import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
    import {DataProvider,useData} from '${moduleUrl("data")}';
    import {ActionFeedback,act,Toast} from '${moduleUrl("ui")}';
    import {ItemDialog} from '/src/ItemDialog.tsx';
    import '/src/style.css';
    const h=React.createElement;
    function Screen(){
      const data=useData(),[detail,setDetail]=React.useState(false), f=window.feedbackFixture;
      const item=data.state.items.find(i=>i.id===f.item.id);
      return h(React.Fragment,null,
        h('button',{onClick:()=>data.setActiveBoard(f.board.id)},'Abrir quadro'),
        h('button',{onClick:()=>act(data.logout)},'Sair da sessão de teste'),
        h('output',{'aria-label':'Itens carregados'},data.state.items.length),
        item&&h('output',{'aria-label':'Status atual'},item.status),
        item&&h('button',{onClick:()=>act(()=>data.put('items',{...item,status:'Feito',updatedAt:new Date().toISOString()}),'Status salvo.')},'Mudar status'),
        item&&h('button',{onClick:()=>act(()=>data.put('items',{...item,name:item.name+' salvo',updatedAt:new Date().toISOString()}),'Item salvo.')},'Salvar item'),
        item&&h('input',{'aria-label':'Estimativa editável',defaultValue:item.estimate,onBlur:e=>act(()=>data.put('items',{...item,estimate:Number(e.target.value),updatedAt:new Date().toISOString()}),'Estimativa salva.')}),
        item&&h('button',{onClick:()=>setDetail(true)},'Abrir item'),
        detail&&h(ItemDialog,{board:f.board,itemId:f.item.id,close:()=>setDetail(false)}),
        ...data.state.proposals.map(p=>h('article',{className:'proposal',key:p.id},
          h('button',{onClick:()=>act(()=>data.api('/proposals/'+p.id+'/approve',{method:'POST'}),'Proposta aprovada.')},'Confirmar alteração'),
          h('button',{onClick:()=>act(()=>data.api('/proposals/'+p.id+'/reject',{method:'POST'}),'Proposta rejeitada.')},'Rejeitar'))));
    }
    ReactDOM.createRoot(document.getElementById('root')).render(h(ActionFeedback,null,h(DataProvider,null,h(Screen),h(Toast))));
  ` }); });
  const requests: string[] = [];
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    requests.push(`${route.request().method()} ${path}`);
    const json = path === "/boards" ? [board] : path === "/inbox" ? { proposals: [{ id: "p1", boardId: board.id }], notifications: [] } : [];
    await route.fulfill({ json });
  });
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Confirmar alteração", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Abrir quadro", exact: true }).click();
  await expect(page.getByLabel("Status atual")).toBeVisible();
  return { board, item, requests };
}

test("origem propõe transferência pela tela sem salvar alteração direta", async ({ page }) => {
  const { board, item, requests } = await harness(page, true);
  let payload: any;
  await page.route(`**/api/v1/boards/${board.id}/items/${item.id}/transfer`, async route => {
    payload = route.request().postDataJSON();
    await route.fulfill({ status: 201, json: { state: "pending" } });
  });
  await page.getByRole("button", { name: "Abrir item", exact: true }).click();
  await expect(page.getByLabel("Diretoria", { exact: true })).toBeDisabled();
  await page.getByLabel("Diretoria de destino", { exact: true }).selectOption("Produtos");
  await page.getByRole("button", { name: "Propor transferência", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Transferência proposta" })).toBeVisible();
  expect(payload).toEqual({ department: "Produtos", sourceUpdatedAt: item.updatedAt });
  expect(requests).not.toContain(`PUT /boards/${board.id}/items/${item.id}`);
});

test("status dá feedback imediato, bloqueia duplicação e reverte falha sem reler quadro", async ({ page }) => {
  const { board, item, requests } = await harness(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let writes = 0;
  await page.route(`**/api/v1/boards/${board.id}/items/${item.id}`, async route => {
    writes++;
    await gate;
    await route.fulfill({ status: 409, json: { error: "Os dados mudaram. Atualize e tente novamente." } });
  });
  const subscriptions = await page.evaluate(() => [...(window as any).feedbackFixture.subscriptions]);
  const before = [...requests];
  const button = page.getByRole("button", { name: "Mudar status", exact: true });
  await button.click();
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByLabel("Status atual")).toHaveText("Feito");
  await expect(page.getByRole("status").filter({ hasText: "Salvando…" })).toBeVisible();
  await button.dispatchEvent("click");
  release();
  await expect(page.getByLabel("Status atual")).toHaveText(item.status);
  await expect(page.locator(".toast")).toContainText("Os dados mudaram");
  await expect(button).not.toHaveAttribute("aria-busy");
  expect(writes).toBe(1);
  expect(requests).toEqual(before);
  expect(await page.evaluate(() => (window as any).feedbackFixture.subscriptions)).toEqual(subscriptions);
});

test("resposta da gravação atualiza item e abertura local evita GET duplicado", async ({ page }) => {
  const { board, item, requests } = await harness(page);
  const initialBoardReads = requests.filter(r => r === "GET /boards").length;
  await page.route(`**/api/v1/boards/${board.id}/items/${item.id}`, route => route.fulfill({ json: { ...item, status: "Feito", updatedAt: "2099-01-01T00:00:00Z" } }));
  await page.getByRole("button", { name: "Mudar status", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("Status salvo");
  await expect(page.getByLabel("Status atual")).toHaveText("Feito");
  let duplicateGet = 0;
  await page.route(`**/api/v1/boards/${board.id}/items/${item.id}`, route => { duplicateGet++; return route.fulfill({ json: item }); });
  await page.getByRole("button", { name: "Abrir item", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Detalhes do item" })).toBeVisible();
  expect(duplicateGet).toBe(0);
  expect(requests.filter(r => r === "GET /boards")).toHaveLength(initialBoardReads);
});

test("gravação acionada pelo teclado mantém feedback e resposta após logout não repõe dados", async ({ page }) => {
  const { board, item } = await harness(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/api/v1/boards/${board.id}/items/${item.id}`, async route => {
    await gate;
    await route.fulfill({ json: route.request().postDataJSON() });
  });
  const button = page.getByRole("button", { name: "Mudar status", exact: true });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-busy", "true");
  await page.getByRole("button", { name: "Sair da sessão de teste", exact: true }).click();
  await expect(page.getByLabel("Itens carregados")).toHaveText("0");
  release();
  await expect(page.locator(".action-progress")).toHaveCount(0);
  await expect(page.getByLabel("Itens carregados")).toHaveText("0");
});

test("salvar campo ao sair dele dá feedback sem impedir a navegação por Tab", async ({ page }) => {
  const { board, item } = await harness(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/api/v1/boards/${board.id}/items/${item.id}`, async route => {
    await gate;
    await route.fulfill({ json: route.request().postDataJSON() });
  });
  const input = page.getByLabel("Estimativa editável");
  await input.fill("8");
  await page.keyboard.press("Tab");
  await expect(input).toHaveAttribute("aria-busy", "true");
  await expect(input).not.toBeFocused();
  release();
  await expect(page.locator(".toast")).toContainText("Estimativa salva");
  await expect(input).not.toHaveAttribute("aria-busy");
});

for (const decision of ["approve", "reject"] as const) {
  test(`${decision}: feedback bloqueia decisões concorrentes e aplica resposta sem reiniciar sinal`, async ({ page }) => {
    const { requests } = await harness(page);
    const before = [...requests];
    const subscriptions = await page.evaluate(() => [...(window as any).feedbackFixture.subscriptions]);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(`**/api/v1/proposals/p1/${decision}`, async route => {
      await gate;
      await route.fulfill({ json: { state: decision === "approve" ? "approved" : "rejected" } });
    });
    const buttons = page.locator(".proposal button");
    await page.getByRole("button", { name: decision === "approve" ? "Confirmar alteração" : "Rejeitar", exact: true }).click();
    await expect(buttons.nth(0)).toHaveAttribute("aria-busy", "true");
    await expect(buttons.nth(1)).toHaveAttribute("aria-disabled", "true");
    release();
    await expect(page.locator(".proposal")).toHaveCount(0);
    expect(requests).toEqual(before);
    expect(await page.evaluate(() => (window as any).feedbackFixture.subscriptions)).toEqual(subscriptions);
  });
}

test("movimento reduzido desativa animação do painel", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await harness(page);
  await page.getByRole("button", { name: "Abrir item", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Detalhes do item" });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(element => getComputedStyle(element).animationName)).toBe("none");
});

for (const flow of ["Mudar status", "Salvar item", "Confirmar alteração", "Rejeitar"]) {
  test(`medição controlada: ${flow}`, async ({ page }, testInfo) => {
    const { board, item, requests } = await harness(page);
    const beforeRequests = requests.length;
    const initial = await page.evaluate(() => ({ documents: (window as any).feedbackFixture.delivered, subscriptions: (window as any).feedbackFixture.subscriptions.length }));
    const proposal = flow === "Confirmar alteração" || flow === "Rejeitar";
    const path = proposal ? `/proposals/p1/${flow === "Rejeitar" ? "reject" : "approve"}` : `/boards/${board.id}/items/${item.id}`;
    await page.route(`**/api/v1${path}`, async route => {
      await new Promise(resolve => setTimeout(resolve, 600));
      await route.fulfill({ json: proposal ? { state: flow === "Rejeitar" ? "rejected" : "approved" } : route.request().postDataJSON() });
    });
    await page.evaluate(flow => {
      const metrics = { click: 0, feedbackMs: null as number | null, frameMs: null as number | null, savedMs: null as number | null };
      (window as any).feedbackMeasurement = metrics;
      document.addEventListener("click", event => {
        if ((event.target as HTMLElement).textContent === flow) metrics.click = performance.now();
      }, { capture: true });
      const observer = new MutationObserver(() => {
        if (!metrics.click) return;
        const pending = document.querySelector('[aria-busy="true"]');
        const saved = document.querySelector(".toast");
        if ((pending || saved) && metrics.feedbackMs === null) {
          metrics.feedbackMs = performance.now() - metrics.click;
          requestAnimationFrame(() => { metrics.frameMs = performance.now() - metrics.click; });
        }
        if (saved && metrics.savedMs === null) metrics.savedMs = performance.now() - metrics.click;
      });
      observer.observe(document.body, { subtree: true, attributes: true, childList: true });
    }, flow);
    await page.getByRole("button", { name: flow, exact: true }).click();
    await expect(page.locator(".toast")).toBeVisible();
    // Include the pre-existing 100ms inbox signal coalescing window.
    await page.waitForTimeout(200);
    const result = await page.evaluate(initial => ({ ...(window as any).feedbackMeasurement,
      deliveredDocuments: (window as any).feedbackFixture.delivered - initial.documents,
      newSubscriptions: (window as any).feedbackFixture.subscriptions.length - initial.subscriptions,
    }), initial);
    const report = { flow, profile: testInfo.project.name, ...result, extraRequests: requests.slice(beforeRequests), transport: "mocked, 600ms write; delivered documents exclude server-side/billed reads" };
    await testInfo.attach("measurement", { body: JSON.stringify(report, null, 2), contentType: "application/json" });
    await mkdir("artifacts", { recursive: true });
    await writeFile(`artifacts/feedback-${process.env.FAROL_MEASURE_BASELINE ? "before" : "after"}-${testInfo.project.name}-${["Mudar status", "Salvar item", "Confirmar alteração", "Rejeitar"].indexOf(flow)}.json`, JSON.stringify(report, null, 2));
    expect(result.savedMs).toBeGreaterThanOrEqual(600);
  });
}
