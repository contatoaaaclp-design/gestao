import { useState } from "react";
import { automationActionsSchema, type AutomationAction } from "../shared/automations";
import { canEditBoard, statuses, type Board } from "../shared/model";
import { useData } from "./data";
import { act } from "./ui";
export function AutomationRecipe({ board }: { board: Board }) {
  const { state, member, put } = useData();
  const [name, setName] = useState(""), [trigger, setTrigger] = useState<"status"|"created"|"overdue">("status"), [condition, setCondition] = useState("Feito");
  const [actions, setActions] = useState<AutomationAction[]>([{type:"notify",recipient:"mesa",text:""}]);
  const [busy, setBusy] = useState(false);
  const replace = (index:number, action:AutomationAction) => setActions(actions.map((a,n) => n === index ? action : a));
  return <details><summary>Criar receita com até 3 etapas</summary><form onSubmit={e => {e.preventDefault();act(async () => {
    setBusy(true);
    try { await put("automations",{id:crypto.randomUUID(),boardId:board.id,name,trigger,condition,action:"notify",value:"Receita de várias etapas",enabled:true,actions:automationActionsSchema.parse(actions)});setName(""); }
    finally {setBusy(false);}
  },"Receita criada.");}}>
    <label>Nome da receita<input required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
    <label>Gatilho da receita<select value={trigger} onChange={e => setTrigger(e.target.value as typeof trigger)}><option value="status">Status mudar para</option><option value="created">Item criado</option><option value="overdue">Prazo vencido</option></select></label>
    {trigger === "status" && <label>Status do gatilho<select value={condition} onChange={e => setCondition(e.target.value)}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>}
    <p>As ações alteram o item do gatilho até criar outro; depois, alteram o item criado. Prazos só são definidos pelo intervalo escolhido aqui. A execução é registrada como Automação.</p>
    {actions.map((a,index) => <fieldset key={index}><legend>Etapa {index+1}</legend>
      <label>Ação da etapa {index+1}<select aria-label={"Ação da etapa " + (index+1)} value={a.type} onChange={e => replace(index,e.target.value === "notify" ? {type:"notify",recipient:"mesa",text:""} : e.target.value === "create" ? {type:"create",boardId:"",name:""} : e.target.value === "status" ? {type:"status",status:"Feito"} : {type:"due",days:0})}><option value="notify">Notificar</option><option value="create">Criar item em quadro</option><option value="status">Definir status</option><option value="due">Definir prazo</option></select></label>
      {a.type === "notify" && <><label>Destinatário<select value={a.recipient} onChange={e => replace(index,{...a,recipient:e.target.value as "mesa"|"owner"})}><option value="mesa">Mesa</option><option value="owner">Responsável do item</option></select></label><label>Texto da notificação<input required maxLength={500} value={a.text} onChange={e => replace(index,{...a,text:e.target.value})} /></label></>}
      {a.type === "create" && <><label>Quadro de destino<select required value={a.boardId} onChange={e => replace(index,{...a,boardId:e.target.value})}><option value="">Escolha</option>{state.boards.filter(b => !b.archived && member && canEditBoard(b,member)).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label>Nome do item criado<input required maxLength={240} value={a.name} onChange={e => replace(index,{...a,name:e.target.value})} /></label></>}
      {a.type === "status" && <label>Novo status<select value={a.status} onChange={e => replace(index,{...a,status:e.target.value as typeof a.status})}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>}
      {a.type === "due" && <label>Dias após a execução<input type="number" required min={0} max={365} value={a.days} onChange={e => replace(index,{...a,days:Number(e.target.value)})} /></label>}
      {actions.length > 1 && <button type="button" onClick={() => setActions(actions.filter((_,n) => n !== index))}>Remover etapa {index+1}</button>}
    </fieldset>)}
    <button type="button" disabled={actions.length >= 3 || busy} onClick={() => setActions([...actions,{type:"notify",recipient:"mesa",text:""}])}>Adicionar etapa</button>
    <button className="primary" disabled={busy || !name.trim()}>Salvar receita</button>
  </form></details>;
}
