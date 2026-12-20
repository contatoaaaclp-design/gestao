import { describe, it, expect } from "vitest";
import {
  localDate,
  museItemInput,
  formula,
  parseCsv,
  csv,
  dependsOnCycle,
  criticalPath,
  newItem,
  overdue,
  canAccess,
  type Board,
} from "../shared/model";
describe("fórmulas sem execução de código", () => {
  it("o Muse não pode propor exclusões ou alterações fora do escopo", () => {
    expect(museItemInput.partial().safeParse({ values:{notes:"Nota",link:"https://drive.google.com/"} }).success).toBe(true);
    expect(museItemInput.partial().safeParse({ values:{saldo:100} }).success).toBe(false);
    expect(museItemInput.partial().safeParse({ deleted: true }).success).toBe(
      false,
    );
    expect(museItemInput.partial().safeParse({ archived: true }).success).toBe(
      false,
    );
    expect(
      museItemInput.partial().safeParse({ status: "Feito" }).success,
    ).toBe(true);
  });
  it("calcula decimais sem zero à esquerda", () => {
    expect(formula(".5 + 1.5", {})).toBe(2);
    expect(formula(". + 1", {})).toBeNull();
  });
  it("respeita precedência, referências e sinais", () => {
    expect(formula("({price} - 5) * 2 + -3", { price: 15 })).toBe(17);
  });
  it("recusa expressões executáveis e resultados inválidos", () => {
    expect(formula("globalThis.alert(1)", {})).toBeNull();
    expect(formula("1 / 0", {})).toBeNull();
    expect(formula("1 +", {})).toBeNull();
  });
});
it("considera o dia em São Paulo ao cruzar a meia-noite UTC", () => {
  expect(localDate(new Date("2026-12-21T01:00:00Z"))).toBe("2026-12-20");
});
describe("CSV", () => {
  it("preserva aspas, vírgulas, acentos e quebras de linha", () => {
    const input = [
      ["Nome", "Descrição"],
      ["Olá, equipe", 'Texto "citado"\ncom nova linha'],
    ];
    expect(parseCsv(csv(input))).toEqual(input);
  });
  it("protege células exportadas de interpretação como fórmulas", () => {
    expect(parseCsv(csv([["=1+1", "@SUM(A1)"]]))).toEqual([
      ["'=1+1", "'@SUM(A1)"],
    ]);
  });
  it("recusa documento com aspas incompletas", () =>
    expect(() => parseCsv('"não termina')).toThrow());
});
describe("dependências e Gantt", () => {
  const a = {
    ...newItem("b", "A"),
    id: "a",
    start: "2026-12-01",
    due: "2026-12-02",
  };
  const b = {
    ...newItem("b", "B"),
    id: "b",
    start: "2026-12-03",
    due: "2026-12-05",
    dependencies: ["a"],
  };
  const c = {
    ...newItem("b", "C"),
    id: "c",
    start: "2026-12-01",
    due: "2026-12-03",
  };
  it("detecta ciclos indiretos e referência ao próprio item", () => {
    expect(dependsOnCycle([a, b], "a", ["b"])).toBe(true);
    expect(dependsOnCycle([a, b], "a", ["a"])).toBe(true);
    expect(dependsOnCycle([a, b], "b", ["a"])).toBe(false);
  });
  it("calcula o caminho mais longo por duração", () =>
    expect(criticalPath([a, b, c])).toEqual(["a", "b"]));
  it("não considera atrasadas tarefas concluídas ou arquivadas", () => {
    expect(overdue({ ...a, due: "2026-01-01" }, "2026-12-01")).toBe(true);
    expect(
      overdue({ ...a, due: "2026-01-01", status: "Feito" }, "2026-12-01"),
    ).toBe(false);
    expect(
      overdue({ ...a, due: "2026-01-01", archived: true }, "2026-12-01"),
    ).toBe(false);
  });
});
describe("visibilidade", () => {
  const board = { visibility: "private", memberIds: ["ana"] } as Board;
  it("restringe quadros privados", () => {
    expect(canAccess(board, "ana", "member")).toBe(true);
    expect(canAccess(board, "bruno", "member")).toBe(false);
    expect(canAccess(board, "admin", "admin")).toBe(true);
  });
});
