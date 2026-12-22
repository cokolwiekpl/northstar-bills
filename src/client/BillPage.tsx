import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { computeBalances, expenseShares, settle, type Transfer } from "../shared/settle";
import type { Bill, Expense } from "../shared/types";
import { api, RequestError } from "./api";
import { ExpenseForm, type Draft } from "./ExpenseForm";
import { Logo, Mark } from "./Brand";
import { formatAmount, shortDate, t } from "./i18n";
import { navigate } from "./navigate";
import { BillSettings, WhoAreYou } from "./People";
import { forgetBill, loadMe, rememberBill, saveMe } from "./storage";
import { Avatar, CopyDialog, copyText, Icon, useAction } from "./ui";

const POLL_MS = 5000;

type Dialog =
  | { type: "expense"; expense?: Expense; draft?: Draft }
  | { type: "settings" }
  | { type: "me" }
  | { type: "copy"; title: string; text: string; done: string }
  | null;
type Toast = { text: string; action?: { label: string; run: () => void } } | null;

export function BillPage({ id }: { id: string }) {
  const [bill, setBill] = useState<Bill | null>(null);
  const [missing, setMissing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [me, setMe] = useState(() => loadMe(id));
  const [tab, setTab] = useState<"expenses" | "balances">("expenses");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [flash, setFlash] = useState("");
  const version = useRef(0);
  const newDraft = useRef<Draft | undefined>(undefined);
  const panel = useRef<HTMLElement>(null);
  const dialogOpen = useRef(false);
  dialogOpen.current = dialog !== null;
  const { busy, error, run } = useAction();

  // Responses can arrive out of order; an older version never replaces a newer one.
  const accept = useCallback((next: Bill) => {
    if (next.version < version.current) return;
    version.current = next.version;
    setBill(next);
    rememberBill(next);
    document.title = `${next.name} · Northstar Bills`;
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await api.load(id, version.current);
      if (next) accept(next);
      setOffline(false);
    } catch (e) {
      if (e instanceof RequestError && e.status === 404) {
        setMissing(true);
        forgetBill(id);
      } else setOffline(true);
    }
  }, [id, accept]);

  useEffect(() => {
    if (missing) return;
    void refresh();
    const visible = () => document.visibilityState === "visible" && void refresh();
    const timer = setInterval(visible, POLL_MS);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh, missing]);

  useEffect(() => {
    if (error) setToast({ text: error });
  }, [error]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(""), 2000);
    return () => clearTimeout(timer);
  }, [flash]);

  const balances = useMemo(() => (bill ? computeBalances(bill.people, bill.expenses) : new Map<string, number>()), [bill]);
  const transfers = useMemo(() => settle(balances), [balances]);

  if (missing) {
    return (
      <main class="page">
        <Logo />
        <div class="card empty">
          <h2>{t.missingTitle}</h2>
          <p>{t.missingText}</p>
          <button class="primary" onClick={() => navigate("/")}>{t.createNew}</button>
        </div>
      </main>
    );
  }
  if (!bill) {
    return <main class="page"><p class="hint">{offline ? t.reconnecting : t.loading}</p></main>;
  }

  const nameOf = (personId: string) => bill.people.find((p) => p.id === personId)?.name ?? t.removedPerson;
  const avatar = (personId: string) => (
    <Avatar name={nameOf(personId)} index={Math.max(0, bill.people.findIndex((p) => p.id === personId))} />
  );
  const label = (e: Expense) => (e.kind === "transfer" ? t.repayment(nameOf(e.payerId), nameOf(e.participants[0]!)) : e.title);
  const myId = me && bill.people.some((p) => p.id === me) ? me : "";
  const isMine = (tr: Transfer) => tr.from === myId || tr.to === myId;
  const total = bill.expenses.reduce((sum, e) => sum + (e.kind === "expense" ? e.amount : 0), 0);
  const url = `${location.origin}/r/${bill.id}`;

  const open = (next: Dialog) => {
    // A toast would sit under the dialog's backdrop, where its button cannot be clicked.
    setToast(null);
    setDialog(next);
  };
  /** When the focused row or button has just disappeared, keyboard users continue from the list. */
  const keepFocus = () =>
    setTimeout(() => {
      if (document.activeElement === document.body) panel.current?.focus({ preventScroll: true });
    }, 60);
  const pickMe = (personId: string) => {
    setMe(personId);
    saveMe(id, personId);
    setDialog(null);
  };

  const joined = (next: Bill, personId: string) => {
    accept(next);
    pickMe(personId);
    if (next.expenses.length > 0) setToast({ text: t.joined });
  };

  const copy = async (title: string, text: string, done: string) => {
    if (await copyText(text)) setToast({ text: done });
    else open({ type: "copy", title, text, done });
  };
  const share = () => {
    // Only touch devices: on desktop the system share sheet is slower than a copied link.
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      navigator.share({ title: bill.name, url }).catch(() => {});
    } else void copy(t.linkTitle, url, t.linkCopied);
  };
  const copySummary = () =>
    copy(
      t.summaryTitle,
      [bill.name, ...transfers.map((tr) => `${nameOf(tr.from)} → ${nameOf(tr.to)}: ${formatAmount(tr.amount)}`), url].join("\n"),
      t.summaryCopied,
    );

  const restore = (e: Expense) =>
    run(async () => {
      accept(await api.restoreExpense(id, e.id));
      setFlash(e.id);
      setToast({ text: t.restored(label(e)) });
      keepFocus();
    });
  const remove = async (e: Expense) => {
    accept(await api.removeExpense(id, e.id));
    setToast({ text: t.removed(label(e)), action: { label: t.undo, run: () => void restore(e) } });
    keepFocus();
  };
  const markPaid = (tr: Transfer) =>
    run(async () => {
      try {
        const known = new Set(bill.expenses.map((e) => e.id));
        const next = await api.addTransfer(id, bill.version, tr.from, tr.to, tr.amount);
        accept(next);
        const added = next.expenses.find((e) => !known.has(e.id) && e.kind === "transfer" && e.payerId === tr.from);
        setToast({
          text: t.repaymentSaved(nameOf(tr.from), nameOf(tr.to)),
          action: added && { label: t.undo, run: () => void run(() => remove(added)) },
        });
        keepFocus();
      } catch (e) {
        await refresh();
        throw e;
      }
    });
  const expenseSaved = (edited: Expense | undefined, next: Bill, input: { title: string; amount: number }) => {
    const known = new Set(bill.expenses.map((e) => e.id));
    const row = edited ?? next.expenses.find((e) => !known.has(e.id) && e.title === input.title && e.amount === input.amount);
    accept(next);
    if (row) setFlash(row.id);
    setToast({ text: edited ? t.saved(input.title) : t.added(`${input.title}, ${formatAmount(input.amount)}`) });
  };
  const expenseClosed = (expense: Expense | undefined, unsaved?: Draft) => {
    setDialog(null);
    if (!expense) newDraft.current = unsaved;
    if (unsaved) {
      setToast({
        text: expense ? t.changesNotSaved : t.expenseNotSaved,
        action: { label: t.goBack, run: () => open({ type: "expense", expense, draft: unsaved }) },
      });
    }
  };
  const addExpense = () => open({ type: "expense", draft: newDraft.current });

  return (
    <main class="page">
      <nav class="top">
        <button class="quiet" onClick={() => navigate("/")}>
          <Mark /> {t.bills}
        </button>
        {bill.expenses.length > 0 && (
          <button onClick={share}>
            <Icon name="share" /> {t.sendLink}
          </button>
        )}
        <button class="quiet square" aria-label={t.settings} title={t.settings} onClick={() => open({ type: "settings" })}>
          <Icon name="settings" />
        </button>
      </nav>

      <header class="bill-head">
        <h1>{bill.name}</h1>
        <p>
          {t.people(bill.people.length)}
          {total > 0 && ` · ${t.spentTogether(formatAmount(total))}`}
        </p>
      </header>
      {offline && <p class="error" role="status">{t.offline}</p>}

      {bill.expenses.length === 0 ? (
        <section class="panel" ref={panel} tabIndex={-1} aria-label={t.expenses}>
          <div class="card empty">
            <h2>{t.emptyTitle}</h2>
            <p>{t.emptyText}</p>
            <button class="primary" onClick={addExpense}>
              <Icon name="plus" /> {t.addFirst}
            </button>
            <button onClick={share}>
              <Icon name="share" /> {t.sendLink}
            </button>
          </div>
        </section>
      ) : (
        <>
          {balanceCard()}
          <div class="switch" role="group" aria-label={t.view}>
            <button aria-pressed={tab === "expenses"} onClick={() => setTab("expenses")}>{t.expenses}</button>
            <button aria-pressed={tab === "balances"} onClick={() => setTab("balances")}>
              {t.settlement}{transfers.length > 0 && ` · ${transfers.length}`}
            </button>
          </div>
          {tab === "expenses" ? (
            <section class="panel" ref={panel} tabIndex={-1} aria-label={t.expenses}>
              <ul class="rows card">{bill.expenses.map((e) => (e.kind === "transfer" ? transferRow(e) : expenseRow(e)))}</ul>
              <div class="dock">
                <button class="primary" onClick={addExpense}>
                  <Icon name="plus" /> {t.addExpense}
                </button>
              </div>
            </section>
          ) : (
            <section class="panel" ref={panel} tabIndex={-1} aria-label={t.settlement}>
              {settlement()}
            </section>
          )}
        </>
      )}

      {bill.deletedExpenses.length > 0 && (bill.expenses.length === 0 || tab === "expenses") && (
        <details class="deleted">
          <summary>{t.deleted(bill.deletedExpenses.length)}</summary>
          <ul class="rows card">
            {bill.deletedExpenses.map((e) => (
              <li key={e.id} class="row">
                <span class="main">
                  {label(e)}
                  <small>{formatAmount(e.amount)}</small>
                </span>
                <button class="quiet" disabled={busy} aria-label={`${t.restore}: ${label(e)}`} onClick={() => restore(e)}>
                  <Icon name="undo" /> {t.restore}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {dialog?.type === "expense" && (
        <ExpenseForm
          bill={bill}
          me={myId}
          expense={dialog.expense}
          draft={dialog.draft}
          onSaved={(next, input) => expenseSaved(dialog.expense, next, input)}
          onDelete={remove}
          onClose={(unsaved) => expenseClosed(dialog.expense, unsaved)}
        />
      )}
      {dialog?.type === "settings" && (
        <BillSettings
          bill={bill}
          onSaved={(next, message) => {
            accept(next);
            // Leaving a field by closing the dialog saves it, so the confirmation has to appear outside.
            if (!dialogOpen.current) setToast({ text: message });
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {(dialog?.type === "me" || (me === null && !dialog)) && (
        <WhoAreYou bill={bill} onPick={pickMe} onJoined={joined} onClose={() => (me === null ? pickMe("") : setDialog(null))} />
      )}
      {dialog?.type === "copy" && (
        <CopyDialog
          title={dialog.title}
          text={dialog.text}
          onCopied={() => setToast({ text: dialog.done })}
          onClose={() => setDialog(null)}
        />
      )}

      <div class="toast-area" role="status">
        {toast && (
          <div class="toast">
            <span>{toast.text}</span>
            {toast.action && <button onClick={toast.action.run}>{toast.action.label}</button>}
          </div>
        )}
      </div>
    </main>
  );

  function balanceCard() {
    if (!myId) {
      return (
        <div class="card pad balance">
          <div class="who">
            <span class="main">
              {t.whoAreYou}
              <small>{t.pickYourself}</small>
            </span>
            <button onClick={() => open({ type: "me" })}>{t.pick}</button>
          </div>
        </div>
      );
    }
    const value = balances.get(myId) ?? 0;
    const others = transfers.filter(isMine).length;
    return (
      <div class="card pad balance">
        <div class="who">
          {avatar(myId)}
          <span class="main">{t.thisIsYou(nameOf(myId))}</span>
          <button class="quiet" onClick={() => open({ type: "me" })}>{t.change}</button>
        </div>
        {value === 0 ? (
          <p class="sum">{t.youAreEven}</p>
        ) : (
          <>
            <div>
              <p>{value > 0 ? t.youGet : t.youOwe}</p>
              <p class={`sum ${value > 0 ? "plus" : "minus"}`}>{formatAmount(Math.abs(value))}</p>
            </div>
            <div class="foot">
              <span class="hint">
                {value > 0 ? t.fromPeople(others) : t.toPeople(others)}
              </span>
              {tab === "expenses" && (
                <button onClick={() => setTab("balances")}>{value > 0 ? t.seeFrom : t.seeTo}</button>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  function expenseRow(e: Expense) {
    const share = myId ? expenseShares(e).get(myId) : undefined;
    return (
      <li key={e.id} class={flash === e.id ? "flash" : ""}>
        <button class="row" onClick={() => open({ type: "expense", expense: e })}>
          {avatar(e.payerId)}
          <span class="main">
            <b>{e.title}</b>
            <small>
              {t.paidFor(nameOf(e.payerId), e.participants.length, bill!.people.length)} ·{" "}
              {shortDate(e.createdAt)}
            </small>
          </span>
          <span class="end">
            <span class="money">{formatAmount(e.amount)}</span>
            {myId && <small>{share ? t.yourShare(formatAmount(share)) : t.notYou}</small>}
          </span>
        </button>
      </li>
    );
  }

  function transferRow(e: Expense) {
    return (
      <li key={e.id} class={`row ${flash === e.id ? "flash" : ""}`}>
        <span class="avatar done"><Icon name="check" /></span>
        <span class="main">
          <b>{label(e)}</b>
          <small>{shortDate(e.createdAt)}</small>
        </span>
        <span class="money">{formatAmount(e.amount)}</span>
        <button class="quiet square" title={t.undoRepayment} aria-label={`${t.undo}: ${label(e)}`} disabled={busy} onClick={() => run(() => remove(e))}>
          <Icon name="undo" />
        </button>
      </li>
    );
  }

  function settlement() {
    const ordered = [...transfers.filter(isMine), ...transfers.filter((tr) => !isMine(tr))];
    return (
      <>
        <div class="receipt">
          <header>
            <h2>{transfers.length > 0 ? t.whoPaysWhom : t.allSettled}</h2>
            {transfers.length > 0 && (
              <button class="quiet" onClick={copySummary}>
                <Icon name="copy" /> {t.copy}
              </button>
            )}
          </header>
          {transfers.length === 0 && <p>{t.nobodyOwes}</p>}
          <ul class="rows">
            {ordered.map((tr) => (
              <li key={`${tr.from}${tr.to}`} class="row">
                <span class="pair">{avatar(tr.from)}{avatar(tr.to)}</span>
                <span class="main">
                  <span>
                    {nameOf(tr.from)}{tr.from === myId && ` ${t.you}`} → {nameOf(tr.to)}{tr.to === myId && ` ${t.you}`}
                  </span>
                  <span class="money">{formatAmount(tr.amount)}</span>
                </span>
                <button
                  disabled={busy}
                  title={t.settleTitle}
                  aria-label={t.settleLabel(nameOf(tr.from), nameOf(tr.to), formatAmount(tr.amount))}
                  onClick={() => markPaid(tr)}
                >
                  <Icon name="check" /> {t.settle}
                </button>
              </li>
            ))}
          </ul>
        </div>
        {transfers.length > 0 && <p class="hint">{t.settleHint}</p>}
        <h2>{t.balances}</h2>
        <ul class="rows card">
          {bill!.people.map((p) => {
            const value = balances.get(p.id) ?? 0;
            return (
              <li key={p.id} class="row">
                {avatar(p.id)}
                <span class="main">{p.name}{p.id === myId && ` ${t.you}`}</span>
                <span class="end">
                  <span class={`money ${value > 0 ? "plus" : value < 0 ? "minus" : ""}`}>{formatAmount(Math.abs(value))}</span>
                  <small>{value > 0 ? t.gets : value < 0 ? t.owes : t.even}</small>
                </span>
              </li>
            );
          })}
        </ul>
      </>
    );
  }
}
