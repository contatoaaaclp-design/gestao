/* Public read-only viewer. Private data is held separately and cleared on logout. */
(() => {
  if (navigator.onLine) return;
  let cache;
  try { cache=JSON.parse(localStorage.getItem("farol-offline-v1")||"null"); } catch { return; }
  if (!cache?.userId || !Array.isArray(cache.boards) || !cache.boards.length) return;
  const main=document.querySelector("main");
  if (!main) return;
  const container=document.createElement("section");
  const title=document.createElement("h2");title.textContent="Quadros disponíveis offline";container.append(title);
  const warning=document.createElement("p");warning.textContent="Somente leitura. Edição bloqueada até reconectar. Permissões correspondem ao último acesso online; até cinco quadros já abertos. Anexos privados não são armazenados.";container.append(warning);
  for (const entry of cache.boards) {
    const details=document.createElement("details"), summary=document.createElement("summary");summary.textContent=entry.board.name;details.append(summary);
    const stamp=document.createElement("p");stamp.textContent="offline — dados de "+new Date(entry.savedAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});details.append(stamp);
    for (const item of entry.items) {
      const article=document.createElement("article"), heading=document.createElement("h3"),text=document.createElement("p"),description=document.createElement("p");
      heading.textContent=item.name;text.textContent=entry.board.view==="finance"?"Lançamento registrado — saldo não é em tempo real":[item.status||"Sem status",item.due||"prazo a definir",item.responsiblePerson||"responsável a definir"].join(" · ");description.textContent=item.description||"";article.append(heading,text,description);details.append(article);
      for (const column of entry.board.columns || []) {
        const cell=document.createElement("p");let value=item.values?.[column.id]??"";
        if (column.type==="location" && value) {try{const place=JSON.parse(value);value=[place.name,place.address].filter(Boolean).join(" · ");}catch{value="Local a confirmar";}}
        cell.textContent=column.name+": "+(value||"a definir");article.append(cell);
      }
    }
    container.append(details);
  }
  const logout=document.createElement("button");logout.textContent="Apagar dados offline deste dispositivo";logout.onclick=()=>{localStorage.removeItem("farol-offline-v1");container.remove();};container.append(logout);main.append(container);
})();
