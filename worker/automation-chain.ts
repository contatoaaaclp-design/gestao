import { automationActionsSchema, automationActionLabels } from "../shared/automations";
import { canAccess, canEditBoard, canEditItem, localDate, newItem, type Automation, type Board, type Item, type Member } from "../shared/model";
import { DB, now, digest } from "./db";
import { inboxSignal } from "./inbox-signals";
import { itemSnapshot } from "../shared/weekly";

// All steps + dedup marker + history commit together. Never creates Muse proposals.
export async function runAutomationChain(db: DB, board: Board, item: Item, rule: Automation, key: string) {
  const actions = automationActionsSchema.parse(rule.actions);
  const executionId = await digest(key);
  const source = await db.versioned<Item>(`boards/${board.id}/items/${item.id}`);
  const creator = rule.createdBy ? await db.versioned<Member>(`members/${rule.createdBy}`) : null;
  const boardVersion = await db.versioned<Board>(`boards/${board.id}`);
  const ruleVersion = await db.versioned<Automation>(`boards/${board.id}/automations/${rule.id}`);
  const run = { id: key, boardId: board.id, itemId: item.id, ruleId: rule.id, createdAt: now(), state: "done", steps: actions.length };
  const skip = async (reason: string) => { await db.commit([{path:`automationRuns/${key}`,data:{...run,state:"skipped",reason},create:true}]); };
  if (!source || source.data.deleted || source.data.archived || source.data.updatedAt !== item.updatedAt) return skip("O item mudou depois do gatilho.");
  if (!creator?.data.active || !boardVersion || boardVersion.data.archived || !canEditBoard(boardVersion.data, creator.data) || !ruleVersion?.data.enabled || ruleVersion.data.trigger !== rule.trigger || ruleVersion.data.condition !== rule.condition || JSON.stringify(ruleVersion.data.actions) !== JSON.stringify(actions)) return skip("Receita desativada ou criador sem permissão atual.");
  type Write = {path:string;data:object;create?:boolean;updateTime?:string};
  const writes: Write[] = [
    {path:`automationRuns/${key}`,data:run,create:true},
    {path:`members/${creator.data.id}`,data:creator.data,updateTime:creator.updateTime},
    {path:`boards/${board.id}`,data:boardVersion.data,updateTime:boardVersion.updateTime},
    {path:`boards/${board.id}/automations/${rule.id}`,data:ruleVersion.data,updateTime:ruleVersion.updateTime},
  ];
  let target = {...source.data}, targetBoard = boardVersion.data, targetVersion = source.updateTime, created = false, dirty = false;
  const graphs = new Set<string>();
  for (const [index, action] of actions.entries()) {
    const before = itemSnapshot(target);
    if (action.type === "create") {
      const destination = action.boardId === board.id ? boardVersion : await db.versioned<Board>(`boards/${action.boardId}`);
      if (!destination || destination.data.archived || !canEditBoard(destination.data, creator.data)) return skip("Sem permissão atual para criar no quadro de destino.");
      targetBoard = destination.data;
      if (targetBoard.id !== board.id) writes.push({path:`boards/${targetBoard.id}`,data:targetBoard,updateTime:destination.updateTime});
      const createdId = `auto-${executionId}`;
      target = {...newItem(targetBoard.id,action.name,targetBoard.groups[0]),id:createdId,department:targetBoard.department ?? "", sourceBoardId:board.id,sourceActionId:rule.id};
      created = true; dirty = true;
    } else if (action.type === "notify") {
      const recipients = action.recipient === "mesa" ? (await db.list<Member>("members", 100)).filter(m => m.role === "admin") : target.owner ? [await db.get<Member>(`members/${target.owner}`)].filter((m):m is Member => !!m) : [];
      const authorized = recipients.filter(m => m.active && canAccess(targetBoard,m.id,m.role,m.teamIds));
      if (!authorized.length) return skip("Sem destinatário ativo autorizado para a notificação.");
      for (const recipient of authorized) {
        const notificationId = `${executionId}-${index}-${recipient.id}`;
        writes.push({path:`notifications/${notificationId}`,data:{id:notificationId,userId:recipient.id,boardId:targetBoard.id,text:action.text,read:false,createdAt:now()},create:true});
        // One signal per user even with repeated notify steps.
        if (!writes.some(w => w.path === `inboxSignals/${recipient.id}`)) writes.push(inboxSignal(recipient.id));
      }
    } else {
      if (!created && !canEditItem(targetBoard,target,creator.data)) return skip("Sem permissão atual para alterar o item.");
      if (action.type === "status") { target.status = action.status; if (action.status === "Feito") target.completedAt = now(); else delete target.completedAt; }
      else target.due = localDate(new Date(Date.parse(run.createdAt) + action.days * 86400000));
      if (target.start && target.due && target.start > target.due) return skip("O prazo configurado é anterior ao início.");
      target.updatedAt = now(); dirty = true;
    }
    const activityId = `${executionId}-${index}`;
    writes.push({path:`boards/${targetBoard.id}/activities/${activityId}`,data:{id:activityId,boardId:targetBoard.id,itemId:target.id,changeKind:action.type==="create"?"created":"updated",...(action.type!=="create"?{before}:{}),after:itemSnapshot(target),text:`Automação ${rule.name} · etapa ${index+1}: ${automationActionLabels[action.type]}${action.type === "due" ? ` → ${target.due}` : ""}`,author:"Automação",createdAt:now()},create:true});
    if (action.type === "create" && dirty && writes.some(w => w.path === `boards/${board.id}/items/${item.id}`)) graphs.add(board.id);
    // Preserve source edits made before a create step.
    const next = actions[index+1];
    if (dirty && (index === actions.length-1 || next?.type === "create")) {
      writes.push({path:`boards/${targetBoard.id}/items/${target.id}`,data:target,...(created?{create:true}:{updateTime:targetVersion})});
      graphs.add(targetBoard.id); dirty = false;
    }
  }
  // A final notification may follow a changed item; flush its data once.
  if (dirty) { writes.push({path:`boards/${targetBoard.id}/items/${target.id}`,data:target,...(created?{create:true}:{updateTime:targetVersion})}); graphs.add(targetBoard.id); }
  for (const id of graphs) {
    const graph = await db.versioned<{revision:number}>(`boardRevisions/${id}`);
    writes.push({path:`boardRevisions/${id}`,data:{revision:(graph?.data.revision ?? 0)+1},...(graph?{updateTime:graph.updateTime}:{create:true})});
  }
  // Record cross-board execution on the trigger item as well.
  if (targetBoard.id !== board.id) writes.push({path:`boards/${board.id}/activities/${executionId}`,data:{id:executionId,boardId:board.id,itemId:item.id,text:`Automação ${rule.name}: ${actions.length} etapas executadas.`,author:"Automação",createdAt:now()},create:true});
  await db.commit(writes);
}
