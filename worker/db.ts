import { emailCall } from "./email";
import { overviewWrites, type SummaryWrite } from "./connector-overview";
import { importPKCS8, SignJWT } from "jose";
import { databaseQuotaMessage } from "../shared/errors";
export interface Env {
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_REPLY_TO?: string;
  EMAIL_QUEUE?: DurableObjectNamespace;
  ASSETS: Pick<Fetcher, "fetch">;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL: string;
  FIREBASE_PRIVATE_KEY: string;
  APP_ORIGIN: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GITHUB_WEBHOOK_SECRET?: string;
  INTEGRATION_KEY?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  RELEASE_COMMIT?: string;
  RELEASE_DATE?: string;
}
type Field = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  mapValue?: { fields: Record<string, Field> };
  arrayValue?: { values?: Field[] };
};
function encode(v: unknown): Field {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number")
    return Number.isInteger(v)
      ? { integerValue: String(v) }
      : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: fields(v as Record<string, unknown>) } };
}
function decode(v: Field): unknown {
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return v.doubleValue;
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.arrayValue) return (v.arrayValue.values ?? []).map(decode);
  if (v.mapValue) return object(v.mapValue.fields ?? {});
  return null;
}
const fields = (v: Record<string, unknown>): Record<string, Field> =>
  Object.fromEntries(
    Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => [k, encode(x)]),
  );
