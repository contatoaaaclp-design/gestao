import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { generateKeyPair, exportPKCS8 } from "jose";
import { DB, type Env } from "../worker/db";
import { saveItem } from "../worker/operations";
import { restoreBackup } from "../scripts/restore";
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
      "proposals/ana": { userId: "ana", boardId:"private",state: "pending" },
    };
    for (const [path, data] of Object.entries(records))
      await setDoc(doc(db, path), data);
  });
}, 30000);
afterAll(async () => {
  await env?.cleanup();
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
      return originalFetch(
        url.replace(
          "https://firestore.googleapis.com",
          `http://127.0.0.1:${emulatorPort}`,
        ),
        {
          ...init,
          headers: { ...init?.headers, Authorization: "Bearer owner" },
        },
      );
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
      "integrations/ana-google",
      "invitations/hash",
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
