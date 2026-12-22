import { beforeAll, describe, expect, it } from "vitest";
import type { Bill } from "../src/shared/types";

// Runs against a live Worker: API_URL=http://127.0.0.1:8787 npm test
const base = process.env.API_URL;

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${base}/api/bills${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

describe.skipIf(!base)("API", () => {
  let bill: Bill;
  let a: string, b: string, c: string;
  beforeAll(async () => {
    bill = (await call("POST", "", { name: "Test", people: ["Ala", "Bob", "Cyr"] })).data;
    [a, b, c] = bill.people.map((p) => p.id) as [string, string, string];
  });
  const add = (body: object) => call("POST", `/${bill.id}/expenses`, body);

  it("creates a bill with an unguessable id", () => {
    expect(bill.id).toMatch(/^[\w-]{22}$/);
    expect(bill.people.map((p) => p.name)).toEqual(["Ala", "Bob", "Cyr"]);
  });
  it("rejects bad input", async () => {
    expect((await call("POST", "", { name: "x", people: ["Ala", "ala"] })).data).toEqual({ error: "duplicate_name", detail: "ala" });
    expect((await call("GET", "/aaaaaaaaaaaaaaaaaaaaaa")).status).toBe(404);
    const ok = { title: "x", amount: 100, payerId: a, participants: [a] };
    for (const bad of [{ amount: 0 }, { amount: 1.5 }, { amount: "5" }, { payerId: "zzz" }, { participants: [] }, { participants: ["zzz"] }, { title: " " }]) {
      expect((await add({ ...ok, ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
  });
  it("adds, edits, deletes and restores an expense", async () => {
    let r = await add({ title: "Pizza", amount: 9000, payerId: a, participants: [a, b, c] });
    const id = r.data.expenses[0].id;
    r = await call("PUT", `/${bill.id}/expenses/${id}`, { title: "Obiad", amount: 6000, payerId: a, participants: [a, c] });
    expect(r.data.expenses[0]).toMatchObject({ title: "Obiad", amount: 6000, participants: [a, c] });
    expect((await call("DELETE", `/${bill.id}/people/${c}`)).status).toBe(409);
    r = await call("DELETE", `/${bill.id}/expenses/${id}`);
    expect(r.data.expenses).toHaveLength(0);
    expect((await call("PUT", `/${bill.id}/expenses/${id}`, { title: "x", amount: 1, payerId: a, participants: [a] })).status).toBe(404);
    r = await call("DELETE", `/${bill.id}/people/${c}`);
    expect(r.data.people).toHaveLength(2);
    r = await call("POST", `/${bill.id}/expenses/${id}/restore`);
    expect(r.data.expenses).toHaveLength(1);
    expect(r.data.people).toHaveLength(3);
  });
  it("records a repayment only once when two people tick it off together", async () => {
    const { version } = (await call("GET", `/${bill.id}`)).data;
    const t = { kind: "transfer", amount: 3000, payerId: c, participants: [a], version };
    const statuses = (await Promise.all([add(t), add(t)])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);
  });
  it("answers 204 when nothing changed", async () => {
    const { version } = (await call("GET", `/${bill.id}`)).data;
    expect((await call("GET", `/${bill.id}?v=${version}`)).status).toBe(204);
    expect((await call("GET", `/${bill.id}?v=${version - 1}`)).status).toBe(200);
  });
  it("does not let one bill touch another", async () => {
    const other: Bill = (await call("POST", "", { name: "Inny", people: ["X", "Y"] })).data;
    const id = (await call("GET", `/${bill.id}`)).data.expenses[0].id;
    await call("DELETE", `/${other.id}/expenses/${id}`);
    expect((await call("DELETE", `/${other.id}/people/${b}`)).status).toBe(404);
    expect((await call("GET", `/${bill.id}`)).data.expenses.some((e: { id: string }) => e.id === id)).toBe(true);
  });
});
