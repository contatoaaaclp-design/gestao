import { credentialActive, credentialAllowsBoard, type ConnectorCredential } from "../shared/connector";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { DB, HttpError, digest, type Env } from "./db";
import { canAccess, canEditBoard, canEditItem, type Item, type Board, type Member } from "../shared/model";
const keys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);
export type Actor = {
  uid: string;
  member: Member;
  connector: boolean;
  scopes: string[];
  boardIds: string[];
  tokenId?: string;
  boardScope?: "selected" | "all";
  credential?: Pick<ConnectorCredential, "name" | "expiresAt" | "createdAt">;
};
export async function firebaseIdentity(request: Request, env: Env) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer /i, "");
  if (!token) throw new HttpError(401, "Autenticação necessária.");
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience: env.FIREBASE_PROJECT_ID,
      algorithms: ["RS256"],
    });
    if (!payload.sub || payload.email_verified !== true) throw Error();
    return {
      uid: payload.sub,
      email: String(payload.email ?? "").toLowerCase(),
      name: String(payload.name ?? payload.email ?? ""),
    };
  } catch {
    throw new HttpError(401, "Sessão inválida ou expirada.");
  }
}
export async function authenticate(
  request: Request,
  env: Env,
  db: DB,
): Promise<Actor> {
  const token = request.headers.get("Authorization")?.replace(/^Bearer /i, "");
  let uid = "",
    scopes: string[] = [],
    boardIds: string[] = [],
    tokenId: string | undefined;
  let boardScope: Actor["boardScope"] = "selected";
  let credential: Actor["credential"];
  const connector = !!token?.startsWith("gst_");
  if (connector) {
    tokenId = await digest(token!);
    const entry = await db.get<ConnectorCredential>(`connectorTokens/${tokenId}`);
    if (!credentialActive(entry)) throw new HttpError(401, "Conector expirado ou revogado.");
    if (!entry) throw new HttpError(401, "Credencial indisponível.");
    boardScope = entry.boardScope ?? "selected";
    credential = { name: entry.name, expiresAt: entry.expiresAt, createdAt: entry.createdAt };
    uid = entry.userId;
    scopes = entry.scopes;
    boardIds = entry.boardIds;
  } else {
    uid = (await firebaseIdentity(request, env)).uid;
  }
  const member = await db.get<Member>(`members/${uid}`);
  if (!member?.active) throw new HttpError(403, "Acesso não liberado.");
  return { uid, member, connector, scopes, boardIds, tokenId, boardScope, credential };
}
export async function boardAccess(db: DB, actor: Actor, boardId: string) {
  const board = await db.get<Board>(`boards/${boardId}`);
  if (
    !board ||
    !canAccess(board, actor.uid, actor.member.role, actor.member.teamIds) ||
    (actor.connector && !credentialAllowsBoard(actor, boardId))
  )
    throw new HttpError(403, "Sem acesso a este quadro.");
  return board;
}
export function boardWrite(actor: Actor, board: Board) {
  if (!canEditBoard(board, actor.member)) throw new HttpError(403, "Somente a mesa ou a diretoria deste quadro pode alterar sua estrutura.");
}
export function itemWrite(actor: Actor, board: Board, item: Pick<Item, "owner" | "department">) {
  if (!canEditItem(board, item, actor.member)) throw new HttpError(403, "Você só pode editar demandas atribuídas à sua diretoria.");
}
export function interactive(actor: Actor) {
  if (actor.connector)
    throw new HttpError(403, "Esta operação exige uma sessão do Farol.");
}
export function admin(actor: Actor) {
  interactive(actor);
  if (actor.member.role !== "admin")
    throw new HttpError(
      403,
      "Apenas administradores podem executar esta ação.",
    );
}

export function operational(actor: Actor) {
  if (actor.connector && !actor.scopes.includes("write")) throw new HttpError(403, "A credencial exige propostas; execução direta não autorizada.");
}
