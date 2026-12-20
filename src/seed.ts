import { type Board, type Item, type Member, newItem } from "../shared/model";
export const demoMembers: Member[] = [
  {
    id: "demo",
    email: "ana@exemplo.local",
    name: "Ana Martins",
    role: "admin",
    active: true,
    capacity: 40,
  },
  {
    id: "bruno",
    email: "bruno@exemplo.local",
    name: "Bruno Costa",
    role: "member",
    active: true,
    capacity: 40,
  },
  {
    id: "carla",
    email: "carla@exemplo.local",
    name: "Carla Silva",
    role: "member",
    active: true,
    capacity: 32,
  },
];
export function seed() {
  const now = new Date().toISOString();
  const board = (
    id: string,
    name: string,
    module: Board["module"],
    color: string,
    description: string,
    groups: string[],
    columns: Board["columns"] = [],
  ): Board => ({
    id,
    name,
    module,
    color,
    description,
    workspace: "Operações",
    groups,
    columns,
    visibility: "team",
    memberIds: [],
    createdAt: now,
    updatedAt: now,
  });
  const boards: Board[] = [
    board(
      "projetos",
      "Planejamento da equipe",
      "work",
      "#7464ed",
      "Transforme boas ideias em entregas. Organize as prioridades e acompanhe cada avanço.",
      ["Esta semana", "Próximos passos", "Concluídos"],
    ),
    board(
      "comercial",
      "Pipeline comercial",
      "crm",
      "#00a882",
      "Relacionamentos que viram oportunidades. Acompanhe cada etapa da venda.",
      ["Novos leads", "Qualificação", "Proposta", "Negociação", "Ganhos"],
      [
        { id: "empresa", name: "Empresa", type: "text" },
        { id: "valor", name: "Valor (R$)", type: "number" },
        { id: "chance", name: "Probabilidade (%)", type: "number" },
      ],
    ),
    board(
      "produto",
      "Desenvolvimento do produto",
      "dev",
      "#4585ed",
      "Da ideia à próxima versão. Conecte o backlog ao trabalho da equipe.",
      ["Backlog", "Sprint atual", "Releases"],
    ),
    board(
      "suporte",
      "Central de atendimento",
      "service",
      "#e98b52",
      "Toda solicitação merece atenção. Resolva, acompanhe e aprenda.",
      ["Novos tickets", "Em atendimento", "Resolvidos"],
    ),
  ];
  const definitions: [
    string,
    string,
    string,
    Item["status"],
    string,
    number,
  ][] = [
    [
      "projetos",
      "Definir objetivos do trimestre",
      "Esta semana",
      "Concluído",
      "demo",
      3,
    ],
    [
      "projetos",
      "Preparar apresentação do projeto",
      "Esta semana",
      "Em andamento",
      "bruno",
      6,
    ],
    [
      "projetos",
      "Revisar identidade visual",
      "Esta semana",
      "Em revisão",
      "carla",
      4,
    ],
    [
      "projetos",
      "Organizar cronograma de entregas",
      "Esta semana",
      "Em andamento",
      "demo",
      5,
    ],
    [
      "projetos",
      "Mapear processos internos",
      "Próximos passos",
      "Não iniciado",
      "bruno",
      8,
    ],
    [
      "projetos",
      "Publicar manual da equipe",
      "Próximos passos",
      "Não iniciado",
      "carla",
      4,
    ],
    [
      "projetos",
      "Validar orçamento com a diretoria",
      "Próximos passos",
      "Bloqueado",
      "demo",
      2,
    ],
    [
      "comercial",
      "Reunião de diagnóstico — Horizonte",
      "Qualificação",
      "Em andamento",
      "demo",
      2,
    ],
    [
      "comercial",
      "Proposta de consultoria — Aurora",
      "Proposta",
      "Em revisão",
      "bruno",
      3,
    ],
    [
      "comercial",
      "Novo contato — Estúdio Norte",
      "Novos leads",
      "Não iniciado",
      "carla",
      1,
    ],
    [
      "produto",
      "Construir fluxo de autenticação",
      "Sprint atual",
      "Em andamento",
      "bruno",
      8,
    ],
    [
      "produto",
      "Revisar experiência no celular",
      "Sprint atual",
      "Em revisão",
      "carla",
      5,
    ],
    [
      "produto",
      "Planejar próxima versão",
      "Backlog",
      "Não iniciado",
      "demo",
      3,
    ],
    [
      "suporte",
      "Dúvida sobre acesso ao painel",
      "Novos tickets",
      "Não iniciado",
      "carla",
      1,
    ],
    [
      "suporte",
      "Ajustar permissão do projeto",
      "Em atendimento",
      "Em andamento",
      "bruno",
      2,
    ],
  ];
  const items: Item[] = definitions.map(
    ([boardId, name, group, status, owner, estimate], n) => {
      const item = newItem(boardId, name, group);
      const due = new Date();
      due.setDate(due.getDate() + (n % 9) - 2);
      return {
        ...item,
        id: `sample-${n}`,
        status,
        owner,
        estimate,
        due: due.toISOString().slice(0, 10),
        priority: (n % 4 === 0
          ? "Alta"
          : n % 3 === 0
            ? "Baixa"
            : "Média") as Item["priority"],
        values:
          boardId === "comercial"
            ? {
                empresa: ["Horizonte", "Aurora", "Estúdio Norte"][n - 7],
                valor: [12000, 8500, 18000][n - 7],
                chance: [40, 70, 20][n - 7],
              }
            : ({} as Item["values"]),
        sprint: boardId === "produto" ? "Sprint 01" : "",
        kind: boardId === "produto" ? "História" : "",
        slaHours: boardId === "suporte" ? 24 : undefined,
      };
    },
  );
  return { boards, items };
}
