import { useEffect, useState } from "react";
import { guestColumns, type GuestView } from "../shared/guest";
import { type Board, statuses } from "../shared/model";
import { useData } from "./data";
import { act, Modal } from "./ui";
export function GuestViews({board,close}:{board:Board;close:()=>void}) {
  const { api, demo } = useData();
  const [views,setViews] = useState<GuestView[]>([]), [next,setNext] = useState(""), [name,setName] = useState(""), [expires,setExpires] = useState(""), [status,setStatus] = useState(""), [group,setGroup] = useState(""), [columns,setColumns] = useState(["name","status","due"]), [url,setUrl] = useState(""), [busy,setBusy] = useState(false);
  const endpoint = `/boards/${board.id}/guest-views`;
  async function load(pageToken="") { if(demo)return; const page = await api<{items:GuestView[];nextPageToken:string}>(endpoint+(pageToken?"?pageToken="+encodeURIComponent(pageToken):""));setViews(old=>pageToken?[...old,...page.items]:page.items);setNext(page.nextPageToken); }
  useEffect(()=>{act(()=>load());},[board.id]);
  return <Modal title="Links externos somente leitura" close={close} wide><div className="modal-body">
    <p>Escolha apenas as colunas que podem ser públicas. Sem anexos, comentários ou acesso a outros quadros. O link pode ser revogado e expira em até 90 dias.</p>
    {demo && <p>Demonstração: a emissão depende de uma sessão real da mesa.</p>}
    <form onSubmit={e=>{e.preventDefault();act(async()=>{setBusy(true);try {const result=await api<{url:string;view:GuestView}>(endpoint,{method:"POST",body:JSON.stringify({name,expiresAt:new Date(expires).toISOString(),columns,status,group})});setUrl(result.url);await load();}finally{setBusy(false);}});}}>
      <label>Nome da visão<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Expira em (horário local)<input required type="datetime-local" value={expires} onChange={e=>setExpires(e.target.value)}/></label>
      <label>Status público<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todos</option>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Grupo público<select value={group} onChange={e=>setGroup(e.target.value)}><option value="">Todos</option>{board.groups.map(g=><option key={g}>{g}</option>)}</select></label>
      <fieldset><legend>Colunas compartilhadas</legend>{guestColumns(board).map(c=><label key={c.id}><input type="checkbox" checked={columns.includes(c.id)} onChange={e=>setColumns(e.target.checked?[...columns,c.id]:columns.filter(id=>id!==c.id))}/>{c.name}</label>)}</fieldset>
      <button className="primary" disabled={demo||busy||!columns.length}>Criar link de leitura</button>
    </form>
    {url && <label>Copie o link; ele só aparece nesta emissão<input readOnly value={url} onFocus={e=>e.target.select()}/></label>}
    <h3>Links emitidos</h3>{views.map(v=><article key={v.id}><strong>{v.name}</strong><p>Criado por {v.createdBy} · expira {new Date(v.expiresAt).toLocaleString("pt-BR")} · último acesso: {v.lastAccessAt?new Date(v.lastAccessAt).toLocaleString("pt-BR"):"nenhum"}</p><button disabled={v.revoked||busy} onClick={()=>act(async()=>{await api(endpoint+"/"+v.id,{method:"DELETE"});await load();},"Link revogado.")}>{v.revoked?"Revogado":"Revogar link"}</button></article>)}
    {next && <button onClick={()=>act(()=>load(next))}>Mais links</button>}
  </div></Modal>;
}
