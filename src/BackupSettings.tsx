import { useEffect, useState } from "react";
import { visibleRefresh } from "./visible-refresh";
import { useData } from "./data";
import { act, download } from "./ui";
import { backupOverdue } from "../shared/backup";
import type { BackupInfo } from "../worker/backups";

export function BackupReminder() {
  const { api, demo, member } = useData();
  const [overdue, setOverdue] = useState(false);
  const allowed =
    member?.role === "admin" &&
    (!member.department || member.department === "Mesa");
  useEffect(() => {
    if (demo || !allowed) return;
    let disposed = false;
    const refresh = visibleRefresh(async () => {
      const status = await api<{ copies: BackupInfo[] }>("/backups");
      if (!disposed) setOverdue(backupOverdue(status.copies[0]?.createdAt));
    }, () => {
      /* Configurações mostra erros da rotina. */
    }, 30 * 60_000);
    return () => {
      disposed = true;
      refresh.stop();
    };
  }, [demo, allowed, member?.id]);
  return !demo && allowed && overdue ? (
    <p className="info-banner" role="alert">
      Backup ausente ou com mais de 35 dias. Gere uma cópia em Configurações →
      Dados e arquivos e guarde no Drive da Atlética.
    </p>
  ) : null;
}

export function BackupSettings() {
  const { api, demo, member } = useData();
  const [status, setStatus] = useState<{
    copies: BackupInfo[];
    running: boolean;
    configured: boolean;
    error?: string;
  }>();
  const allowed =
    member?.role === "admin" &&
    (!member.department || member.department === "Mesa");
  async function refresh() {
    setStatus(await api("/backups"));
  }
  useEffect(() => {
    if (demo || !allowed) return;
    const watcher = visibleRefresh(refresh, error => { void act(async () => { throw error; }); }, status?.running ? 60_000 : 30 * 60_000);
    return () => watcher.stop();
  }, [demo, allowed, status?.running]);
  if (demo || !allowed) return null;
  return (
    <section aria-label="Backup mensal">
      <h3>Backup mensal da Atlética</h3>
      {status && backupOverdue(status.copies[0]?.createdAt) && (
        <p role="alert" className="info-banner">
          {status.copies.length
            ? "O último backup tem mais de 35 dias."
            : "Nenhum backup completo disponível."}{" "}
          Gere e guarde uma cópia no Drive da Atlética.
        </p>
      )}
      <p>
        As últimas 3 cópias ficam disponíveis para a mesa. Guarde também uma
        cópia no Drive institucional.
      </p>
      {status && !status.configured && (
        <p role="alert">
          Configure o Supabase Storage no servidor para habilitar a rotina.
        </p>
      )}
      {status?.error && <p role="alert">{status.error}</p>}
      <button
        className="secondary"
        disabled={!status?.configured || status.running}
        onClick={() =>
          act(async () => {
            await api("/backups", { method: "POST" });
            await refresh();
          }, "Backup solicitado. Acompanhe o processamento nesta tela.")
        }
      >
        {status?.running ? "Backup em processamento" : "Gerar backup completo"}
      </button>
      <button className="secondary" onClick={() => act(refresh)}>
        Atualizar backups
      </button>
      {status?.copies.map((copy) => (
        <div className="restore-row" key={copy.id}>
          <span>
            {new Date(copy.createdAt).toLocaleString("pt-BR")} ·{" "}
            {(copy.size / 1024).toLocaleString("pt-BR", {
              maximumFractionDigits: 1,
            })}{" "}
            KB
          </span>
          <button
            className="secondary"
            onClick={() =>
              act(async () => {
                const data = await api(`/backups/${copy.id}`);
                download(
                  `farol-backup-${copy.createdAt.slice(0, 10)}.json`,
                  JSON.stringify(data),
                  "application/json",
                );
              })
            }
          >
            Baixar backup
          </button>
        </div>
      ))}
    </section>
  );
}
