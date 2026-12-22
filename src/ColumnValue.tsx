import { useState } from "react";
import { canEditBoard, type Board, type Column } from "../shared/model";
import { choices, columnText } from "../shared/columns";
import { useData } from "./data";
import { act } from "./ui";
import { locationSchema, readLocation, mapLink } from "../shared/location";

export function ColumnValue({ board, column, value, change, disabled, label }: { board: Board; column: Column; value: unknown; change: (value: string | number) => void; disabled: boolean; label: string }) {
  const { put, member } = useData();
  const [adding, setAdding] = useState(false), [name, setName] = useState("");
  const selected = choices(column, value);
  if (column.type === "location") return <LocationValue key={String(value ?? "")} value={value} change={change} disabled={disabled} label={label} />;
  if (column.type === "currency") return <div><input className="cell-input" aria-label={label} type="number" step="0.01" disabled={disabled} key={String(value ?? "")} defaultValue={value == null ? "" : String(value)} onBlur={e => { const next = e.target.value === "" ? "" : Number(e.target.value); if (next !== (value ?? "")) change(next); }} /><small>{columnText(column, value)}</small></div>;
  return <div className="category-cell">
    {column.type === "tags" && <span className="tag-list">{selected.map(v => <span className="category-tag" key={v} style={{ borderColor: column.options?.find(o => o.name === v)?.color }}>{v}</span>)}</span>}
    <select aria-label={label} disabled={disabled} multiple={column.type === "tags"} value={column.type === "tags" ? selected : selected[0] ?? ""} onChange={e => change(column.type === "tags" ? JSON.stringify([...e.target.selectedOptions].map(o => o.value)) : e.target.value)}>
      {column.type === "select" && <option value="">Sem seleção</option>}
      {column.options?.map(o => <option key={o.id} value={o.name}>{o.name}</option>)}
    </select>
    {column.type === "select" && selected[0] && <span aria-hidden="true" className="category-swatch" style={{ background: column.options?.find(o => o.name === selected[0])?.color }} />}
    {column.type === "tags" && member && canEditBoard(board, member) && !disabled && <button type="button" aria-label={"Nova etiqueta em " + column.name} onClick={() => setAdding(!adding)}>+ Etiqueta</button>}
    {adding && <div><input aria-label="Nome da nova etiqueta" maxLength={120} value={name} onChange={e => setName(e.target.value)} /><button type="button" onClick={() => act(async () => {
      const trimmed = name.trim();
      if (!trimmed || column.options?.some(o => o.name === trimmed)) throw Error("Informe um nome único.");
      await put("boards", { ...board, columns: board.columns.map(c => c.id === column.id ? { ...c, options: [...(c.options ?? []), { id: crypto.randomUUID(), name: trimmed, color: "#176b83" }] } : c), updatedAt: new Date().toISOString() });
      change(JSON.stringify([...selected, trimmed]));
      setAdding(false); setName("");
    })}>Criar etiqueta</button></div>}
  </div>;
}

function LocationValue({ value, change, disabled, label }: { value: unknown; change: (v: string) => void; disabled: boolean; label: string }) {
  const place = readLocation(value);
  const [name, setName] = useState(place?.name ?? ""), [address, setAddress] = useState(place?.address ?? "");
  const [lat, setLat] = useState(place?.latitude?.toString() ?? ""), [lon, setLon] = useState(place?.longitude?.toString() ?? "");
  const link = mapLink(value);
  return <div className="location-cell">
    <input aria-label={label + " — lugar"} placeholder="Nome do lugar" maxLength={240} disabled={disabled} value={name} onChange={e => setName(e.target.value)} />
    <input aria-label={label + " — endereço"} placeholder="Endereço a confirmar" maxLength={1000} disabled={disabled} value={address} onChange={e => setAddress(e.target.value)} />
    <details><summary>Coordenadas opcionais</summary><input aria-label={label + " — latitude"} type="number" step="any" min={-90} max={90} disabled={disabled} value={lat} onChange={e => setLat(e.target.value)} /><input aria-label={label + " — longitude"} type="number" step="any" min={-180} max={180} disabled={disabled} value={lon} onChange={e => setLon(e.target.value)} /></details>
    <button type="button" disabled={disabled} onClick={() => act(async () => {
      if (!name && !address && !lat && !lon) { change(""); return; }
      const input = locationSchema.safeParse({ name, address, ...(lat !== "" ? { latitude: Number(lat) } : {}), ...(lon !== "" ? { longitude: Number(lon) } : {}) });
      if (!input.success) throw Error("Confira o endereço e informe as duas coordenadas válidas ou deixe ambas vazias.");
      change(JSON.stringify(input.data));
    })}>Aplicar localização</button>
    {link && <a href={link} target="_blank" rel="noopener noreferrer">Abrir mapa</a>}
  </div>;
}
