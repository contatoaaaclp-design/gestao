import { useEffect, useState } from "react";
import { useData } from "./data";
import { type Module, modules } from "../shared/model";
import { act } from "./ui";
const labels: Record<Module, string> = {
  work: "Gestão do trabalho",
  crm: "CRM e vendas",
  dev: "Desenvolvimento",
  service: "Atendimento / tickets",
};
const eventName = "farol-navigation-changed";
export function useNavigationModules() {
  const { api, demo } = useData();
  const [enabled, setEnabled] = useState<Module[]>(
      demo ? [...modules] : ["work"],
    ),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let disposed = false;
    const load = async () => {
      try {
        const result = demo
          ? {
              enabledModules: JSON.parse(
                localStorage.getItem("farol-enabled-modules") ??
                  JSON.stringify(modules),
              ),
            }
          : await api<{ enabledModules: Module[] }>("/organization/navigation");
        if (!disposed) {
          setEnabled(
            modules.filter((module) => result.enabledModules.includes(module)),
          );
          setLoaded(true);
          setError("");
        }
      } catch {
        if (!disposed)
          setError("Não foi possível carregar a configuração de módulos.");
      }
    };
    void load();
    window.addEventListener(eventName, load);
    return () => {
      disposed = true;
      window.removeEventListener(eventName, load);
    };
  }, [demo]);
  async function save(values: Module[]) {
    if (demo)
      localStorage.setItem("farol-enabled-modules", JSON.stringify(values));
    else
      await api("/organization/navigation", {
        method: "PUT",
        body: JSON.stringify({ enabledModules: values }),
      });
    setEnabled(values);
    window.dispatchEvent(new Event(eventName));
  }
  return { enabled, save, loaded, error };
}
export function NavigationSettings() {
  const { member } = useData(),
    { enabled, save, loaded, error } = useNavigationModules();
  if (member?.role !== "admin") return null;
  return (
    <section className="settings-panel">
      <h2>Módulos na navegação</h2>
      <p>
        A Atlética usa Gestão do trabalho por padrão. Ative os demais módulos
        somente quando necessário.
      </p>
      {error && <p role="alert">{error}</p>}
      {modules.map((module) => (
        <label className="check-label" key={module}>
          <input
            type="checkbox"
            disabled={module === "work" || !loaded}
            checked={enabled.includes(module)}
            onChange={(e) =>
              act(
                () =>
                  save(
                    e.target.checked
                      ? [...enabled, module]
                      : enabled.filter((value) => value !== module),
                  ),
                "Navegação atualizada.",
              )
            }
          />
          {labels[module]}
        </label>
      ))}
    </section>
  );
}
