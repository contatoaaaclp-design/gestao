import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { generateKeyPair, exportPKCS8 } from "jose";
import { DB, type Env } from "../worker/db";
import { saveItem } from "../worker/operations";
import { restoreBackup } from "../scripts/restore";
import { subscribePages } from "../src/paged-subscription";
import { type Board, type Member } from "../shared/model";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  or,
  orderBy,
  getDocs,
  documentId,
  limit,
  startAfter,
  onSnapshot,
} from "firebase/firestore";
let env: RulesTestEnvironment;
const emulatorPort = Number(process.env.FIRESTORE_EMULATOR_HOST?.split(":").at(-1) ?? 8080);
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-gestao",
    firestore: {
      rules: await readFile("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: emulatorPort,
    },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const records: Record<string, unknown> = {
      "members/admin": {
        id: "admin",
        active: true,
        role: "admin",
        teamIds: [],
      },
      "members/ana": {
        id: "ana",
        active: true,
        role: "member",
        teamIds: ["design"],
      },
      "members/bruno": {
        id: "bruno",
        active: true,
        role: "member",
        teamIds: [],
      },
      "members/suspended": {
        id: "suspended",
        active: false,
        role: "member",
        teamIds: [],
      },
      "boards/company": {
        id: "company",
        name: "Empresa",
        visibility: "team",
        memberIds: [],
        teamIds: [],
      },
      "boards/private": {
        id: "private",
        name: "Privado",
        visibility: "private",
        memberIds: ["ana"],
        teamIds: [],
      },
      "boards/design": {
        id: "design",
        name: "Design",
        visibility: "private",
        memberIds: [],
        teamIds: ["design"],
      },
      "boards/finance": { id:"finance",name:"Financeiro",accessPolicy:"mesa",visibility:"private",memberIds:["ana"],teamIds:["design"] },
      "boards/finance/items/saldo": { id:"saldo",value:50 },
      "boards/finance/finance/entry": { id:"entry",amountCents:5000 },
      "migrationSources/original": { budget:50 },
      "boards/private/items/task": {
        id: "task",
        boardId: "private",
        name: "Tarefa reservada",
      },
      "boards/private/attachments/file": {
        id: "file",
        boardId: "private",
        name: "Arquivo reservado",
      },
      "integrations/ana-google": { encrypted: "placeholder" },
      "connectorTokens/hash": { userId: "ana", revoked: false },
      "invitations/hash": { email: "pessoa@example.test" },
      "notifications/ana": { userId: "ana", text: "Notificação" },
      "inboxSignals/ana": { revision: "test-revision" },
      "proposals/ana": { userId: "ana", boardId:"private",state: "pending" },
    };
    for (const [path, data] of Object.entries(records))
      await setDoc(doc(db, path), data);
  });
}, 30000);
afterAll(async () => {
  await env?.cleanup();
});
it("permite só o sinal pessoal, sem listar sinais ou gravar pelo cliente", async () => {
  const ana = env.authenticatedContext("ana").firestore();
  const admin = env.authenticatedContext("admin").firestore();
  const suspended = env.authenticatedContext("suspended").firestore();
  await assertSucceeds(getDoc(doc(ana, "inboxSignals/ana")));
  await assertFails(getDoc(doc(admin, "inboxSignals/ana")));
  await assertFails(getDoc(doc(suspended, "inboxSignals/suspended")));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "inboxSignals/ana")));
  await assertFails(getDocs(collection(ana, "inboxSignals")));
  await assertFails(setDoc(doc(ana, "inboxSignals/ana"), { revision: "forged" }));
});
it("OAuth e IDs de operações Google ficam inacessíveis mesmo à mesa pelo SDK", async () => {
  for (const uid of ["admin", "ana"]) {
    const db = env.authenticatedContext(uid).firestore();
    for (const path of ["integrations/ana-google", "oauthStates/state", "googleOperations/reservation"]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), { encrypted: "forged" }));
    }
    await assertFails(getDocs(collection(db, "integrations")));
  }
});
it("protege respostas, anexos e categorias em todas as camadas de leitura direta", async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "boards/design/items/form-response"), { id: "form-response", boardId: "design", values: { sport: "Natação", tags: '["Pago"]', amount: 30 }, formResponse: { answers: { email: "ana@example.test" } } });
    await setDoc(doc(db, "boards/design/attachments/form-file"), { id: "form-file", boardId: "design", itemId: "form-response", path: "design/private-proof" });
    await setDoc(doc(db, "forms/private-link"), { boardId: "design", enabled: true });
    await setDoc(doc(db, "formStats/design"), { count: 1 });
  });
  const ana = env.authenticatedContext("ana").firestore();
  const bruno = env.authenticatedContext("bruno").firestore();
  const anonymous = env.unauthenticatedContext().firestore();
  for (const path of ["boards/design/items/form-response", "boards/design/attachments/form-file"]) {
    await assertSucceeds(getDoc(doc(ana, path)));
    await assertFails(getDoc(doc(bruno, path)));
    await assertFails(getDoc(doc(anonymous, path)));
    await assertFails(setDoc(doc(ana, path), { values: { amount: 999 } }));
  }
  for (const path of ["forms/private-link", "formStats/design"])
    for (const db of [ana, bruno, anonymous]) await assertFails(getDoc(doc(db, path)));
});
it("executa gravação, precondições e agregação usando o transporte REST real", async () => {
  const originalFetch = globalThis.fetch;
  const keys = await generateKeyPair("RS256", { extractable: true });
  const env = {
    FIREBASE_PROJECT_ID: "demo-gestao",
    FIREBASE_CLIENT_EMAIL: "test@demo-gestao.iam.gserviceaccount.com",
    FIREBASE_PRIVATE_KEY: await exportPKCS8(keys.privateKey),
  } as Env;
  globalThis.fetch = (async (input: any, init: any) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (url === "https://oauth2.googleapis.com/token")
      return Response.json({ access_token: "owner" });
    if (url.startsWith("https://firestore.googleapis.com/"))
    {
      const response = await originalFetch(
        url.replace(
          "https://firestore.googleapis.com",
          `http://127.0.0.1:${emulatorPort}`,
        ),
        {
          ...init,
          headers: { ...init?.headers, Authorization: "Bearer owner" },
        },
      );
      if (!response.ok && ![404, 409, 412].includes(response.status)) {
        const failure = await response.clone().json() as any;
        if (!["FAILED_PRECONDITION", "ABORTED", "ALREADY_EXISTS"].includes(failure.error?.status))
          console.error("emulator_rest_failed", failure.error?.status, failure.error?.message);
      }
      return response;
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  try {
    const db = new DB(env);
    const member: Member = {
      id: "wire-user",
      name: "Pessoa de teste",
      email: "teste@example.test",
      active: true,
      role: "member",
      capacity: 40,
    };
    const board: Board = {
      id: "wire",
      name: "Teste REST",
      description: "",
      workspace: "Teste",
      module: "work",
      color: "#7464ed",
      groups: ["Novos"],
      columns: [],
      visibility: "team",
      memberIds: [],
      createdAt: "2026-12-20",
      updatedAt: "2026-12-20",
    };
    await db.set("members/wire-user", member);
    await db.set("boards/wire", board);
    const actor = {
      uid: member.id,
      member,
      connector: false,
      scopes: [],
      boardIds: [],
    };
    const item = await saveItem(db, actor, board, "rest-item", {
      name: "Registro persistido",
      owner: member.id,
      estimate: 4,
      values: { numero: 2.5, booleano: true, texto: "Ação da equipe" },
    });
    expect((await db.get<any>("boards/wire/items/rest-item"))?.values).toEqual({
      numero: 2.5,
      booleano: true,
      texto: "Ação da equipe",
    });
    const version = await db.versioned<any>("boards/wire/items/rest-item");
    await saveItem(db, actor, board, "rest-item", {
      name: "Atualizado",
      owner: member.id,
      status: "Feito",
    });
    expect(await db.get("connectorOverviews/wire")).toMatchObject({ready:true,total:1,statuses:{Feito:1},withoutDue:1,updated:{},byDepartment:{"v:":{total:1}},byOwner:{"v:wire-user":{total:1}}});
    const proposal = {id:"wire-proposal",boardId:"wire",state:"pending",createdAt:new Date().toISOString()};
    await db.set("proposals/wire-proposal",proposal);
    expect(Object.values((await db.get<any>("connectorOverviews/wire"))!.pending)).toEqual([1]);
    await db.set("proposals/wire-proposal",{...proposal,state:"approved"});
    expect((await db.get<any>("connectorOverviews/wire"))!.pending).toEqual({});
    expect(await db.scan("proposals",50,"",[{field:"boardId",value:"wire"}])).toHaveLength(1);
    await expect(
      db.commit([
        {
          path: "boards/wire/items/rest-item",
          data: item,
          updateTime: version!.updateTime,
        },
      ]),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      await db.query("boards/wire/items", [
        { field: "owner", value: member.id },
      ]),
    ).toHaveLength(1);
    const summary = await db.aggregate(
      "boards/wire/items",
      [
        { field: "archived", value: false },
        { field: "deleted", value: false },
      ],
      ["estimate", "minutes"],
    );
    expect(summary.count).toBe(1);
    expect(summary.estimate).toBe(4);
    const date = "2026-12-22T12:00:00.000Z";
    await db.commit(Array.from({ length: 45 }, (_, n) => ({
      path: `boards/wire/comments/c-${String(n).padStart(3, "0")}`,
      data: { itemId: "rest-item", text: `Comentário ${n}`, createdAt: date },
    })));
    await db.set("boards/wire/comments/unrelated", { itemId: "other-item", text: "Outra tarefa", createdAt: date });
    const first = await db.queryPage<{ id: string }>("boards/wire/comments", [{ field: "itemId", value: "rest-item" }]);
    const second = await db.queryPage<{ id: string }>("boards/wire/comments", [{ field: "itemId", value: "rest-item" }], 30, first.next);
    expect(first.items).toHaveLength(30);
    expect(second.items).toHaveLength(15);
    expect(second.next).toBe("");
    expect(new Set([...first.items, ...second.items].map(row => row.id)).size).toBe(45);
    expect(second.items.at(-1)?.id).toBe("c-000");
    const periodFilters=[{field:"createdAt",op:"GREATER_THAN",value:"2026-12-21T00:00:00.000Z"},{field:"createdAt",op:"LESS_THAN_OR_EQUAL",value:date}];
    const periodFirst=await db.queryPage<{id:string}>("boards/wire/comments",periodFilters,30);
    const periodSecond=await db.queryPage<{id:string}>("boards/wire/comments",periodFilters,30,periodFirst.next);
    expect(periodFirst.items).toHaveLength(30);
    expect(periodSecond.items).toHaveLength(16);
    expect(new Set([...periodFirst.items,...periodSecond.items].map(row=>row.id)).size).toBe(46);
    const fetched=await db.getMany<{text:string}>(["boards/wire/comments/c-000","boards/wire/comments/c-001","boards/wire/comments/missing"]);
    expect(fetched.size).toBe(2);expect(fetched.get("boards/wire/comments/c-000")?.text).toBe("Comentário 0");
    await db.removeWithAudit("boards/wire/comments/unrelated", "boards/wire/activities/api-delete", { id: "api-delete", itemId: "other-item", text: "Comentário excluído pela API", author: member.name });
    expect(await db.get("boards/wire/comments/unrelated")).toBeNull();
    expect((await db.get<any>("boards/wire/activities/api-delete"))?.author).toBe(member.name);
    await saveItem(db, actor, board, "unassigned-item", { name: "Diretoria e pessoa a definir" });
    expect(await db.get("connectorOverviews/wire")).toMatchObject({ total: 2, withoutOwner: 1,
      byDepartment: { "v:": { total: 2 } }, byOwner: { "v:": { total: 1 }, "v:wire-user": { total: 1 } } });
    await db.remove("boards/wire");
    // A new, isolated target collection is empty before restoration.
    const prefix=`restoreTests/${crypto.randomUUID()}/`;
    const target={list:(p:string,n:number)=>db.list(prefix+p,n),set:(p:string,v:object)=>db.set(prefix+p,v)} as DB;
    const backup={version:1,boards:[board],members:[member],teams:[],collections:{wire:{items:[item],comments:[{id:"c",itemId:item.id,text:"Texto preservado"}],templates:[{id:"t",name:"Modelo"}]}}};
    expect(await target.list("boards",1)).toHaveLength(0);
    await restoreBackup(target,backup);
    expect((await db.get<any>(prefix+"boards/wire/items/rest-item"))?.values).toEqual(item.values);
    expect((await db.get<any>(prefix+"boards/wire/comments/c"))?.text).toBe("Texto preservado");
    expect((await db.get<any>(prefix+"boards/wire/templates/t"))?.name).toBe("Modelo");
    await expect(restoreBackup(target,backup)).rejects.toThrow("contém quadros");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
describe("isolamento de dados Firestore", () => {
  it("pagina mais de 100 itens com cursor por ID e mantém o isolamento", async () => {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await Promise.all(Array.from({ length: 105 }, (_, n) => setDoc(
        doc(db, "boards/private/items/" + `page-${String(n).padStart(3, "0")}`),
        { name: `Tarefa ${n}` },
      )));
    });
    const db = env.authenticatedContext("ana").firestore();
    const items = collection(db, "boards/private/items");
    const first = await getDocs(query(items, orderBy(documentId()), limit(100)));
    const second = await getDocs(query(items, orderBy(documentId()), startAfter(first.docs.at(-1)!.id), limit(100)));
    expect(first.size).toBe(100);
    expect(second.docs.some(d => d.id === "page-104")).toBe(true);
    expect(new Set([...first.docs, ...second.docs].map(d => d.id)).size).toBe(first.size + second.size);
    const live = await new Promise<{ id: string }[]>((resolve, reject) => {
      const stop = subscribePages<{ id: string }>((after, next, fail) => onSnapshot(
        query(items, orderBy(documentId()), ...(after ? [startAfter(after)] : []), limit(100)),
        { includeMetadataChanges: true }, snapshot => {
          if (!snapshot.metadata.fromCache) next(snapshot.docs.map(d => ({ id: d.id })));
        }, fail,
      ), (rows, complete) => { if (complete) { stop(); resolve(rows); } }, reject);
    });
    expect(live).toHaveLength(first.size + second.size);
    expect(live.some(row => row.id === "page-104")).toBe(true);
    await assertFails(getDocs(query(collection(env.authenticatedContext("bruno").firestore(), "boards/private/items"), orderBy(documentId()), limit(100))));
  });
  it("nega usuário sem convite e conta suspensa", async () => {
    for (const uid of ["unknown", "suspended"])
      await assertFails(
        getDoc(
          doc(env.authenticatedContext(uid).firestore(), "boards/company"),
        ),
      );
  });
  it("permite administrador e membro explícito, mas bloqueia outro membro", async () => {
    await assertSucceeds(
      getDoc(
        doc(
          env.authenticatedContext("admin").firestore(),
          "boards/private/items/task",
        ),
      ),
    );
    await assertSucceeds(
      getDoc(
        doc(
          env.authenticatedContext("ana").firestore(),
          "boards/private/items/task",
        ),
      ),
    );
    await assertFails(
      getDoc(
        doc(
          env.authenticatedContext("bruno").firestore(),
          "boards/private/items/task",
        ),
      ),
    );
  });
  it("permite acesso por equipe", async () => {
    await assertSucceeds(
      getDoc(doc(env.authenticatedContext("ana").firestore(), "boards/design")),
    );
    await assertFails(
      getDoc(
        doc(env.authenticatedContext("bruno").firestore(), "boards/design"),
      ),
    );
  });
  it("recusa consulta ampla com financeiro; a navegação usa a API e leituras individuais", async () => {
    const db = env.authenticatedContext("ana").firestore();
    await assertFails(
      getDocs(
        query(
          collection(db, "boards"),
          or(
            where("visibility", "==", "team"),
            where("memberIds", "array-contains", "ana"),
            where("teamIds", "array-contains-any", ["design"]),
          ),
          orderBy("name"),
        ),
      ),
    );
    await assertSucceeds(getDoc(doc(db,"boards/company")));
  });
  it("financeiro nega diretoria mesmo listada no quadro; mesa lê e originais ficam no servidor",async()=>{
    await assertFails(getDoc(doc(env.authenticatedContext("ana").firestore(),"boards/finance/items/saldo")));
    await assertSucceeds(getDoc(doc(env.authenticatedContext("admin").firestore(),"boards/finance/items/saldo")));
    await assertFails(getDoc(doc(env.authenticatedContext("ana").firestore(),"boards/finance/finance/entry")));
    await assertSucceeds(getDoc(doc(env.authenticatedContext("admin").firestore(),"boards/finance/finance/entry")));
    await assertFails(getDoc(doc(env.authenticatedContext("ana").firestore(),"migrationSources/original")));
    await assertFails(getDoc(doc(env.authenticatedContext("admin").firestore(),"migrationSources/original")));
  });
  it("não permite listar todos os quadros como membro comum", async () => {
    await assertFails(
      getDocs(
        collection(env.authenticatedContext("bruno").firestore(), "boards"),
      ),
    );
  });
  it("mantém metadados de arquivo sob a mesma permissão do quadro", async () => {
    await assertFails(
      getDoc(
        doc(
          env.authenticatedContext("bruno").firestore(),
          "boards/private/attachments/file",
        ),
      ),
    );
  });
  it("nega escritas diretas mesmo para administradores", async () => {
    await assertFails(
      setDoc(
        doc(
          env.authenticatedContext("admin").firestore(),
          "boards/private/items/task",
        ),
        { name: "Sobrescrever" },
      ),
    );
  });
  it("ninguém lê credenciais, integrações ou convites pelo cliente", async () => {
    const db = env.authenticatedContext("admin").firestore();
    for (const path of [
      "connectorTokens/hash",
      "connectorOverviews/private",
      "integrations/ana-google",
      "invitations/hash",
      "dashboardPreferences/admin",
      "guestLinks/hash",
      "boards/private/guestViews/view",
      "boards/private/financeSnapshots/latest",
      "automationCatalogs/private",
      "boards/private/meetingReviews/review",
      "weeklyClosures/latest",
      "boards/private/eventRecords/participant",
      "boards/private/eventBadges/code",
      "boards/private/productOrders/order",
      "boards/private/productVariants/size",
      "boards/private/budgets/event",
      "boards/private/materials/item",
      "boards/private/offices/letter",
      "boards/private/retrospective/event",
      "officeCounters/2027",
      "batchOperations/receipt",
      "boards/private/savedViews/personal",
      "pushSubscriptions/admin",
    ])
      await assertFails(getDoc(doc(db, path)));
  });
  it("propostas e notificações só podem ser lidas pelo dono", async () => {
    const ana = env.authenticatedContext("ana").firestore(),
      bruno = env.authenticatedContext("bruno").firestore();
    await assertSucceeds(getDoc(doc(ana, "proposals/ana")));
    await assertFails(getDoc(doc(bruno, "proposals/ana")));
    await assertFails(getDoc(doc(bruno, "notifications/ana")));
  });
});
