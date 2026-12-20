import { type Board, type Member, type Team } from "../shared/model";
export async function exportBackup(api: <T>(path: string) => Promise<T>, onlyBoardId?: string) {
  const header = await api<{
    boards: Board[];
    members: Member[];
    teams: Team[];
  }>("/export"+(onlyBoardId?"?metadataBoardId="+encodeURIComponent(onlyBoardId):""));
  if (onlyBoardId) header.boards=header.boards.filter(b=>b.id===onlyBoardId);
  const collections: Record<string, Record<string, unknown[]>> = {};
  for (const board of header.boards) {
    collections[board.id] = {};
    for (const kind of [
      "items",
      "comments",
      "automations",
      "documents",
      "activities",
      "attachments",
      "templates",
    ]) {
      const records: unknown[] = [];
      let pageToken = "";
      do {
        const page = await api<{ items: unknown[]; nextPageToken: string }>(
          `/export?boardId=${board.id}&kind=${kind}` +
            (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""),
        );
        records.push(...page.items);
        pageToken = page.nextPageToken ?? "";
      } while (pageToken);
      collections[board.id][kind] = records;
    }
  }
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...header,
    collections,
  };
}
