export const emailCategories = {
  proposal: "Propostas aguardando confirmação",
  deadline: "Vencimentos",
  assignment: "Demandas atribuídas",
  weekly: "Resumo semanal da mesa",
  meeting: "Encaminhamentos de atas",
} as const;
export type EmailCategory = keyof typeof emailCategories;
export type EmailPreferences = Record<EmailCategory, boolean>;
export const defaultEmailPreferences: EmailPreferences = {
  proposal: true, deadline: true, assignment: false, weekly: false, meeting: false,
};
