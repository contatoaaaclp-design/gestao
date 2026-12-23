import { EmailQueue } from "../worker/email-queue";
import { type Env } from "../worker/db";
import { marineBoards, departmentAccounts } from "../shared/marine";
import { type Member } from "../shared/model";
import { type EmailEvent } from "../worker/email";
export const member: Member = { id: "sport", name: "Esportes", email: departmentAccounts[1].email, department: "Esportes", teamIds: ["dir-esportes"], role: "member", active: true, capacity: 40 };
export const board = marineBoards("2026-12-22T12:00:00Z").find(b => b.department === "Esportes")!;
export const event = (id: string): EmailEvent => ({ id, category: "proposal", createdAt: new Date().toISOString(), board, target: member.email, itemId: id, name: `Item ${id}` });
export function fixture() {
  const records = new Map<string, any>();
  let alarmAt: number | null = null;
  const storage = {
    get: async (k: string) => structuredClone(records.get(k)),
    put: async (k: string | object, value?: unknown) => { if (typeof k === "string") records.set(k, structuredClone(value)); else for (const [key,v] of Object.entries(k)) records.set(key, structuredClone(v)); },
    delete: async (keys: string | string[]) => { for (const k of Array.isArray(keys) ? keys : [keys]) records.delete(k); },
    list: async ({prefix}: {prefix:string}) => new Map([...records].filter(([k]) => k.startsWith(prefix)).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,structuredClone(v)])),
    setAlarm: async (time: number) => { alarmAt = time; }, deleteAlarm: async () => { alarmAt = null; },
  };
  const state = { storage, blockConcurrencyWhile: async (fn: () => Promise<any>) => fn() } as unknown as DurableObjectState;
  const env = { RESEND_API_KEY: "mock-only", EMAIL_FROM: "Farol <farol@example.test>", EMAIL_REPLY_TO: "mesa@example.test", APP_ORIGIN: "https://farol.example.test", EMAIL_QUEUE: {} } as Env;
  let queue = new EmailQueue(state, env);
  const call = async (path:string, body:unknown) => queue.fetch(new Request(`https://queue${path}`, {method:"POST",body:JSON.stringify(body)}));
  return { records, env, call, alarm: () => queue.alarm(), alarmAt: () => alarmAt, restart: () => { queue = new EmailQueue(state,env); }, register: () => call("/observe",{members:[{member,version:"2026-12-22T12:00:00Z"}]}) };
}
