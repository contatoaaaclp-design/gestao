import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { marineBoards } from "../shared/marine";
import { writeFile } from "node:fs/promises";
import { seed, demoMembers } from "../src/seed";
const screens = [
  "Pública",
  "Privacidade",
  "Quadro",
  "Visão geral",
  "Meu trabalho",
  "Calendário consolidado",
  "Caixa de entrada",
  "Configurações",
  "Conector Muse",
  "Dados e arquivos",
  "Módulos",
  "Sobre",
  "Financeiro",
  "Kanban",
  "Gantt",
  "Painel",
  "Carga de trabalho",
  "Documentos",
  "Detalhes do item",
];
for (const screen of screens)
  test(`sem violações graves ou críticas: ${screen}`, async ({
    page,
  }, info) => {
    if (screen === "Gantt") {
      const data = seed();
      await page.addInitScript(
        (data) => localStorage.setItem("gestao-demo-v1", JSON.stringify(data)),
        {
          ...data,
          members: demoMembers,
          items: data.items.map((item) => ({
            ...item,
            start: "2026-12-01",
            due: "2026-12-10",
          })),
        },
      );
    }
    if (screen === "Financeiro") {
      const board = marineBoards("2027-01-01").find((b) =>
        b.id.endsWith("-financeiro"),
      )!;
      await page.addInitScript(
        (board) =>
          localStorage.setItem(
            "gestao-demo-v1",
            JSON.stringify({
              boards: [board],
              items: [],
              members: [],
              teams: [],
            }),
          ),
        board,
      );
    }
    await page.goto(screen === "Pública" ? "/" : screen === "Privacidade" ? "/privacidade" : "/demo");
    if (screen === "Pública")
      await expect(
        page.getByRole("heading", { name: /Grandes ideias/ }),
      ).toBeVisible();
    else if (screen === "Privacidade")
      await expect(page.getByRole("heading", { name: "Política de privacidade", exact: true })).toBeVisible();
    else if (screen === "Financeiro")
      await expect(
        page.getByRole("heading", { name: "FINANCEIRO", exact: true }),
      ).toBeVisible();
    else {
      await expect(page.locator(".board-title h1")).toBeVisible();
      if (
        ["Conector Muse", "Dados e arquivos", "Módulos", "Sobre"].includes(
          screen,
        )
      ) {
        await page
          .getByRole("button", { name: "Configurações", exact: true })
          .click();
        await page.getByRole("button", { name: screen, exact: true }).click();
      } else if (screen === "Detalhes do item") {
        await page
          .getByRole("button", {
            name: "Definir objetivos do trimestre",
            exact: true,
          })
          .click();
        await expect(
          page.getByLabel("Nome do item", { exact: true }),
        ).toBeVisible();
      } else if (screen !== "Quadro")
        await page.getByRole("button", { name: screen, exact: true }).click();
      if (
        [
          "Kanban",
          "Gantt",
          "Painel",
          "Carga de trabalho",
          "Documentos",
        ].includes(screen)
      ) {
        const selector = {
          Kanban: ".kanban",
          Gantt: ".gantt",
          Painel: ".dashboard-stats",
          "Carga de trabalho": ".workload",
          Documentos: ".documents",
        }[screen];
        if (selector) await expect(page.locator(selector)).toBeVisible();
      }
    }
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const reportPath = info.outputPath("axe-result.json");
    await writeFile(reportPath, JSON.stringify(result, null, 2));
    await info.attach("axe-result.json", {
      path: reportPath,
      contentType: "application/json",
    });
    expect(
      result.violations
        .filter((violation) =>
          ["critical", "serious"].includes(violation.impact ?? ""),
        )
        .map((violation) => ({
          rule: violation.id,
          targets: violation.nodes.map((node) => node.target),
          help: violation.help,
        })),
    ).toEqual([]);
  });
