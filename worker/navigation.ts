import { z } from "zod";
import { DB, HttpError, now } from "./db";
import { admin, type Actor } from "./auth";
import { modules } from "../shared/model";
export async function navigationRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  if (path !== "/organization/navigation") return null;
  if (request.method === "GET")
    return Response.json(
      (await db.get("organization/navigation")) ?? { enabledModules: ["work"] },
      { headers: { "Cache-Control": "no-store" } },
    );
  if (request.method !== "PUT")
    throw new HttpError(405, "Método não permitido.");
  admin(actor);
  const input = z
    .object({
      enabledModules: z
        .array(z.enum(modules))
        .min(1)
        .max(4)
        .refine(
          (values) => values.includes("work"),
          "Gestão do trabalho deve permanecer disponível.",
        ),
    })
    .parse(await request.json());
  const value = {
    id: "navigation",
    enabledModules: [...new Set(input.enabledModules)],
    updatedBy: actor.uid,
    updatedAt: now(),
  };
  await db.set("organization/navigation", value);
  return Response.json(value);
}
