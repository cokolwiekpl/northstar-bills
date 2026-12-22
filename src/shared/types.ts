export type Lang = "pl" | "en";

/** The API answers with codes; the client turns them into text in the user's language. */
export type ErrorCode =
  | "invalid"
  | "empty"
  | "too_long"
  | "amount"
  | "payer"
  | "participants"
  | "person_gone"
  | "expense_gone"
  | "not_found"
  | "two_people"
  | "max_people"
  | "max_expenses"
  | "duplicate_name"
  | "has_expenses"
  | "changed"
  | "rate_limit"
  | "server";

export interface Person {
  id: string;
  name: string;
}

export interface Expense {
  id: string;
  /** "transfer" is a repayment: payerId sent the money to participants[0]. */
  kind: "expense" | "transfer";
  title: string;
  /** Cents, always an integer. The app does not know the currency. */
  amount: number;
  payerId: string;
  participants: string[];
  createdAt: number;
}

export interface Bill {
  id: string;
  name: string;
  version: number;
  createdAt: number;
  people: Person[];
  expenses: Expense[];
  deletedExpenses: Expense[];
}

export const LIMITS = {
  people: 50,
  expenses: 500,
  billName: 80,
  personName: 40,
  title: 100,
  /** 1 000 000.00 in cents. */
  amount: 100_000_000,
  /** Counted from creation; editing a bill does not extend it. */
  retentionDays: 30,
} as const;
