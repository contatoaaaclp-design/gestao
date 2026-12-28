import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createECDH, randomBytes } from "node:crypto";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

let runtime: Miniflare;
let status = 201;
const destinations: string[] = [];
function keys() {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  return { publicKey: pair.getPublicKey().toString("base64url"), privateKey: pair.getPrivateKey().toString("base64url") };
}
beforeAll(async () => {
  const vapid = keys(), client = keys();
  const compiled = await build({
    stdin: { resolveDir: process.cwd(), contents: `
      import { flushPush } from './worker/push';
      export default {async fetch(request,env){
        let saved;
        const record={id:'runtime-notice',userId:'mesa',boardId:'atas',proposalId:'proposal',proposalEvent:'pending',createdAt:new Date().toISOString()};
        const db={env,query:async()=>[record],get:async path=>
          path.startsWith('members/')?{id:'mesa',active:true,role:'admin',teamIds:[]}:
          path.startsWith('boards/')?{id:'atas',accessPolicy:'mesa'}:
          path.startsWith('proposals/')?{state:'pending'}:JSON.parse(env.SUBSCRIPTION),
          set:async(path,data)=>{saved=data},remove:async()=>{}
        };
        await flushPush(db);
        return Response.json(saved);
      }};
    ` }, bundle: true, write: false, platform: "browser", format: "esm", target: "es2022", external: ["cloudflare:workers"], logLevel: "silent",
  });
  runtime = new Miniflare(convertV4MiniflareOptions({ workers: [{
    name: "push-runtime-regression", modules: true, script: compiled.outputFiles[0].text,
    // Match the deployed runtime without enabling fetch_redirect_error.
    compatibilityDate: "2026-12-19",
    bindings: {
      VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: "mailto:push@example.test",
      SUBSCRIPTION: JSON.stringify({ endpoint: "https://fcm.googleapis.com/runtime-test", expirationTime: null, keys: { p256dh: client.publicKey, auth: randomBytes(16).toString("base64url") } }),
    },
    outboundService: async request => {
      destinations.push(new URL(request.url).hostname);
      if (new URL(request.url).hostname !== "fcm.googleapis.com") return new Response("unexpected redirect", { status: 201 });
      return status === 302 ? new Response(null, { status: 302, headers: { location: "https://untrusted.example/redirect" } }) : new Response("accepted", { status: 201 });
    },
  }] }));
});
beforeEach(() => { destinations.length = 0; status = 201; });
afterAll(async () => { await runtime?.dispose(); });
it("envia a proposta da mesa no workerd real e registra aceite, sem TypeError de redirect", async () => {
  const saved = await (await runtime.dispatchFetch("http://localhost/test-push")).json();
  expect(saved).toMatchObject({ pushState: "done", pushAttempts: 1, pushLastResult: "accepted", pushLastHttpStatus: 201, pushLastFailureStage: null });
  expect(destinations).toEqual(["fcm.googleapis.com"]);
});
it("não segue redirecionamento do provedor nem envia autorização a outro host", async () => {
  status = 302;
  const saved = await (await runtime.dispatchFetch("http://localhost/test-redirect")).json();
  expect(saved).toMatchObject({ pushState: "pending", pushLastHttpStatus: 302, pushLastFailureStage: "provider" });
  expect(destinations).toEqual(["fcm.googleapis.com"]);
});
