import { pathToFileURL } from "node:url";
import { adminDb } from "./admin";
import { type DB, digest, now } from "../worker/db";
import { type Member } from "../shared/model";
import { marine, marineBoards, departmentAccounts } from "../shared/marine";
export async function seedMarine(db: DB) {
  const timestamp = now();
  for (const board of marineBoards(timestamp))
    if (!(await db.get(`boards/${board.id}`)))
      await db.commit([
        { path: `boards/${board.id}`, data: board, create: true },
      ]);
  const members = await db.list<Member>("members", 100);
  for (const account of departmentAccounts) {
    const existing = members.find(
      (m) => m.email.toLowerCase() === account.email,
    );
    if (existing)
      await db.set(`members/${existing.id}`, {
        ...existing,
        department: account.department,
        role: account.role,
        teamIds: [account.teamId],
      });
    else {
      const path = `invitations/${await digest(account.email)}`;
      const invite = await db.get<any>(path);
      if (!invite)
        await db.commit([
          {
            path,
            data: {
              email: account.email,
              name: `${account.department} · Marine 2027`,
              role: account.role,
              department: account.department,
              teamIds: [account.teamId],
              capacity: 0,
              used: false,
              createdAt: timestamp,
              expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
            },
            create: true,
          },
        ]);
    }
    await db.set(`teams/${account.teamId}`, {
      id: account.teamId,
      name: account.department,
      memberIds: existing ? [existing.id] : [],
    });
  }
  await db.set("organization/marine-2027", {
    ...marine,
    seededAt: timestamp,
    version: 1,
  });
  return { boards: 12, teams: 6, itemsCreated: 0 };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.argv.includes("--apply"))
    console.log(
      JSON.stringify(
        {
          boards: marineBoards("structure-only"),
          accounts: departmentAccounts,
          items: [],
          notice:
            "Simulação: use --apply para criar a estrutura e os convites, sem itens.",
        },
        null,
        2,
      ),
    );
  else
    seedMarine(await adminDb())
      .then((result) => console.log(JSON.stringify(result)))
      .catch((e) => {
        console.error(e.message);
        process.exitCode = 1;
      });
}
