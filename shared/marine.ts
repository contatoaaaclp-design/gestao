import {
  type Board,
  type Member,
  type Item,
  localDate,
  overdue,
} from "./model";
export const departments = [
  "Mesa",
  "Esportes",
  "Eventos",
  "Marketing",
  "Sociocultural",
  "Produtos",
] as const;
export const marine = {
  name: "AAA XXVI DE NOVEMBRO (AAACLP)",
  management: "Gestão Marine 2027",
  start: "2027-01-01",
  end: "2027-12-31",
  timezone: "America/Sao_Paulo",
  currency: "BRL",
  location: "São Vicente/SP",
  legal:
    "Associação atlética acadêmica da UNESP Litoral Paulista, pessoa jurídica própria. Não é órgão da UNESP.",
  instagram: "@aaa_clp",
  officers: [
    ["Presidente", "Vinícius Martins dos Santos"],
    ["Vice-presidente", "Raphael Porto Camboa"],
    ["Secretária Administrativa", "Júlia Costa Arci"],
    [
      "Diretora Financeira / Tesoureira Central",
      "Maria Isabella de Vasconcellos Vieira",
    ],
  ],
};
export const departmentAccounts = [
  {
    department: "Mesa",
    email: "contato.aaaclp@gmail.com",
    teamId: "mesa",
    role: "admin" as const,
  },
  {
    department: "Esportes",
    email: "esportes.aaaclp@gmail.com",
    teamId: "dir-esportes",
    role: "member" as const,
  },
  {
    department: "Eventos",
    email: "eventos.aaaclp@gmail.com",
    teamId: "dir-eventos",
    role: "member" as const,
  },
  {
    department: "Marketing",
    email: "social.aaaclp@gmail.com",
    teamId: "dir-marketing",
    role: "member" as const,
  },
  {
    department: "Sociocultural",
    email: "socio.aaaclp@gmail.com",
    teamId: "dir-sociocultural",
    role: "member" as const,
  },
  {
    department: "Produtos",
    email: "produtos.aaaclp@gmail.com",
    teamId: "dir-produtos",
    role: "member" as const,
  },
] as const;
export function marineBoards(timestamp: string): Board[] {
  const specs = [
    ["semestre-1", "PRIMEIRO SEMESTRE 2027"],
    ["semestre-2", "SEGUNDO SEMESTRE 2027"],
    ["copa-unesp", "COPA UNESP 2027 — SÃO VICENTE"],
    ["inter", "INTER 2027"],
    ["atas", "ATAS E REUNIÕES 2027"],
    ["marketing-instagram", "MARKETING E INSTAGRAM 2027"],
    ["financeiro", "FINANCEIRO"],
    ...departmentAccounts
      .slice(1)
      .map((a) => [a.teamId, a.department.toLocaleUpperCase("pt-BR")]),
  ];
  return specs.map(([key, name]) => {
    const account = departmentAccounts.find((a) => a.teamId === key);
    return {
      id: `marine-2027-${key}`,
      name,
      module: "work",
      color: "#2F9BB0",
      description:
        key === "copa-unesp"
          ? "Copa UNESP · 04 a 07/09/2027 · São Vicente/SP"
          : key === "financeiro"
            ? "Valores, saldos e transações exclusivos da mesa."
            : "Demandas reais da Gestão Marine 2027. Responsável e prazo somente quando definidos.",
      workspace: marine.management,
      folder: account
        ? "Diretorias"
        : key === "financeiro"
          ? "Mesa · restrito"
          : "Compartilhados",
      accessPolicy:
        key === "financeiro" ? "mesa" : account ? "department" : "shared",
      ...(account ? { department: account.department } : {}),
      visibility: key === "financeiro" || account ? "private" : "team",
      memberIds: [],
      teamIds: account ? [account.teamId] : [],
      groups: account
        ? [
            "Esta semana",
            "Próximos passos",
            "Aguardando terceiros",
            "Concluídos",
          ]
        : key === "atas"
          ? ["Reuniões", "Encaminhamentos"]
          : ["Em aberto", "Em andamento", "Concluídos"],
      columns: [
        { id: "notes", name: "Notas", type: "text" },
        {
          id: "link",
          name: key === "atas" ? "Ata no Drive" : "Link",
          type: "link",
        },
      ],
      ...(key === "copa-unesp"
        ? {
            eventStart: "2027-09-04",
            eventEnd: "2027-09-07",
            dateNote: "Data confirmada · São Vicente/SP",
          }
        : { dateNote: "data a confirmar" }),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  });
}
export function needsAttention(
  item: Item,
  today = localDate(),
  stoppedDays = 7,
) {
  if (item.deleted || item.archived || item.status === "Feito") return false;
  return (
    overdue(item, today) ||
    item.status === "Bloqueado" ||
    (item.status === "Parado" &&
      Date.parse(today + "T12:00:00-03:00") - Date.parse(item.updatedAt) >=
        stoppedDays * 86400000)
  );
}
export type ItemTemplate = {
  recurrence?: import("./recurrence").Recurrence;
  id: string;
  boardId: string;
  name: string;
  department: string;
  description: string;
  priority: Item["priority"];
  values: Item["values"];
  updatedAt: string;
};
