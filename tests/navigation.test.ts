import { expect, it, vi } from "vitest";
import { navigationRoute } from "../worker/navigation";
import { DB, type Env } from "../worker/db";
it("oculta módulos extras por padrão e só permite alteração administrativa auditada", async () => {
  const db = new DB({} as Env),
    actor: any = { uid: "mesa", member: { role: "admin" }, connector: false };
  vi.spyOn(db, "get").mockResolvedValue(null);
  vi.spyOn(db, "set").mockResolvedValue(undefined);
  expect(
    await (await navigationRoute(
      new Request("https://app"),
      db,
      actor,
      "/organization/navigation",
    ))!.json(),
  ).toEqual({ enabledModules: ["work"] });
  const request = () =>
    new Request("https://app", {
      method: "PUT",
      body: JSON.stringify({ enabledModules: ["work", "crm"] }),
    });
  await expect(
    navigationRoute(
      request(),
      db,
      { ...actor, member: { role: "member" } },
      "/organization/navigation",
    ),
  ).rejects.toMatchObject({ status: 403 });
  await navigationRoute(request(), db, actor, "/organization/navigation");
  expect(db.set).toHaveBeenCalledWith(
    "organization/navigation",
    expect.objectContaining({
      enabledModules: ["work", "crm"],
      updatedBy: "mesa",
    }),
  );
});
