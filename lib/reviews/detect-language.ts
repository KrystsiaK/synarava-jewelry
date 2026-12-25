/**
 * Which language a buyer really wrote in. The form only knows the site language,
 * and people write Russian on the Portuguese page.
 *
 * ponytail: common words, no model or dependency. Unsure means null, never a guess.
 * A word listed for two languages is no evidence for either and is ignored.
 */
const WORDS: Record<string, string> = {
  en: "the and it my with very for this have has are love loved you beautiful bracelet necklace earrings that not thank thanks great they when",
  pt: "o os um uma não muito muita muitos é são com meu minha obrigada obrigado gostei adoro adorei colar pulseira brincos lindo linda bonito bonita em ao à mais isso ele ela já do da dos das",
  es: "el los las una y muy con mi es son gracias me encanta collar pulsera pendientes hermoso hermosa bonitos preciosa precioso calidad pero lo más del regalo",
  fr: "le les et est je très avec une des mon ma merci bijou collier boucles magnifique c'est j'ai ce cette pas pour qualité du suis",
  it: "il gli è di che sono molto con bellissimo bellissima bello bella braccialetto collana orecchini mio mia ho grazie per della questo questa",
  de: "der die das und ist sehr ich ein eine mit nicht schön schöne schönes armband kette ohrringe danke für mein meine habe auch",
  pl: "jest się nie bardzo i na z jestem że dziękuję ładna ładny piękna piękny bransoletka naszyjnik kolczyki polecam jak to mi mój moja",
  nl: "het een en ik heel zeer erg mooi mooie met niet dank bedankt armband ketting oorbellen mijn voor ook dit van",
};

const OWNERS = new Map<string, string | null>();
for (const [code, words] of Object.entries(WORDS)) {
  for (const word of words.split(" ")) OWNERS.set(word, OWNERS.has(word) ? null : code);
}

export function detectReviewLanguage(text: string): string | null {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const cyrillic = text.match(/\p{Script=Cyrillic}/gu)?.length ?? 0;
  if (cyrillic >= 3 && cyrillic > letters / 2) return /[іїєґ]/i.test(text) ? "uk" : "ru";

  const hits = new Map<string, number>();
  for (const word of text.toLowerCase().replaceAll("’", "'").match(/[\p{L}']+/gu) ?? []) {
    const code = OWNERS.get(word);
    if (code) hits.set(code, (hits.get(code) ?? 0) + 1);
  }
  const [best, second] = [...hits].sort((a, b) => b[1] - a[1]);
  if (!best || best[1] < 2 || best[1] < 2 * (second?.[1] ?? 0)) return null;
  return best[0];
}
