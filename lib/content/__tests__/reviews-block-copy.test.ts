import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import es from "@/messages/es.json";
import fr from "@/messages/fr.json";
import itMessages from "@/messages/it.json";
import pt from "@/messages/pt.json";
import ru from "@/messages/ru.json";
import { STOREFRONT_COPY_GROUPS } from "@/lib/content/storefront-copy-fields";

describe("reviews block copy", () => {
  it("ships the approved label and heading in English, Portuguese and Russian", () => {
    const lines = [en, pt, ru].map(({ wornByYou: copy }) => [copy.eyebrow, copy.title, copy.titleAccent]);
    expect(lines).toEqual([
      ["Reviews", "What customers", "are saying"],
      ["Avaliações", "O que dizem", "os clientes"],
      ["Отзывы", "Что говорят", "покупатели"],
    ]);
  });

  it("ships the plain reviews heading in Spanish, French and Italian", () => {
    const lines = [es, fr, itMessages].map(({ wornByYou: copy }) => [copy.eyebrow, copy.title, copy.titleAccent]);
    expect(lines).toEqual([
      ["Reseñas", "Lo que dicen", "los clientes"],
      ["Avis", "Ce que disent", "les clients"],
      ["Recensioni", "Cosa dicono", "i clienti"],
    ]);
  });

  it("lets the admin edit all three lines", () => {
    const group = STOREFRONT_COPY_GROUPS.find((item) => item.id === "reviews-block");
    expect(group?.fields.map((field) => field.key)).toEqual([
      "wornByYou.eyebrow",
      "wornByYou.title",
      "wornByYou.titleAccent",
    ]);
  });
});
