import type { Lang } from "./types";

/** Parses a Polish-style amount ("1 234,50") or an English-style one ("1,234.50") to grosze. Returns null when it is not a valid positive amount. */
export function parseAmount(input: string): number | null {
  const text = input.replace(/[\s\u00a0\u202f]/g, "").replace(/zł$/i, "").replace(/^\d{1,3}(?:,\d{3})+(?=\.)/, (whole) => whole.replaceAll(",", ""));
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const grosze = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return grosze > 0 ? grosze : null;
}

/** 123450 -> "1234,50" or "1234.50", for pre-filling inputs. */
export function amountToInput(grosze: number, lang: Lang): string {
  return `${Math.floor(grosze / 100)}${lang === "pl" ? "," : "."}${String(grosze % 100).padStart(2, "0")}`;
}

/** 123450 -> "1 234,50 zł" or "1,234.50 zł" */
export function formatAmount(grosze: number, lang: Lang): string {
  const abs = Math.abs(grosze);
  const [group, decimal] = lang === "pl" ? ["\u00a0", ","] : [",", "."];
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, group);
  const sign = grosze < 0 ? "\u2212" : "";
  return `${sign}${whole}${decimal}${String(abs % 100).padStart(2, "0")}\u00a0zł`;
}
