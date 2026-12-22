import type { Lang } from "./types";

/** Parses a Polish-style amount ("1 234,50") or an English-style one ("1,234.50") to cents. Returns null when it is not a valid positive amount. */
export function parseAmount(input: string): number | null {
  const text = input.replace(/[\s\u00a0\u202f]/g, "").replace(/^\p{Sc}|\p{Sc}$/gu, "").replace(/^\d{1,3}(?:,\d{3})+(?=\.)/, (whole) => whole.replaceAll(",", ""));
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 ? cents : null;
}

/** 123450 -> "1234,50" or "1234.50", for pre-filling inputs. */
export function amountToInput(cents: number, lang: Lang): string {
  return `${Math.floor(cents / 100)}${lang === "pl" ? "," : "."}${String(cents % 100).padStart(2, "0")}`;
}

/** 123450 -> "1 234,50" or "1,234.50" */
export function formatAmount(cents: number, lang: Lang): string {
  const abs = Math.abs(cents);
  const [group, decimal] = lang === "pl" ? ["\u00a0", ","] : [",", "."];
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, group);
  const sign = cents < 0 ? "\u2212" : "";
  return `${sign}${whole}${decimal}${String(abs % 100).padStart(2, "0")}`;
}
