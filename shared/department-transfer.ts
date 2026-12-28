import { type Board, type Item, type Proposal } from "./model";

const destinations = ["Esportes", "Eventos", "Marketing", "Sociocultural", "Produtos"];

// This exception is deliberately limited to shared demands and a single field.
export function isDepartmentTransfer(board: Board, action: Proposal["action"], payload: Record<string, unknown>, previous?: Pick<Item, "department" | "managedRecord"> | null) {
  return board.accessPolicy === "shared" && !board.readOnly && action === "update" &&
    Object.keys(payload).length === 1 && destinations.includes(String(payload.department)) &&
    (!previous || (!previous.managedRecord && !!previous.department && previous.department !== "Mesa" && previous.department !== payload.department));
}
