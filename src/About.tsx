import { useEffect, useState } from "react";
export function About() {
  const [version, setVersion] = useState<{
    commit: string;
    publishedAt?: string;
    builtAt?: string;
  }>();
  useEffect(() => {
    (async () => {
      try {
        const runtime = (await (
          await fetch("/api/v1/version", { cache: "no-store" })
        ).json()) as { commit?: string; publishedAt?: string };
        if (runtime.commit && runtime.publishedAt) {
          setVersion({
            commit: runtime.commit,
            publishedAt: runtime.publishedAt,
          });
          return;
        }
      } catch {}
      try {
        setVersion(
          (await (
            await fetch("/version.json", { cache: "no-store" })
          ).json()) as { commit: string; builtAt: string },
        );
      } catch {}
    })();
  }, []);
  return (
    <section className="settings-panel">
      <h2>Sobre o Farol</h2>
      <p>Aplicativo de gestão da AAA XXVI DE NOVEMBRO.</p>
      {version?.commit ? (
        <>
          <p>
            Commit: <code>{version.commit}</code>
          </p>
          <p>
            {version.publishedAt
              ? "Publicado em "
              : "Build local preparado em "}
            {new Date(version.publishedAt ?? version.builtAt!).toLocaleString(
              "pt-BR",
              { timeZone: "America/Sao_Paulo" },
            )}
            .
          </p>
        </>
      ) : (
        <p>
          Ambiente de desenvolvimento ou versão sem metadados de publicação.
        </p>
      )}
    </section>
  );
}
