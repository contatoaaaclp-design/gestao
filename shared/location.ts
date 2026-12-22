import { z } from "zod";

// Stored as JSON in values, keeping CSV/JSON/templates/recurrences compatible.
export const locationSchema = z.object({
  name: z.string().trim().max(240),
  address: z.string().trim().max(1000),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
}).strict().refine(v => (v.latitude == null) === (v.longitude == null), "Informe as duas coordenadas.");
export type Location = z.infer<typeof locationSchema>;
export function readLocation(value: unknown): Location | null {
  try { return locationSchema.parse(JSON.parse(String(value))); } catch { return null; }
}
export function locationText(value: unknown) {
  const place = readLocation(value);
  return place ? [place.name, place.address, place.latitude == null ? "" : `${place.latitude}, ${place.longitude}`].filter(Boolean).join(" · ") : "";
}
export function mapLink(value: unknown) {
  const place = readLocation(value);
  if (!place) return "";
  const query = place.latitude == null ? [place.name, place.address].filter(Boolean).join(", ") : `${place.latitude},${place.longitude}`;
  return query ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}` : "";
}
