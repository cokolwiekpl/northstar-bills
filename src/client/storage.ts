/** Everything here is a convenience for this browser only; the app works without it. */
export interface RecentBill {
  id: string;
  name: string;
}

export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or storage disabled.
  }
}

export const recentBills = () => read<RecentBill[]>("recent", []);
export const forgetBill = (id: string) => write("recent", recentBills().filter((b) => b.id !== id));
export const rememberBill = (bill: RecentBill) =>
  write("recent", [{ id: bill.id, name: bill.name }, ...recentBills().filter((b) => b.id !== bill.id)].slice(0, 20));

/** Person id, "" when the user chose not to say, null when they have not been asked yet. */
export const loadMe = (billId: string) => read<string | null>(`me:${billId}`, null);
export const saveMe = (billId: string, personId: string) => write(`me:${billId}`, personId);
