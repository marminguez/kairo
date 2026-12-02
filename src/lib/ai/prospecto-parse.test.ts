import { describe, expect, it } from "vitest";
import { pickCimaProspecto } from "./prospecto-parse";

// Comprueba la lógica de recorte de secciones sin red, con un HTML mínimo parecido al de CIMA.
describe("recorte del prospecto", () => {
  it("salta el índice y se queda con el cuerpo", async () => {
    const mod = await import("./prospecto-parse");
    const body = "x".repeat(600);
    const html = `<p>Contenido del prospecto</p><p>1. Qué es</p><p>2. Qué necesita saber antes de empezar</p><p>5. Conservación</p>
      <p>1. Qué es Sutent</p><p>2. Qué necesita saber antes de empezar a tomar Sutent</p><p>${body}</p><p>5. Conservación de Sutent</p><p>fin</p>`;
    const out = mod.relevantSections(mod.htmlToText(html));
    expect(out.startsWith("2. Qué necesita saber antes de empezar a tomar Sutent")).toBe(true);
    expect(out).toContain(body);
    expect(out).not.toContain("fin");
  });
});

describe("pickCimaProspecto", () => {
  const results = [
    { nregistro: "1", nombre: "LENVATINIB ACCORD 10 MG CAPSULAS DURAS EFG", comerc: false, docs: [{ tipo: 2, urlHtml: "https://x/1.html" }] },
    { nregistro: "2", nombre: "LENVIMA 10 MG CAPSULAS DURAS", comerc: true, docs: [{ tipo: 2, urlHtml: "https://x/2.html" }] },
    { nregistro: "3", nombre: "KISPLYX 10 MG CAPSULAS DURAS", comerc: false, docs: [{ tipo: 1, urlHtml: "https://x/ft.html" }, { tipo: 2, urlHtml: "https://x/3.html" }] },
    { nregistro: "4", nombre: "SIN PROSPECTO HTML", comerc: true, docs: [{ tipo: 2, url: "https://x/4.pdf" }] },
  ];
  it("prefiere la marca pedida", () => {
    expect(pickCimaProspecto(results, "Kisplyx")?.url).toBe("https://x/3.html");
  });
  it("si no hay marca, prefiere un medicamento comercializado", () => {
    expect(pickCimaProspecto(results)?.url).toBe("https://x/2.html");
  });
  it("devuelve null si no hay ningún prospecto en HTML", () => {
    expect(pickCimaProspecto([results[3]])).toBeNull();
  });
});
