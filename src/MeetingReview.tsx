import { useState } from "react";
import { actionDepartments, extractMeetingActions, meetingActionInput, type ExtractedAction } from "../shared/meetings";
import { newItem, type Item } from "../shared/model";
import { useData } from "./data";
import { act } from "./ui";
export function MeetingReview({item}:{item:Item}) {
  const {state,member,demo,api,put}=useData();
  const [text,setText]=useState(item.description),[actions,setActions]=useState<ExtractedAction[]>([]),[agenda,setAgenda]=useState(false),[busy,setBusy]=useState(false),[confirmed,setConfirmed]=useState(false),[operationId,setOperationId]=useState(crypto.randomUUID());
  if(member?.role!=="admin"||item.boardId!=="marine-2027-atas")return null;
  const patch=(index:number,value:Partial<ExtractedAction>)=>{setAgenda(false);setActions(old=>old.map((a,n)=>index===n?{...a,...value}:a));};
  return <details className="meeting-review"><summary>Ata → revisar encaminhamentos</summary>
    <p>Extração estrutural, sem IA. Use seções como [Esportes] e linhas com “- tarefa | Responsável: nome | Prazo: 10/01/2027”. Campos ausentes ficam a definir. Para outro formato de anexo, cole o texto aqui.</p>
    <label>Texto da ata para revisão<textarea maxLength={100000} rows={8} value={text} disabled={busy} onChange={e=>{setText(e.target.value);setConfirmed(false);setActions([]);setAgenda(false);}}/></label>
    <button disabled={busy} onClick={()=>act(async()=>{setActions(extractMeetingActions(text));setAgenda(false);setOperationId(crypto.randomUUID());setConfirmed(false);},"Extração pronta para revisão; nenhum item criado.")}>Extrair encaminhamentos</button>
    {actions.map((a,index)=><fieldset disabled={busy||confirmed} key={index}><legend>Encaminhamento {index+1}</legend>
      <label>Texto do encaminhamento {index+1}<input maxLength={240} value={a.name} onChange={e=>patch(index,{name:e.target.value})}/></label>
      <label>Diretoria do encaminhamento {index+1}<select aria-label={"Diretoria do encaminhamento "+(index+1)} value={a.department} onChange={e=>patch(index,{department:e.target.value,targetBoardId:"",owner:""})}><option value="">A definir</option>{actionDepartments.map(d=><option key={d}>{d}</option>)}</select></label>
      <label>Quadro do encaminhamento {index+1}<select aria-label={"Quadro do encaminhamento "+(index+1)} value={a.targetBoardId} onChange={e=>patch(index,{targetBoardId:e.target.value,owner:""})}><option value="">A definir</option>{state.boards.filter(b=>b.accessPolicy==="department"&&b.department===a.department&&!b.archived&&!b.readOnly).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label>Pessoa responsável {index+1}<input maxLength={120} placeholder="A definir" value={a.responsiblePerson} onChange={e=>patch(index,{responsiblePerson:e.target.value})}/></label>
      <label>Conta responsável {index+1}<select aria-label={"Conta responsável "+(index+1)} value={a.owner} onChange={e=>patch(index,{owner:e.target.value})}><option value="">A definir</option>{state.members.filter(m=>m.active&&m.department===a.department).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      <label>Prazo do encaminhamento {index+1}<input type="date" value={a.due} onChange={e=>patch(index,{due:e.target.value})}/></label><small>{a.due?"Prazo explícito ou revisado pela mesa.":`Prazo a definir.${a.explicitDue?" Texto original: "+a.explicitDue:""}`}</small>
      <button type="button" onClick={()=>setActions(actions.filter((_,n)=>n!==index))}>Remover encaminhamento {index+1}</button>
    </fieldset>)}
    {!!actions.length&&<><label><input type="checkbox" disabled={busy||confirmed} checked={agenda} onChange={e=>setAgenda(e.target.checked)}/>Revisei os encaminhamentos e conferi a Agenda</label><button className="primary" disabled={busy||confirmed||!agenda||!navigator.onLine} onClick={()=>act(async()=>{
      const reviewed=actions.map(({explicitDue,...a})=>meetingActionInput.parse(a));setBusy(true);
      try{
        if(demo){for(const[index,a]of reviewed.entries()){const target=state.boards.find(b=>b.id===a.targetBoardId)!;await put("items",{...newItem(target.id,a.name,target.groups[0]),id:`ata-${operationId}-${index}`,department:a.department,owner:a.owner,responsiblePerson:a.responsiblePerson,due:a.due,sourceMeetingId:item.id,sourceBoardId:item.boardId});}}
        else await api(`/boards/${item.boardId}/items/${item.id}/meeting-actions`,{method:"POST",body:JSON.stringify({operationId,sourceText:text,expectedUpdatedAt:item.updatedAt,agendaReviewed:true,actions:reviewed})});
        setConfirmed(true);
      }finally{setBusy(false);}
    },"Encaminhamentos confirmados nos quadros responsáveis.")}>{confirmed?"Encaminhamentos confirmados":"Confirmar encaminhamentos"}</button></>}
  </details>;
}
