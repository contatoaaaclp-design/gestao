import { useState } from "react";
import { actionDepartments } from "../shared/meetings";
import { firstWeeklyStart, weeklyMarkdown } from "../shared/weekly";
import { canAccess, type Activity, type Item } from "../shared/model";
import { useData } from "./data";
import { act, download } from "./ui";
type Closure={closedAt:string;canClose:boolean};
export function WeeklySummary() {
  const {state,member,demo,api}=useData();
  const [open,setOpen]=useState(false),[since,setSince]=useState(firstWeeklyStart),[closure,setClosure]=useState<Closure>({closedAt:firstWeeklyStart,canClose:false}),[through,setThrough]=useState(""),[text,setText]=useState(""),[busy,setBusy]=useState(false),[reviewed,setReviewed]=useState(false);
  async function toggle(){setOpen(!open);if(!open&&!demo){const latest=await api<Closure>("/weekly-closure");setClosure(latest);setSince(latest.closedAt);}}
  async function generate(){
    const end=new Date().toISOString();if(since>end)throw Error("O primeiro período oficial começa em janeiro de 2027. Para um teste histórico, informe o início explicitamente.");
    setBusy(true);setText("");setReviewed(false);
    try {
      const historySince=new Date(Math.min(Date.parse(since),Date.parse(end)-7*86400000)).toISOString();
      const boards=state.boards.filter(b=>!b.archived&&b.accessPolicy!=="mesa"&&member&&canAccess(b,member.id,member.role,member.teamIds));
      const items:Item[]=[],activities:Activity[]=[];let pages=0;
      for(const board of boards){
        if(demo){items.push(...state.items.filter(i=>i.boardId===board.id));activities.push(...state.activities.filter(a=>a.boardId===board.id));continue;}
        let token="";do {if(++pages>30)throw Error("Resumo excedeu 30 páginas de dados. Reduza o período; nenhum resumo parcial foi exibido.");const page:{items:Item[];nextPageToken:string}=await api(`/boards/${board.id}/items${token?"?pageToken="+encodeURIComponent(token):""}`);items.push(...page.items);token=page.nextPageToken;}while(token);
        let cursor="";do {if(++pages>30)throw Error("Resumo excedeu 30 páginas de dados. Reduza o período; nenhum resumo parcial foi exibido.");const page:{items:Activity[];next:string}=await api(`/boards/${board.id}/weekly-changes?since=${encodeURIComponent(historySince)}&through=${encodeURIComponent(end)}${cursor?"&cursor="+encodeURIComponent(cursor):""}`);activities.push(...page.items);cursor=page.next;}while(cursor);
      }
      const scope=member?.role==="admin"?actionDepartments:actionDepartments.filter(d=>boards.some(b=>b.department===d)||items.some(i=>i.department===d));
      setText(weeklyMarkdown(boards,items,activities,since,end,scope));setThrough(end);
    }finally{setBusy(false);}
  }
  const localInput=(iso:string)=>{const d=new Date(iso);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}T${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;};
  return <section className="portfolio"><button className="secondary" aria-expanded={open} onClick={()=>act(toggle)}>Resumo semanal da gestão</button>{open&&<>
    <p>Geração sob demanda, com histórico e quadros autorizados. Entrega sexta 17h; mesa compila às 17h30. Primeiro fechamento: 08/01/2027; sem fechamento em 25/12/2026 e 01/01/2027. E-mail após o fechamento, se habilitado nas preferências da mesa.</p>
    <label>Início do resumo (horário local)<input type="datetime-local" value={localInput(since)} disabled={busy} onChange={e=>{if(e.target.value)setSince(new Date(e.target.value).toISOString());setText("");}}/></label>
    <button disabled={busy} onClick={()=>act(generate)}>{busy?"Consultando histórico…":"Gerar resumo da semana"}</button>
    {text&&<><label>Resumo em Markdown<textarea rows={16} readOnly value={text}/></label><button onClick={()=>download("resumo-semanal.md",text,"text/markdown;charset=utf-8")}>Exportar resumo Markdown</button>{member?.role==="admin"&&<><label><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>Revisei o período e o resumo antes de fechar</label><button disabled={demo||busy||!reviewed||!closure.canClose||since!==closure.closedAt} onClick={()=>act(async()=>{setBusy(true);try{await api("/weekly-closure",{method:"POST",body:JSON.stringify({expectedClosedAt:closure.closedAt,through,reviewed:true,summary:text})});const next=await api<Closure>("/weekly-closure");setClosure(next);setSince(next.closedAt);setText("");}finally{setBusy(false);}},"Fechamento registrado.")}>Confirmar fechamento semanal</button></>}</>}
  </>}</section>;
}
