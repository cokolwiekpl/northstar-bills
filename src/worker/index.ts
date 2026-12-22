import { LIMITS, type Bill, type ErrorCode, type Expense } from "../shared/types";

interface Env {
  DB: D1Database;
  CREATE_LIMIT: RateLimit;
  READ_LIMIT: RateLimit;
  WRITE_LIMIT: RateLimit;
}

class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    /** A name or a limit to show in the message. */
    readonly detail: string | number = "",
  ) {
    super(code);
  }
}

const HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: HEADERS });

/** 128 random bits: knowing the id is the only thing that gives access to a bill. */
function secretId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// ---------- input ----------

type Body = Record<string, unknown>;

async function readBody(request: Request): Promise<Body> {
  const text = await request.text();
  if (text.length > 20_000) throw new ApiError(413, "invalid");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid");
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) throw new ApiError(400, "invalid");
  return data as Body;
}

function readText(value: unknown, max: number): string {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!text) throw new ApiError(400, "empty");
  if (text.length > max) throw new ApiError(400, "too_long", max);
  return text;
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase("pl") === b.toLocaleLowerCase("pl");

function readExpense(body: Body, bill: Bill): Omit<Expense, "id" | "createdAt"> {
  const kind = body.kind === "transfer" ? "transfer" : "expense";
  const amount = body.amount;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 1 || amount > LIMITS.amount) {
    throw new ApiError(400, "amount");
  }
  const known = new Set(bill.people.map((p) => p.id));
  const payerId = body.payerId;
  if (typeof payerId !== "string" || !known.has(payerId)) throw new ApiError(400, "payer");
  const participants = Array.isArray(body.participants) ? [...new Set(body.participants as unknown[])] : [];
  if (participants.length === 0) throw new ApiError(400, "participants");
  if (!participants.every((id): id is string => typeof id === "string" && known.has(id))) {
    throw new ApiError(400, "person_gone");
  }
  if (kind === "transfer" && (participants.length !== 1 || participants[0] === payerId)) {
    throw new ApiError(400, "invalid");
  }
  const title = kind === "transfer" ? "transfer" : readText(body.title, LIMITS.title);
  return { kind, amount, payerId, participants, title };
}

// ---------- database ----------

interface ExpenseRow {
  id: string;
  kind: Expense["kind"];
  title: string;
  amount: number;
  payer_id: string;
  participants: string;
  created_at: number;
  deleted_at: number | null;
}

async function loadBill(db: D1Database, id: string): Promise<Bill> {
  const [bills, people, expenses] = await db.batch<any>([
    db.prepare("SELECT id, name, version, created_at FROM bills WHERE id = ?").bind(id),
    db.prepare("SELECT id, name, deleted_at FROM people WHERE bill_id = ? ORDER BY position, id").bind(id),
    db.prepare("SELECT * FROM expenses WHERE bill_id = ? ORDER BY created_at DESC, id").bind(id),
  ]);
  const row = bills!.results[0] as { id: string; name: string; version: number; created_at: number } | undefined;
  if (!row) throw new ApiError(404, "not_found");
  const active: Expense[] = [];
  const deleted: { at: number; expense: Expense }[] = [];
  for (const e of expenses!.results as ExpenseRow[]) {
    const expense: Expense = {
      id: e.id,
      kind: e.kind,
      title: e.title,
      amount: e.amount,
      payerId: e.payer_id,
      participants: JSON.parse(e.participants),
      createdAt: e.created_at,
    };
    if (e.deleted_at === null) active.push(expense);
    else deleted.push({ at: e.deleted_at, expense });
  }
  // A removed person stays visible while an expense still needs them, which also covers someone
  // removing a person at the same moment as someone else adds an expense for them.
  const needed = new Set(active.flatMap((e) => [e.payerId, ...e.participants]));
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    createdAt: row.created_at,
    people: (people!.results as { id: string; name: string; deleted_at: number | null }[])
      .filter((p) => p.deleted_at === null || needed.has(p.id))
      .map(({ id, name }) => ({ id, name })),
    expenses: active,
    deletedExpenses: deleted.sort((a, b) => b.at - a.at).map((d) => d.expense),
  };
}

