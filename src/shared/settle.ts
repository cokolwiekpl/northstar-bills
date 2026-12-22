import type { Expense, Person } from "./types";

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

interface Entry {
  id: string;
  amount: number;
}

/** Above this many unsettled people the exact search (2^n states) gets too slow for a phone. */
export const EXACT_LIMIT = 16;

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Splits an amount equally. Leftover grosze go to consecutive people starting at a position derived
 * from `seed`, so every device computes the same split and the same person is not always charged extra.
 */
export function splitEqually(amount: number, ids: readonly string[], seed: string): Map<string, number> {
  const base = Math.floor(amount / ids.length);
  const rest = amount % ids.length;
  const start = hash(seed) % ids.length;
  return new Map(
    ids.map((id, i) => [id, base + ((i - start + ids.length) % ids.length < rest ? 1 : 0)]),
  );
}

/** How much of the expense falls on each participant. */
export function expenseShares(e: Expense): Map<string, number> {
  // Sorted, so the split does not depend on the order in which boxes were ticked.
  return splitEqually(e.amount, [...e.participants].sort(), e.id);
}

/** What each person paid minus what falls on them. Positive: they should get money back. */
export function computeBalances(people: readonly Person[], expenses: readonly Expense[]): Map<string, number> {
  const balances = new Map(people.map((p) => [p.id, 0]));
  const add = (id: string, amount: number) => balances.set(id, (balances.get(id) ?? 0) + amount);
  for (const e of expenses) {
    if (e.participants.length === 0) continue;
    add(e.payerId, e.amount);
    for (const [id, share] of expenseShares(e)) add(id, -share);
  }
  return balances;
}

/** Largest debtor pays largest creditor. Uses at most entries.length - 1 transfers. */
function settleGreedily(entries: readonly Entry[]): Transfer[] {
  const left = entries.map((e) => ({ ...e }));
  const transfers: Transfer[] = [];
  for (;;) {
    let debtor = left[0];
    let creditor = left[0];
    for (const e of left) {
      if (e.amount < debtor!.amount) debtor = e;
      if (e.amount > creditor!.amount) creditor = e;
    }
    if (!debtor || !creditor || debtor.amount >= 0 || creditor.amount <= 0) return transfers;
    const amount = Math.min(-debtor.amount, creditor.amount);
    transfers.push({ from: debtor.id, to: creditor.id, amount });
    debtor.amount += amount;
    creditor.amount -= amount;
  }
}

/**
 * Partitions people into the largest possible number of groups that each sum to zero.
 * A group of k people needs k - 1 transfers, so more groups means fewer transfers.
 */
function zeroSumGroups(entries: readonly Entry[]): Entry[][] {
  const n = entries.length;
  const size = 1 << n;
  const sums = new Float64Array(size);
  const best = new Uint8Array(size);
  const last = new Uint8Array(size);
  for (let mask = 1; mask < size; mask++) {
    const low = 31 - Math.clz32(mask & -mask);
    sums[mask] = sums[mask & (mask - 1)]! + entries[low]!.amount;
    let top = -1;
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue;
      const value = best[mask ^ (1 << i)]!;
      if (value > top) {
        top = value;
        last[mask] = i;
      }
    }
    best[mask] = top + (sums[mask] === 0 ? 1 : 0);
  }

  const groups: Entry[][] = [];
  let group: Entry[] = [];
  for (let mask = size - 1; mask > 0; mask ^= 1 << last[mask]!) {
    if (sums[mask] === 0 && group.length > 0) {
      groups.push(group);
      group = [];
    }
    group.push(entries[last[mask]!]!);
  }
  if (group.length > 0) groups.push(group);
  return groups;
}

/** Settles people whose balances cancel out exactly, and returns whoever is left. */
function matchOppositePairs(entries: readonly Entry[]): { transfers: Transfer[]; rest: Entry[] } {
  const rest: Entry[] = [];
  const transfers: Transfer[] = [];
  for (const e of entries) {
    const i = rest.findIndex((r) => r.amount === -e.amount);
    if (i === -1) {
      rest.push(e);
      continue;
    }
    const other = rest.splice(i, 1)[0]!;
    const [from, to] = e.amount < 0 ? [e, other] : [other, e];
    transfers.push({ from: from.id, to: to.id, amount: to.amount });
  }
  return { transfers, rest };
}

/** Transfers that bring all balances to zero; the fewest possible for up to EXACT_LIMIT unsettled people. */
export function settle(balances: ReadonlyMap<string, number>): Transfer[] {
  let entries: Entry[] = [...balances]
    .map(([id, amount]) => ({ id, amount }))
    .filter((e) => e.amount !== 0)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const transfers: Transfer[] = [];
  if (entries.length > EXACT_LIMIT) {
    const matched = matchOppositePairs(entries);
    transfers.push(...matched.transfers);
    entries = matched.rest;
  }
  if (entries.length > EXACT_LIMIT) transfers.push(...settleGreedily(entries));
  else if (entries.length > 0) for (const g of zeroSumGroups(entries)) transfers.push(...settleGreedily(g));
  return transfers.sort((a, b) => b.amount - a.amount);
}