const object = (v: Record<string, Field>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]));
let cache: { email: string; token: string; expires: number } | undefined;
export async function adminToken(env: Env) {
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY)
    throw new HttpError(
      503,
      "Configure as credenciais de serviço Firebase no backend.",
    );
  if (cache?.email === env.FIREBASE_CLIENT_EMAIL && cache.expires > Date.now())
    return cache.token;
  const key = await importPKCS8(
    env.FIREBASE_PRIVATE_KEY.replaceAll("\\n", "\n"),
    "RS256",
  );
  const jwt = await new SignJWT({
    scope: "https://www.googleapis.com/auth/datastore",
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(env.FIREBASE_CLIENT_EMAIL)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("55m")
    .sign(key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const data = (await res.json()) as { access_token?: string };
  if (!res.ok || !data.access_token)
    throw new HttpError(503, "Falha na autenticação do serviço Firebase.");
  cache = {
    email: env.FIREBASE_CLIENT_EMAIL,
    token: data.access_token,
    expires: Date.now() + 3000000,
  };
  return data.access_token;
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export class DB {
  // Counts REST calls, not billed documents. Used to bound background batches.
  requestCount = 0;
  constructor(public env: Env) {}
  get base() {
    return `https://firestore.googleapis.com/v1/projects/${this.env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  }
  name(path: string) {
    return `projects/${this.env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`;
  }
  async request(path: string, init: RequestInit = {}) {
    this.requestCount++;
    const res = await fetch(this.base + path, {
      ...init,
      headers: {
        Authorization: `Bearer ${await adminToken(this.env)}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    if (res.status === 404 && (!init.method || init.method === "GET"))
      return null;
    const data = (await res.json()) as any;
    if (res.status === 429 || data?.error?.status === "RESOURCE_EXHAUSTED")
      throw new HttpError(503, databaseQuotaMessage);
    const conflict =
      res.status === 409 ||
      res.status === 412 ||
      (path.endsWith(":commit") &&
        ["FAILED_PRECONDITION", "ABORTED", "ALREADY_EXISTS"].includes(
          data?.error?.status,
        ));
    if (!res.ok)
      throw new HttpError(
        conflict ? 409 : 503,
        conflict
          ? "Os dados mudaram. Atualize e tente novamente."
          : "O banco não conseguiu concluir a operação.",
      );
    return data;
  }
  async get<T = Record<string, unknown>>(path: string): Promise<T | null> {
    const d = await this.request("/" + path);
    const value = d ? (object(d.fields ?? {}) as T) : null;
    if (value && /^members\/[^/]+$/.test(path) && this.env.EMAIL_QUEUE) {
      try { await emailCall(this.env, "/observe", {members:[{member:value,version:d.updateTime}]}); }
      catch { console.error("email_member_mirror_retry"); }
    }
    return value;
  }
  async getMany<T>(paths: string[]): Promise<Map<string,T>> {
    if(paths.length>200)throw new HttpError(400,"Use até 200 documentos por lote.");
    const rows=await this.request(":batchGet",{method:"POST",body:JSON.stringify({documents:paths.map(path=>this.name(path))})});
    const result=new Map<string,T>();
    for(const row of rows??[])if(row.found)result.set(row.found.name.slice(this.name("").length),object(row.found.fields??{}) as T);
    return result;
  }
  async list<T = Record<string, unknown>>(path: string, n = 200): Promise<T[]> {
    const d = await this.request("/" + path + `?pageSize=${n}`);
    const rows = (d?.documents ?? []).map((x: any) => object(x.fields ?? {}));
    if (path === "members" && this.env.EMAIL_QUEUE) {
      try { await emailCall(this.env, "/observe", {members:(d.documents ?? []).map((x:any)=>({member:object(x.fields ?? {}),version:x.updateTime}))}); }
      catch { console.error("email_member_mirror_retry"); }
    }
    return rows;
  }
  async page<T = Record<string, unknown>>(
    path: string,
    n = 20,
    pageToken = "",
  ): Promise<{ items: T[]; nextPageToken: string }> {
    const d = await this.request(
      "/" +
        path +
        `?pageSize=${n}` +
        (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""),
    );
    return {
      items: (d?.documents ?? []).map((x: any) => object(x.fields ?? {}) as T),
      nextPageToken: d?.nextPageToken ?? "",
    };
  }
  async versionedPage<T>(path: string, n = 100, pageToken = ""): Promise<{ items: { data: T; updateTime: string }[]; nextPageToken: string }> {
    const d = await this.request("/" + path + `?pageSize=${n}` + (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""));
    return { items: (d?.documents ?? []).map((doc: any) => ({ data: object(doc.fields ?? {}) as T, updateTime: String(doc.updateTime) })), nextPageToken: String(d?.nextPageToken ?? "") };
  }
  async set(path: string, value: object) {
    await this.writeCommit([{ path, data: value }]);
  }
  // Server-only integration metadata; preserve concurrently refreshed credentials.
  async patch(path: string, value: Record<string, unknown>, updateTime?: string) {
    const mask = Object.keys(value).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
    const condition = updateTime ? `currentDocument.updateTime=${encodeURIComponent(updateTime)}` : "currentDocument.exists=true";
    await this.request(`/${path}?${mask}&${condition}`, { method: "PATCH", body: JSON.stringify({ fields: fields(value) }) });
  }
  async removeWithAudit(path: string, auditPath: string, audit: object, updateTime?: string) {
    await this.writeCommit([
      { path, remove: true, updateTime },
      { path: auditPath, data: audit, create: true },
    ]);
  }
  async remove(path: string) {
    await this.writeCommit([{ path, remove: true }]);
  }
  async versionedMany<T>(paths: string[]): Promise<Map<string, {data: T; updateTime: string}>> {
    const result = new Map<string, {data: T; updateTime: string}>();
    const unique = [...new Set(paths)];
    for (let offset = 0; offset < unique.length; offset += 200) {
      const rows = await this.request(":batchGet", { method: "POST", body: JSON.stringify({ documents: unique.slice(offset, offset + 200).map(path => this.name(path)) }) });
      for (const row of rows ?? []) if (row.found) result.set(row.found.name.slice(this.name("").length), { data: object(row.found.fields ?? {}) as T, updateTime: String(row.found.updateTime) });
    }
    return result;
  }
  private async writeCommit(input: SummaryWrite[]) {
    const writes = input.map(w => ({...w}));
    const extra = await overviewWrites(this, writes);
    const all = [...writes, ...extra];
    if (all.length > 500) throw new HttpError(422, "Operação excede 500 gravações; nenhuma alteração aplicada.");
    const sensitive = all.filter(w => /^(members|boards|proposals)\/[^/]+$/.test(w.path));
    const token = crypto.randomUUID();
    if (sensitive.length && this.env.EMAIL_QUEUE) await emailCall(this.env, "/lock", {paths:sensitive.map(w=>w.path),token});
    let committed: any;
    try { committed = await this.request(":commit", { method: "POST", body: JSON.stringify({ writes: all.map(w => ({
      ...(w.remove ? { delete: this.name(w.path) } : { update: { name: this.name(w.path), fields: fields(w.data) } }),
      ...(w.create ? { currentDocument: { exists: false } } : w.updateTime ? { currentDocument: { updateTime: w.updateTime } } : {}),
    })) }) }); } catch (error) {
      // A CAS conflict is a definite rejection. Transport errors keep the hold.
      if (error instanceof HttpError && error.status === 409 && sensitive.length && this.env.EMAIL_QUEUE)
        await emailCall(this.env, "/release", {paths:sensitive.map(w=>w.path),token});
      throw error;
    }
    if (sensitive.length && this.env.EMAIL_QUEUE) await emailCall(this.env, "/observe", {writes:sensitive.map(w=>({...w,version:committed.commitTime})),token});
  }
  async query<T = Record<string, unknown>>(
    collection: string,
    filters: { field: string; op?: string; value: unknown }[] = [],
    n = 100,
  ): Promise<T[]> {
    const fieldFilters = filters.map((f) => ({
      fieldFilter: {
        field: { fieldPath: f.field },
        op: f.op ?? "EQUAL",
        value: encode(f.value),
      },
    }));
    const segments = collection.split("/");
    const collectionId = segments.pop()!;
    const parent = segments.length ? "/" + segments.join("/") : "";
    const result = await this.request(parent + ":runQuery", {
      method: "POST",
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          ...(filters.length
            ? {
                where:
                  filters.length === 1
                    ? fieldFilters[0]
                    : { compositeFilter: { op: "AND", filters: fieldFilters } },
              }
            : {}),
          limit: n,
        },
      }),
    });
    return (result ?? [])
      .filter((x: any) => x.document)
      .map((x: any) => object(x.document.fields ?? {}));
  }
  async queryVersions<T = Record<string, unknown>>(
    collection: string,
    filters: { field: string; op?: string; value: unknown }[] = [],
    n = 100,
  ): Promise<{data: T; updateTime: string}[]> {
    const fieldFilters = filters.map((f) => ({
      fieldFilter: {
        field: { fieldPath: f.field },
        op: f.op ?? "EQUAL",
        value: encode(f.value),
      },
    }));
    const segments = collection.split("/");
    const collectionId = segments.pop()!;
    const parent = segments.length ? "/" + segments.join("/") : "";
    const result = await this.request(parent + ":runQuery", {
      method: "POST",
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          ...(filters.length
            ? {
                where:
                  filters.length === 1
                    ? fieldFilters[0]
                    : { compositeFilter: { op: "AND", filters: fieldFilters } },
              }
            : {}),
          limit: n,
        },
      }),
    });
    return (result ?? [])
      .filter((x: any) => x.document)
      .map((x: any) => ({data: object(x.document.fields ?? {}) as T, updateTime: String(x.document.updateTime)}));
  }
  async queryPage<T>(
    path: string,
    filters: { field: string; value: unknown; op?: string }[],
    n = 30,
    cursor = "",
  ): Promise<{ items: T[]; next: string }> {
    let after: { date: string; id: string } | undefined;
    if (cursor) {
      try {
        after = JSON.parse(atob(cursor));
        if (!after || typeof after.date !== "string" || !Number.isFinite(Date.parse(after.date)) ||
          typeof after.id !== "string" || !/^[\w-]{1,180}$/.test(after.id)) throw Error();
      } catch { throw new HttpError(400, "Cursor inválido."); }
    }
    const segments = path.split("/"), collectionId = segments.pop()!;
    const fieldFilters = filters.map(f => ({ fieldFilter: {
      field: { fieldPath: f.field }, op: f.op ?? "EQUAL", value: encode(f.value),
    } }));
    const data = await this.request("/" + segments.join("/") + ":runQuery", {
      method: "POST",
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId }],
        where: fieldFilters.length === 1 ? fieldFilters[0] : { compositeFilter: { op: "AND", filters: fieldFilters } },
        orderBy: [
          { field: { fieldPath: "createdAt" }, direction: "DESCENDING" },
          { field: { fieldPath: "__name__" }, direction: "DESCENDING" },
        ],
        ...(after ? { startAt: { before: false, values: [
          { stringValue: after.date }, { referenceValue: this.name(path + "/" + after.id) },
        ] } } : {}),
        limit: n + 1,
      } }),
    });
    const rows = (data ?? []).filter((x: any) => x.document).map((x: any) => ({
      ...object(x.document.fields ?? {}), id: x.document.name.split("/").pop(),
    }));
    const items = rows.slice(0, n), last = items.at(-1);
    return { items: items as T[], next: rows.length > n && last
      ? btoa(JSON.stringify({ date: last.createdAt, id: last.id })) : "" };
  }
  // Stable document-name cursor survives inserts/deletes between scheduler runs.
  async scan<T>(path: string, n: number, after = "", filters: {field: string; value: unknown}[] = []): Promise<T[]> {
    const segments = path.split("/"), collectionId = segments.pop()!;
    const parent = segments.length ? "/" + segments.join("/") : "";
    const data = await this.request(parent + ":runQuery", {
      method: "POST",
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId }],
        ...(filters.length ? { where: { compositeFilter: { op: "AND", filters: filters.map(f => ({fieldFilter:{field:{fieldPath:f.field},op:"EQUAL",value:encode(f.value)}})) } } } : {}),
        orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        ...(after ? { startAt: {
          values: [{ referenceValue: this.name(path + "/" + after) }],
          before: false,
        } } : {}),
        limit: n,
      } }),
    });
    return (data ?? []).filter((x: any) => x.document).map((x: any) => ({
      ...object(x.document.fields ?? {}), id: x.document.name.split("/").pop(),
    }));
  }
  async aggregate(
    path: string,
    filters: { field: string; op?: string; value: unknown }[],
    sums: string[] = [],
  ): Promise<Record<string, number>> {
    const segments = path.split("/"),
      collectionId = segments.pop()!,
      parent = segments.length ? "/" + segments.join("/") : "";
    const filterValues = filters.map((f) => ({
      fieldFilter: {
        field: { fieldPath: f.field },
        op: f.op ?? "EQUAL",
        value: encode(f.value),
      },
    }));
    const data = await this.request(parent + ":runAggregationQuery", {
      method: "POST",
      body: JSON.stringify({
        structuredAggregationQuery: {
          structuredQuery: {
            from: [{ collectionId }],
            where: { compositeFilter: { op: "AND", filters: filterValues } },
          },
          aggregations: [
            { alias: "count", count: {} },
            ...sums.map((field, n) => ({
              alias: "sum" + n,
              sum: { field: { fieldPath: field } },
            })),
          ],
        },
      }),
    });
    const result = object(data?.[0]?.result?.aggregateFields ?? {});
    return {
      count: Number(result.count ?? 0),
      ...Object.fromEntries(
        sums.map((field, n) => [field, Number(result["sum" + n] ?? 0)]),
      ),
    };
  }
  async commit(
    writes: {
      path: string;
      data: object;
      create?: boolean;
      updateTime?: string;
    }[],
  ) {
    await this.writeCommit(writes);
  }

  async versioned<T>(
    path: string,
  ): Promise<{ data: T; updateTime: string } | null> {
    const d = await this.request("/" + path);
    return d
      ? { data: object(d.fields ?? {}) as T, updateTime: d.updateTime }
      : null;
  }
}
export const now = () => new Date().toISOString();
export const id = (): string => crypto.randomUUID();
export async function digest(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
