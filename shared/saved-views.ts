import { z } from "zod";
export const viewConfig = z.object({
  view: z.enum(["table", "cards", "kanban", "calendar", "gantt", "dashboard", "workload", "docs", "templates"]),
  search: z.string().max(120).default(""), filter: z.string().max(80), owner: z.string().max(180),
  sort: z.enum(["created", "due", "priority"]), groupBy: z.string().max(100),
  categoryFilters: z.record(z.string().max(100), z.string().max(120)).default({}),
}).strict();
export type ViewConfig = z.infer<typeof viewConfig>;
export type SavedView = { id: string; name: string; shared: boolean; userId: string; config: ViewConfig; updatedAt: string };
