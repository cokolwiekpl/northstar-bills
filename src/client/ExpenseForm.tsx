import { useRef, useState } from "preact/hooks";
import { parseAmount } from "../shared/money";
import { LIMITS, type Bill, type Expense } from "../shared/types";
import { api } from "./api";
import { amountToInput, formatAmount, t } from "./i18n";
import { ErrorText, Icon, invalid, Modal, useAction } from "./ui";

/** What the user typed, kept when the form is closed without saving. */
export interface Draft {
  amount: string;
  title: string;
  /** "" until someone is chosen. */
  payerId: string;
  /** People left out, not people included: someone added on another phone meanwhile is then included by default. */
  excluded: string[];
}

interface Props {
  bill: Bill;
  me: string;
  /** Undefined when adding a new expense. */
  expense?: Expense;
  draft?: Draft;
  onSaved: (bill: Bill, input: { title: string; amount: number }) => void;
  onDelete: (expense: Expense) => Promise<void>;
  /** Receives the draft when there are unsaved changes. */
  onClose: (unsaved?: Draft) => void;
}

type Errors = Partial<Record<"amount" | "title" | "payer" | "split", string>>;

export function ExpenseForm({ bill, me, expense, draft, onSaved, onDelete, onClose }: Props) {
  const [initial] = useState<Draft>(() =>
    expense
      ? {
          amount: amountToInput(expense.amount),
          title: expense.title,
          payerId: expense.payerId,
          excluded: bill.people.filter((p) => !expense.participants.includes(p.id)).map((p) => p.id),
        }
      : { amount: "", title: "", payerId: me, excluded: [] },
  );
  const [form, setForm] = useState(draft ?? initial);
  const [errors, setErrors] = useState<Errors>({});
  const [splitOpen, setSplitOpen] = useState(form.excluded.length > 0);
  const { busy, error, run } = useAction();
  const dialog = useRef<HTMLDialogElement>(null);
  const finished = useRef(false);

  const update = (change: Partial<Draft>, field: keyof Errors) => {
    setForm((f) => ({ ...f, ...change }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const finish = () => {
    finished.current = true;
    dialog.current!.close();
  };

  const everyone = bill.people.map((p) => p.id);
  const participants = everyone.filter((id) => !form.excluded.includes(id));
  const count = participants.length;
  const all = count === everyone.length;
  const grosze = parseAmount(form.amount);
  const payerKnown = everyone.includes(form.payerId);

  const submit = (e: Event) => {
    e.preventDefault();
    const found: Errors = {};
    if (grosze === null) found.amount = t.needAmount;
    else if (grosze > LIMITS.amount) found.amount = t.amountTooHigh;
    if (!form.title.trim()) found.title = t.needTitle;
    if (!payerKnown) found.payer = t.needPayer;
    if (count === 0) found.split = t.needPeople;
    setErrors(found);
    const first = (["amount", "title", "payer", "split"] as const).find((k) => found[k]);
    if (first || grosze === null) {
      if (first === "split") setSplitOpen(true);
      document.getElementById(`expense-${first}`)?.focus();
      return;
    }
    const input = { title: form.title.trim(), amount: grosze, payerId: form.payerId, participants };
    void run(async () => {
      onSaved(expense ? await api.editExpense(bill.id, expense.id, input) : await api.addExpense(bill.id, input), input);
      finish();
    });
  };

  return (
    <Modal
      title={expense ? t.editExpense : t.newExpense}
      compact
      dialogRef={dialog}
      onClose={() => onClose(finished.current || JSON.stringify(form) === JSON.stringify(initial) ? undefined : form)}
    >
      <form class="form" onSubmit={submit} noValidate>
        <div class="amount">
          <label class="amount-line">
            <input
              id="expense-amount"
              aria-label={t.amountLabel}
              inputMode="decimal"
              autocomplete="off"
              autoFocus
              placeholder={t.amountExample}
              value={form.amount}
              onInput={(e) => update({ amount: e.currentTarget.value }, "amount")}
              {...invalid(errors.amount, "error-amount")}
            />
            <span aria-hidden="true">zł</span>
          </label>
          <ErrorText id="error-amount" text={errors.amount} />
        </div>

        <div class="lines">
          <div class="line">
            <label for="expense-title">{t.whatFor}</label>
            <input
              id="expense-title"
              value={form.title}
              maxLength={LIMITS.title}
              autocomplete="off"
              placeholder={t.whatForExample}
              onInput={(e) => update({ title: e.currentTarget.value }, "title")}
              {...invalid(errors.title, "error-title")}
            />
            <ErrorText id="error-title" text={errors.title} />
          </div>
          <div class="line">
            <label for="expense-payer">{t.paidBy}</label>
            <select
              id="expense-payer"
              value={payerKnown ? form.payerId : ""}
              onChange={(e) => update({ payerId: e.currentTarget.value }, "payer")}
              {...invalid(errors.payer, "error-payer")}
            >
              {!payerKnown && <option value="">{t.pickPerson}</option>}
              {bill.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.id === me ? ` ${t.you}` : ""}
                </option>
              ))}
            </select>
            <ErrorText id="error-payer" text={errors.payer} />
          </div>
          <details class="split" open={splitOpen} onToggle={(e) => setSplitOpen(e.currentTarget.open)}>
            <summary id="expense-split" class="line">
              <span>{t.splitBetween}</span>
              <span class="value">
                {all ? t.everyone : count === 0 ? t.pickPeople : t.someOf(count, everyone.length)}
                {grosze !== null && count > 0 && (
                  <small> {t.each(formatAmount(Math.round(grosze / count)), grosze % count === 0)}</small>
                )}
              </span>
              <Icon name="chevron" />
            </summary>
            <div class="pills">
              {bill.people.map((p) => (
                <label key={p.id} class="pill">
                  <input
                    type="checkbox"
                    checked={!form.excluded.includes(p.id)}
                    onChange={(e) =>
                      update(
                        {
                          excluded: e.currentTarget.checked
                            ? form.excluded.filter((id) => id !== p.id)
                            : [...form.excluded, p.id],
                        },
                        "split",
                      )
                    }
                  />
                  <span>{p.name}</span>
                </label>
              ))}
              <button type="button" class="quiet small" onClick={() => update({ excluded: all ? everyone : [] }, "split")}>
                {all ? t.selectNone : t.selectAll}
              </button>
            </div>
          </details>
          <ErrorText text={errors.split} />
        </div>

        <div class="sheet-foot">
          <ErrorText text={error} />
          <button class="primary" disabled={busy}>
            {expense ? t.saveChanges : t.addExpense}
          </button>
          {expense && (
            <button
              type="button"
              class="quiet danger"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await onDelete(expense);
                  finish();
                })
              }
            >
              {t.deleteExpense}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
