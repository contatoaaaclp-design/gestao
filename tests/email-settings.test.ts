import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ demo: false }));
vi.mock("../src/data", () => ({
  useData: () => ({
    api: vi.fn(),
    demo: state.demo,
    member: { role: "admin" },
  }),
}));

import { EmailSettings, emailStatusMessage } from "../src/EmailSettings";

it("mostra estado neutro antes da resposta e evita falso aviso de configuração pendente", () => {
  state.demo = false;
  const html = renderToStaticMarkup(createElement(EmailSettings));
  expect(html).toContain("Verificando configuração…");
  expect(html).not.toContain("E-mail aguarda configuração institucional");
  expect(html).toContain('role="status"');
  expect(html).toContain("<fieldset disabled=\"\"");
  expect(html).toContain("Enviar e-mail de teste");
});

it("retorna mensagens adequadas para cada estado de carregamento", () => {
  expect(emailStatusMessage(true, "ready", false)).toBe("Demonstração: nenhum e-mail será enviado.");
  expect(emailStatusMessage(false, "loading", false)).toBe("Verificando configuração…");
  expect(emailStatusMessage(false, "error", false)).toBe("Não foi possível verificar a configuração de e-mail agora.");
  expect(emailStatusMessage(false, "ready", true)).toBe("E-mail configurado.");
  expect(emailStatusMessage(false, "ready", false)).toBe("E-mail aguarda configuração institucional do Resend e do domínio.");
});