// ---------- routes ----------

async function createBill(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request);
  const name = readText(body.name, LIMITS.billName);
  if (!Array.isArray(body.people) || body.people.length < 2) throw new ApiError(400, "two_people");
  if (body.people.length > LIMITS.people) throw new ApiError(400, "max_people", LIMITS.people);
  const names = body.people.map((p) => readText(p, LIMITS.personName));
  names.forEach((a, i) => {
    if (names.findIndex((b) => sameName(a, b)) !== i) throw new ApiError(400, "duplicate_name", a);
  });
  const id = secretId();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO bills (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)").bind(id, name, now, now),
    ...names.map((n, i) =>
      env.DB.prepare("INSERT INTO people (id, bill_id, name, position) VALUES (?, ?, ?, ?)").bind(secretId(), id, n, i),
    ),
  ]);
  return json(await loadBill(env.DB, id), 201);
}

async function changeBill(request: Request, env: Env, billId: string, resource?: string, itemId?: string, action?: string) {
  const db = env.DB;
  const bill = await loadBill(db, billId);
  const now = Date.now();
  const route = [request.method, resource, itemId && ":id", action].filter(Boolean).join(" ");
  /** Runs the statement and bumps the version in one transaction, so other devices notice the change. */
  const commit = async (...statements: D1PreparedStatement[]) => {
    const results = await db.batch([
      ...statements,
      db.prepare("UPDATE bills SET version = version + 1, updated_at = ? WHERE id = ?").bind(now, billId),
    ]);
    return results[0]!.meta.changes;
  };
  const person = () => {
    const found = bill.people.find((p) => p.id === itemId);
    if (!found) throw new ApiError(404, "person_gone");
    return found;
  };
  const freeName = (value: unknown, exceptId?: string) => {
    const name = readText(value, LIMITS.personName);
    if (bill.people.some((p) => p.id !== exceptId && sameName(p.name, name))) {
      throw new ApiError(400, "duplicate_name", name);
    }
    return name;
  };

  switch (route) {
    case "PATCH": {
      const name = readText((await readBody(request)).name, LIMITS.billName);
      await commit(db.prepare("UPDATE bills SET name = ? WHERE id = ?").bind(name, billId));
      break;
    }
    case "POST people": {
      const name = freeName((await readBody(request)).name);
      if (bill.people.length >= LIMITS.people) throw new ApiError(400, "max_people", LIMITS.people);
      await commit(
        db
          .prepare(
            "INSERT INTO people (id, bill_id, name, position) SELECT ?1, ?2, ?3, COALESCE(MAX(position), 0) + 1 FROM people WHERE bill_id = ?2",
          )
          .bind(secretId(), billId, name),
      );
      break;
    }
    case "PATCH people :id": {
      const { id } = person();
      const name = freeName((await readBody(request)).name, id);
      await commit(db.prepare("UPDATE people SET name = ? WHERE id = ? AND bill_id = ?").bind(name, id, billId));
      break;
    }
    case "DELETE people :id": {
      const { id, name } = person();
      if (bill.expenses.some((e) => e.payerId === id || e.participants.includes(id))) {
        throw new ApiError(409, "has_expenses", name);
      }
      await commit(db.prepare("UPDATE people SET deleted_at = ? WHERE id = ? AND bill_id = ?").bind(now, id, billId));
      break;
    }
    case "POST expenses": {
      const body = await readBody(request);
      const e = readExpense(body, bill);
      if (bill.expenses.length + bill.deletedExpenses.length >= LIMITS.expenses) {
        throw new ApiError(400, "max_expenses", LIMITS.expenses);
      }
      // A repayment is only valid for the balances the user saw. Without this check two people
      // ticking off the same transfer at once would record it twice.
      const expected = e.kind === "transfer" ? body.version : bill.version;
      if (typeof expected !== "number") throw new ApiError(400, "invalid");
      const guard = e.kind === "transfer" ? "AND version = ?9" : "AND ?9 IS NOT NULL";
      const changes = await commit(
        db
          .prepare(
            `INSERT INTO expenses (id, bill_id, kind, title, amount, payer_id, participants, created_at)
             SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 FROM bills WHERE id = ?2 ${guard}`,
          )
          .bind(secretId(), billId, e.kind, e.title, e.amount, e.payerId, JSON.stringify(e.participants), now, expected),
      );
      if (!changes) throw new ApiError(409, "changed");
      break;
    }
    case "PUT expenses :id": {
      const e = readExpense(await readBody(request), bill);
      const changes = await commit(
        db
          .prepare(
            `UPDATE expenses SET title = ?, amount = ?, payer_id = ?, participants = ?
             WHERE id = ? AND bill_id = ? AND kind = ? AND deleted_at IS NULL`,
          )
          .bind(e.title, e.amount, e.payerId, JSON.stringify(e.participants), itemId!, billId, e.kind),
      );
      if (!changes) throw new ApiError(404, "expense_gone");
      break;
    }
    case "DELETE expenses :id": {
      await commit(
        db
          .prepare("UPDATE expenses SET deleted_at = ? WHERE id = ? AND bill_id = ? AND deleted_at IS NULL")
          .bind(now, itemId!, billId),
      );
      break;
    }
    case "POST expenses :id restore": {
      const e = bill.deletedExpenses.find((x) => x.id === itemId);
      if (!e) break;
      await commit(
        db.prepare("UPDATE expenses SET deleted_at = NULL WHERE id = ? AND bill_id = ?").bind(e.id, billId),
        // People removed in the meantime come back together with their expense.
        db
          .prepare("UPDATE people SET deleted_at = NULL WHERE bill_id = ? AND id IN (SELECT value FROM json_each(?))")
          .bind(billId, JSON.stringify([e.payerId, ...e.participants])),
      );
      break;
    }
    default:
      throw new ApiError(404, "not_found");
  }
  return json(await loadBill(db, billId));
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const allow = async (limiter: RateLimit) => {
    if (!(await limiter.limit({ key: ip })).success) throw new ApiError(429, "rate_limit");
  };

  if (url.pathname === "/api/bills" && request.method === "POST") {
    await allow(env.CREATE_LIMIT);
    return createBill(request, env);
  }
  const match = /^\/api\/bills\/([\w-]{22})(?:\/(people|expenses)(?:\/([\w-]{22})(?:\/(restore))?)?)?$/.exec(url.pathname);
  if (!match) throw new ApiError(404, "not_found");
  const [, billId, resource, itemId, action] = match;

  if (request.method === "GET" && !resource) {
    await allow(env.READ_LIMIT);
    // Polling clients send the version they have, so an unchanged bill costs a single row read.
    const known = url.searchParams.get("v");
    if (known) {
      const row = await env.DB.prepare("SELECT version FROM bills WHERE id = ?").bind(billId!).first<{ version: number }>();
      if (row && String(row.version) === known) return new Response(null, { status: 204, headers: HEADERS });
    }
    return json(await loadBill(env.DB, billId!));
  }
  await allow(env.WRITE_LIMIT);
  return changeBill(request, env, billId!, resource, itemId, action);
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.code, detail: error.detail }, error.status);
      console.error(error);
      return json({ error: "server" }, 500);
    }
  },
  async scheduled(_controller, env) {
    const cutoff = Date.now() - LIMITS.retentionDays * 24 * 60 * 60 * 1000;
    await env.DB.prepare("DELETE FROM bills WHERE created_at < ?").bind(cutoff).run();
  },
} satisfies ExportedHandler<Env>;
