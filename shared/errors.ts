export const databaseQuotaMessage = "O limite de uso do banco foi atingido. Aguarde a liberação da cota para acessar ou salvar os dados. Atualizar a página repetidamente não resolve esse limite.";

export function dataErrorMessage(error: unknown, fallback: string): string {
  const detail = error as { code?: string; message?: string } | null;
  return detail?.code === "resource-exhausted" || detail?.code === "firestore/resource-exhausted" || detail?.message === databaseQuotaMessage
    ? databaseQuotaMessage
    : fallback;
}
