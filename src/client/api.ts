import type { Bill, ErrorCode } from "../shared/types";
import { t } from "./i18n";

export class RequestError extends Error {
  constructor(
    /** 0 when the server could not be reached. */
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request(method: string, path: string, body?: unknown): Promise<Bill | null> {
  let res: Response;
  try {
    res = await fetch(`/api/bills${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new RequestError(0, t.noConnection);
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const message = t.errors[data?.error as ErrorCode] ?? t.errors.server;
    throw new RequestError(res.status || 500, message(String(data?.detail ?? "")));
  }
  return data as Bill;
}

export interface ExpenseInput {
  title: string;
  amount: number;
  payerId: string;
  participants: string[];
}

const change = async (method: string, path: string, body?: unknown) => (await request(method, path, body))!;

export const api = {
  create: (name: string, people: string[]) => change("POST", "", { name, people }),
  /** Returns null when the bill is still at `version`. */
  load: (id: string, version?: number) => request("GET", `/${id}${version ? `?v=${version}` : ""}`),
  rename: (id: string, name: string) => change("PATCH", `/${id}`, { name }),
  addPerson: (id: string, name: string) => change("POST", `/${id}/people`, { name }),
  renamePerson: (id: string, personId: string, name: string) => change("PATCH", `/${id}/people/${personId}`, { name }),
  removePerson: (id: string, personId: string) => change("DELETE", `/${id}/people/${personId}`),
  addExpense: (id: string, e: ExpenseInput) => change("POST", `/${id}/expenses`, e),
  editExpense: (id: string, expenseId: string, e: ExpenseInput) => change("PUT", `/${id}/expenses/${expenseId}`, e),
  removeExpense: (id: string, expenseId: string) => change("DELETE", `/${id}/expenses/${expenseId}`),
  restoreExpense: (id: string, expenseId: string) => change("POST", `/${id}/expenses/${expenseId}/restore`),
  addTransfer: (id: string, version: number, from: string, to: string, amount: number) =>
    change("POST", `/${id}/expenses`, { kind: "transfer", payerId: from, participants: [to], amount, version }),
};
