import { z } from "zod";
export const actionDepartments = ["Esportes","Eventos","Marketing","Produtos","Sociocultural"] as const;
export const meetingActionInput = z.object({ name:z.string().trim().min(1).max(240),department:z.enum(actionDepartments),targetBoardId:z.string().regex(/^[\w-]{1,180}$/),responsiblePerson:z.string().max(120).default(""),owner:z.string().regex(/^[\w-]{0,180}$/).default(""),due:z.union([z.literal(""),z.iso.date()]).default("") }).strict();
export type ReviewedAction = z.infer<typeof meetingActionInput>;
export type ExtractedAction = Omit<ReviewedAction,"department"|"targetBoardId"> & {department:string;targetBoardId:string;explicitDue:string};
const normalized=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
export function extractMeetingActions(text:string):ExtractedAction[] {
  if(text.length>100000)throw Error("Use até 100.000 caracteres de ata.");
  const result:ExtractedAction[]=[];let section="";
  for(const line of text.split(/\r?\n/)) {
    const heading=line.trim().replace(/^#{1,6}\s*/,"").replace(/^\[/,"").replace(/[\]:]+$/,"").trim();
    const department=actionDepartments.find(d=>normalized(d)===normalized(heading));
    if(department){section=department;continue;}
    if(/^#{1,6}\s/.test(line)||/^\[[^\]]+\]$/.test(line.trim()))section="";
    const bullet=line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/);if(!bullet)continue;
    const [name,...fields]=bullet[1].split(/\s*\|\s*/);let owner="",due="",explicitDue="",chosen=section;
    for(const field of fields) {
      const parts=field.match(/^([^:]+):\s*(.*)$/);if(!parts)continue;
      const key=normalized(parts[1].trim()),value=parts[2].trim();
      if(key==="diretoria")chosen=actionDepartments.find(d=>normalized(d)===normalized(value))??"";
      if(key==="responsavel")owner=value;
      if(key==="prazo") {
        explicitDue=value;const br=value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);const iso=br?`${br[3]}-${br[2]}-${br[1]}`:value;
        if(z.iso.date().safeParse(iso).success)due=iso;
      }
    }
    if(name.trim())result.push({name:name.trim(),department:chosen,targetBoardId:"",responsiblePerson:owner,owner:"",due,explicitDue});
    if(result.length>30)throw Error("Revise até 30 encaminhamentos por lote.");
  }
  return result;
}
