import { describe, expect, it } from "vitest";
import { amountToInput, formatAmount, parseAmount } from "../src/shared/money";
import { computeBalances, settle, splitEqually, type Transfer } from "../src/shared/settle";
import type { Expense } from "../src/shared/types";

const people = ["a", "b", "c", "d"].map((id) => ({ id, name: id }));
let n = 0;
const expense = (payerId: string, amount: number, participants: string[], kind: Expense["kind"] = "expense"): Expense => ({
  id: `e${n++}`, kind, title: "", amount, payerId, participants, createdAt: 0,
});

function applied(balances: Map<string, number>, transfers: Transfer[]) {
  const left = new Map(balances);
  for (const t of transfers) {
    expect(t.amount).toBeGreaterThan(0);
    left.set(t.from, left.get(t.from)! + t.amount);
    left.set(t.to, left.get(t.to)! - t.amount);
  }
  return [...left.values()];
}

/** Independent brute force: the smallest number of transfers, by trying every debtor-creditor pairing. */
function bruteForce(values: number[]): number {
  const i = values.findIndex((v) => v !== 0);
  if (i === -1) return 0;
  let best = Infinity;
  for (let j = i + 1; j < values.length; j++) {
    if (values[i]! * values[j]! >= 0) continue;
    const next = [...values];
    next[j]! += next[i]!;
    next[i] = 0;
    best = Math.min(best, 1 + bruteForce(next));
  }
  return best;
}

function random(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

function randomBalances(count: number, range: number, rnd: () => number) {
  const values = Array.from({ length: count - 1 }, () => Math.floor(rnd() * (2 * range + 1)) - range);
  values.push(-values.reduce((s, v) => s + v, 0));
  return new Map(values.map((v, i) => [`p${String(i).padStart(2, "0")}`, v]));
}

describe("splitEqually", () => {
  it("never loses a grosz", () => {
    for (let amount = 1; amount < 200; amount++) {
      for (let k = 1; k <= 7; k++) {
        const shares = [...splitEqually(amount, Array.from({ length: k }, (_, i) => `p${i}`), `s${amount}`).values()];
        expect(shares.reduce((s, v) => s + v, 0)).toBe(amount);
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("computeBalances", () => {
  it("only charges participants", () => {
    const b = computeBalances(people, [expense("a", 9000, ["a", "b", "c"])]);
    expect(Object.fromEntries(b)).toEqual({ a: 6000, b: -3000, c: -3000, d: 0 });
  });
  it("lets someone pay for others without taking part", () => {
    expect(Object.fromEntries(computeBalances(people, [expense("a", 1000, ["b"])]))).toEqual({ a: 1000, b: -1000, c: 0, d: 0 });
  });
  it("a transfer cancels the debt", () => {
    const b = computeBalances(people, [expense("a", 1000, ["a", "b"]), expense("b", 500, ["a"], "transfer")]);
    expect([...b.values()].every((v) => v === 0)).toBe(true);
  });
  it("does not depend on participant order", () => {
    const e = expense("a", 1000, ["a", "b", "c"]);
    expect(computeBalances(people, [e])).toEqual(computeBalances(people, [{ ...e, participants: ["c", "a", "b"] }]));
  });
});

describe("settle", () => {
  it("returns nothing when everyone is even", () => {
    expect(settle(new Map([["a", 0], ["b", 0]]))).toEqual([]);
  });
  it("beats plain greedy when subgroups cancel out", () => {
    // Greedy pairs 6 with -5 first and ends up needing 4 transfers.
    const b = new Map([["a", 6], ["b", 5], ["c", -5], ["d", -3], ["e", -3]]);
    const t = settle(b);
    expect(t).toHaveLength(3);
    expect(applied(b, t).every((v) => v === 0)).toBe(true);
  });
  it("matches brute force on random groups", () => {
    const rnd = random(42);
    for (let i = 0; i < 400; i++) {
      const b = randomBalances(2 + Math.floor(rnd() * 6), 6, rnd);
      const t = settle(b);
      expect(applied(b, t).every((v) => v === 0)).toBe(true);
      expect(t.length).toBe(bruteForce([...b.values()]));
    }
  });
  it("settles large groups quickly with at most n - 1 transfers", () => {
    const rnd = random(7);
    for (const count of [16, 17, 50]) {
      const b = randomBalances(count, 100_000, rnd);
      const start = performance.now();
      const t = settle(b);
      expect(performance.now() - start).toBeLessThan(1000);
      expect(t.length).toBeLessThan(count);
      expect(applied(b, t).every((v) => v === 0)).toBe(true);
    }
  });
});

describe("money", () => {
  it("parses Polish amounts", () => {
    expect(parseAmount("12,5")).toBe(1250);
    expect(parseAmount("1 234.56 zł")).toBe(123456);
    expect(parseAmount("0,29")).toBe(29);
    expect(parseAmount("1,234.50")).toBe(123450);
    expect(parseAmount("1,234,567.89")).toBe(123456789);
    for (const bad of ["", "0", "-5", "1,234", "abc", "1e5"]) expect(parseAmount(bad)).toBeNull();
  });
  it("formats", () => {
    expect(formatAmount(-123405, "pl")).toBe("\u22121\u00a0234,05\u00a0zł");
    expect(formatAmount(123456789, "en")).toBe("1,234,567.89\u00a0zł");
    for (const lang of ["pl", "en"] as const) expect(parseAmount(amountToInput(123405, lang))).toBe(123405);
  });
});
