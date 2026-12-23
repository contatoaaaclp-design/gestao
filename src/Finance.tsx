import { useEffect, useRef, useState } from "react";
import { type Board, csv, localDate } from "../shared/model";
import {
  type FinanceEntry,
  financeTotals,
  reais,
  parseReais,
} from "../shared/finance";
import { departments } from "../shared/marine";
import{EventBudget}from"./EventBudget";
import{itemReference}from"../shared/item-reference";
import{OperationForm}from"./OperationForm";
import{saveFinanceOffline}from"./offline-cache";
import { useData } from "./data";
import { act, download } from "./ui";
export function Finance({ board: currentBoard }: { board: Board }) {
  const { api, member, demo, online } = useData();
  const board=online?currentBoard:{...currentBoard,readOnly:true};
  const [entries, setEntries] = useState<FinanceEntry[]>([]),
    [loading, setLoading] = useState(false),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [category, setCategory] = useState(""),
    [event, setEvent] = useState("");
  const[linkEntry,setLinkEntry]=useState<FinanceEntry|null>(null);
  const[reconcilingEntry,setReconcilingEntry]=useState<FinanceEntry|null>(null);
  const cacheLease=useRef(0);
  useEffect(()=>{cacheLease.current++;return()=>{cacheLease.current++;};},[board.id,member?.id,member?.role]);
  async function load() {
    const lease=cacheLease.current;
    setLoading(true);
    setLoaded(false);
    try {
      let after = "";
      const all: FinanceEntry[] = [];
      do {
        const page: { items: FinanceEntry[]; next: string } = await api(
          `/boards/${board.id}/finance${after ? "?after=" + encodeURIComponent(after) : ""}`,
        );
        all.push(...page.items);
        after = page.next;
      } while (after);
      if(lease!==cacheLease.current)return;
      setEntries(all);
      setLoaded(true);
      if(member?.role==="admin")try{saveFinanceOffline(localStorage,member,board,all);}catch{/* storage unavailable */}
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (!demo && member?.role === "admin") act(load);
  }, [board.id, demo]);
  if (member?.role !== "admin") return <p>Acesso exclusivo da mesa.</p>;
  const filtered = entries
    .filter(
      (e) =>
        (!from || e.date >= from) &&
        (!to || e.date <= to) &&
        (!category || e.category === category) &&
        (!event || e.event === event),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const totals = financeTotals(entries),
    month = financeTotals(
      entries.filter((e) => e.date.slice(0, 7) === localDate().slice(0, 7)),
    );
  return (
    <section className="settings-panel">
      <h1>{board.name}</h1>
      <p>Registro financeiro da mesa · Valores em reais</p>
      <EventBudget board={board} entries={entries} ledgerLoaded={loaded} reloadLedger={load}/>
      {board.readOnly && (
        <p role="status">Gestão encerrada: somente leitura.</p>
      )}
      <div className="form-grid">
        <p>
          Saldo dos lançamentos
          <strong>
            {" "}
            {loaded ? reais(totals.balance) : "Aguardando dados"}
          </strong>
        </p>
        <p>
          Entradas do mês
          <strong> {loaded ? reais(month.income) : "Aguardando dados"}</strong>
        </p>
        <p>
          Saídas do mês
          <strong> {loaded ? reais(month.expense) : "Aguardando dados"}</strong>
        </p>
      </div>
      <p className="hint">O total dos lançamentos não é saldo bancário em tempo real. O widget usa o último extrato informado + Pix recebidos depois dele.</p>
      {!board.readOnly && !demo && <StatementConfig board={board} />}
      <div className="form-grid">
        <label>
          De
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label>
          Categoria
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Todas</option>
            {[...new Set(entries.map((e) => e.category))]
              .sort()
              .map((value) => (
                <option key={value}>{value}</option>
              ))}
          </select>
        </label>
        <label>
          Evento
          <select value={event} onChange={(e) => setEvent(e.target.value)}>
            <option value="">Todos</option>
            {[...new Set(entries.map((e) => e.event).filter(Boolean))]
              .sort()
              .map((value) => (
                <option key={value}>{value}</option>
              ))}
          </select>
        </label>
      </div>
      <button
        className="secondary"
        disabled={loading || demo}
        onClick={() => act(load)}
      >
        Atualizar lançamentos
      </button>
      <button
        className="secondary"
        disabled={!loaded || loading}
        onClick={() =>
          download(
            `farol-financeiro-${localDate()}.csv`,
            "\uFEFF" +
              csv([
                [
                  "Data",
                  "Tipo",
                  "Descrição",
                  "Valor (R$)",
                  "Categoria",
                  "Evento",
                  "Diretoria",
                  "Pagamento",
                  "Comprovante",
                  "Item vinculado",
                ],
                ...filtered.map((e) => [
                  e.date,
                  e.direction,
                  e.description,
                  (e.amountCents / 100).toFixed(2).replace(".", ","),
                  e.category,
                  e.event,
                  e.department,
                  e.payment,
                  e.receipt,
                  e.linkedBoardId?`${location.origin}/app?board=${e.linkedBoardId}&item=${e.linkedItemId}`:"",
                ]),
              ]),
            "text/csv;charset=utf-8",
          )
        }
      >
        Exportar CSV filtrado
      </button>
      <p aria-live="polite">
        {loading
          ? "Carregando todos os lançamentos…"
          : loaded
            ? `${filtered.length} lançamentos · Saldo do filtro: ${reais(financeTotals(filtered).balance)}`
            : "Consulte os dados para calcular o saldo."}
      </p>
      <div
        className="table-scroll"
        tabIndex={0}
        role="region"
        aria-label="Lançamentos financeiros"
      >
        <table>
          <caption>Lançamentos financeiros</caption>
          <thead>
            <tr>
              {[
                "Data",
                "Descrição",
                "Tipo",
                "Valor",
                "Categoria",
                "Evento / Diretoria",
                "Pagamento",
                "Comprovante",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((entry) => (
              <tr key={entry.id}>
                <td>{entry.date.split("-").reverse().join("/")}</td>
                <td>{entry.description}</td>
                <td>{entry.direction === "entrada" ? "Entrada" : "Saída"}</td>
                <td>{reais(entry.amountCents)}</td>
                <td>{entry.category}</td>
                <td>
                  {entry.event} {entry.department}
                </td>
                <td>{entry.payment}</td>
                <td>
                  {entry.receipt && (
                    <a href={entry.receipt} target="_blank" rel="noreferrer">
                      Ver comprovante
                    </a>
                  )}
                  {entry.linkedBoardId&&<a href={`/app?board=${encodeURIComponent(entry.linkedBoardId)}&item=${encodeURIComponent(entry.linkedItemId??"")}`}>Abrir item vinculado</a>}
                  {!board.readOnly&&!board.archived&&<button disabled={demo} onClick={()=>setLinkEntry(entry)}>Vincular ao item do evento</button>}
                  {!board.readOnly&&!board.archived&&<button disabled={demo} onClick={()=>setReconcilingEntry(entry)}>Conciliar classificação e recebimento</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!board.readOnly && !demo && (
        <form
          className="invite-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              values = new FormData(form);
            act(async () => {
              setBusy(true);
              try {
                const input = Object.fromEntries(values);
                await api(
                  `/boards/${board.id}/finance/${crypto.randomUUID()}`,
                  {
                    method: "PUT",
                    body: JSON.stringify({
                      ...input,
                      amountCents: parseReais(String(input.amount)),
                      amount: undefined,
                      receivedAt: input.receivedAt ? new Date(String(input.receivedAt)).toISOString() : undefined,
                      ...itemReference(String(input.itemLink??""),location.origin),itemLink:undefined,
                    }),
                  },
                );
                form.reset();
                await load();
              } finally {
                setBusy(false);
              }
            }, "Lançamento registrado.");
          }}
        >
          <h2>Novo lançamento</h2>
          <div className="form-grid">
            <label>
              Data
              <input
                required
                name="date"
                type="date"
                defaultValue={localDate()}
              />
            </label>
            <label>
              Tipo
              <select name="direction">
                <option value="entrada">Entrada</option>
                <option value="saida">Saída</option>
              </select>
            </label>
            <label>
              Descrição
              <input required name="description" maxLength={500} />
            </label>
            <label>
              Valor (R$)
              <input
                required
                name="amount"
                inputMode="decimal"
                placeholder="0,00"
              />
            </label>
            <label>
              Categoria
              <input required name="category" maxLength={120} />
            </label>
            <label>
              Evento
              <input name="event" maxLength={120} />
            </label>
            <label>
              Diretoria
              <select name="department">
                <option value="">Sem vínculo</option>
                {departments.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Forma de pagamento
              <select name="payment">
                {["Pix", "Transferência", "Dinheiro", "Cartão"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Link do comprovante
              <input name="receipt" type="url" placeholder="https://" />
            </label>
            <label>Horário de recebimento (Pix, quando conhecido)<input name="receivedAt" type="datetime-local" /></label>
            <label>Link do item do evento, opcional<input name="itemLink" type="url" placeholder="Cole o link interno do item"/></label>
          </div>
          <button className="primary" disabled={busy}>
            Registrar lançamento
          </button>
        </form>
      )}
      {linkEntry&&<OperationForm title="Vincular lançamento ao evento" fields={[{id:"itemLink",label:"Link interno do item do evento"}]} initial={{itemLink:linkEntry.linkedBoardId?`${location.origin}/app?board=${linkEntry.linkedBoardId}&item=${linkEntry.linkedItemId}`:""}} close={()=>setLinkEntry(null)} save={async data=>{await api(`/boards/${board.id}/finance/${linkEntry.id}/link`,{method:"POST",body:JSON.stringify(itemReference(String(data.itemLink),location.origin))});await load();}}/>}
      {reconcilingEntry&&<OperationForm title="Conciliar lançamento confirmado" fields={[{id:"payment",label:"Meio de pagamento confirmado",type:"select",required:true,options:["Pix","Transferência","Dinheiro","Cartão"].map(value=>({value,label:value}))},{id:"receivedAt",label:"Horário de recebimento, quando conhecido",type:"datetime"},{id:"category",label:"Categoria confirmada",required:true},{id:"event",label:"Evento confirmado, se houver"}]} initial={{payment:reconcilingEntry.payment==="a confirmar"?"":reconcilingEntry.payment,receivedAt:reconcilingEntry.receivedAt??"",category:reconcilingEntry.category,event:reconcilingEntry.event}} close={()=>setReconcilingEntry(null)} save={async data=>{await api(`/boards/${board.id}/finance/${reconcilingEntry.id}/reconcile`,{method:"POST",body:JSON.stringify(data)});await load();}}/>}
    </section>
  );
}

function StatementConfig({board}:{board:Board}) {
  const {api} = useData();
  const [asOf,setAsOf]=useState(""),[balance,setBalance]=useState(""),[busy,setBusy]=useState(false);
  return <details><summary>Informar saldo do último extrato para o painel</summary><form onSubmit={e=>{e.preventDefault();act(async()=>{setBusy(true);try{const negative=balance.trim().startsWith("-");await api(`/boards/${board.id}/finance-snapshot`,{method:"PUT",body:JSON.stringify({asOf:new Date(asOf).toISOString(),balanceCents:parseReais(negative?balance.trim().slice(1):balance)*(negative?-1:1)})});}finally{setBusy(false);}},"Extrato registrado com histórico.");}}><label>Data e horário do extrato (local)<input required type="datetime-local" value={asOf} onChange={e=>setAsOf(e.target.value)}/></label><label>Saldo do extrato (R$)<input required inputMode="decimal" placeholder="Valor confirmado no extrato" value={balance} onChange={e=>setBalance(e.target.value)}/></label><button disabled={busy}>Registrar extrato confirmado</button></form></details>;
}
