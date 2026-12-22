import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { LIMITS, type Bill } from "../shared/types";
import { api } from "./api";
import { longDate, t } from "./i18n";
import { ErrorText, Icon, invalid, Modal, useAction } from "./ui";

interface WhoProps {
  bill: Bill;
  /** "" when the user prefers not to say. */
  onPick: (id: string) => void;
  /** The user added themselves to the bill. */
  onJoined: (bill: Bill, personId: string) => void;
  onClose: () => void;
}

export function WhoAreYou({ bill, onPick, onJoined, onClose }: WhoProps) {
  const [joining, setJoining] = useState(false);
  const [name, setName] = useState("");
  const { busy, error, run } = useAction();
  const joinInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (joining) joinInput.current!.focus();
  }, [joining]);

  const join = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return;
    void run(async () => {
      const known = new Set(bill.people.map((p) => p.id));
      const typed = name.trim().replace(/\s+/g, " ");
      const next = await api.addPerson(bill.id, typed);
      onJoined(next, next.people.find((p) => !known.has(p.id) && p.name === typed)?.id ?? "");
    });
  };

  return (
    <Modal title={t.whoAreYou} compact onClose={onClose}>
      <p class="hint">{t.whyWho}</p>
      <div class="pills big">
        {bill.people.map((p) => (
          <button key={p.id} type="button" onClick={() => onPick(p.id)}>
            {p.name}
          </button>
        ))}
      </div>
      {joining && (
        <form onSubmit={join} noValidate>
          <div class="line">
            <label for="join-name">{t.yourName}</label>
            <input
              id="join-name"
              ref={joinInput}
              value={name}
              maxLength={LIMITS.personName}
              autocomplete="off"
              onInput={(e) => setName(e.currentTarget.value)}
              {...invalid(error, "error-join")}
            />
            <button class="small" disabled={busy || !name.trim()}>{t.join}</button>
            <ErrorText id="error-join" text={error} />
          </div>
        </form>
      )}
      <div class="split-actions">
        {!joining && (
          <button type="button" class="quiet" onClick={() => setJoining(true)}>
            <Icon name="plus" /> {t.notListed}
          </button>
        )}
        <button type="button" class="quiet" onClick={() => onPick("")}>
          {t.skip}
        </button>
      </div>
    </Modal>
  );
}

interface SettingsProps {
  bill: Bill;
  onSaved: (bill: Bill, message: string) => void;
  onClose: () => void;
}

export function BillSettings({ bill, onSaved, onClose }: SettingsProps) {
  const [added, setAdded] = useState("");
  const [saved, setSaved] = useState("");
  const { busy, error, run } = useAction();
  const addInput = useRef<HTMLInputElement>(null);
  const withExpenses = new Set(bill.expenses.flatMap((e) => [e.payerId, ...e.participants]));

  const save = (request: () => Promise<Bill>, message: string) =>
    run(async () => {
      setSaved("");
      onSaved(await request(), message);
      setSaved(message);
    });
  /** Saves when the user leaves the field; a rejected or empty name goes back to the previous one. */
  const rename = (input: HTMLInputElement, current: string, request: (name: string) => Promise<Bill>) => {
    const next = input.value.trim();
    if (!next || next === current) {
      input.value = current;
      return;
    }
    void save(async () => {
      try {
        return await request(next);
      } catch (e) {
        input.value = current;
        throw e;
      }
    }, t.saved(next));
  };

  return (
    <Modal title={t.settings} compact onClose={onClose}>
      <div class="lines">
        <div class="line">
          <label for="settings-name">{t.name}</label>
          <input
            id="settings-name"
            defaultValue={bill.name}
            maxLength={LIMITS.billName}
            onChange={(e) => rename(e.currentTarget, bill.name, (n) => api.rename(bill.id, n))}
          />
        </div>
        {bill.people.map((p) => (
          <div class="line person" key={p.id}>
            <input
              defaultValue={p.name}
              maxLength={LIMITS.personName}
              aria-label={t.nameOf(p.name)}
              onChange={(e) => rename(e.currentTarget, p.name, (n) => api.renamePerson(bill.id, p.id, n))}
            />
            {withExpenses.has(p.id) ? (
              <small>{t.hasExpenses}</small>
            ) : (
              <button
                type="button"
                class="quiet square"
                aria-label={t.removePerson(p.name)}
                disabled={busy}
                onClick={() => {
                  void save(() => api.removePerson(bill.id, p.id), t.removed(p.name));
                  addInput.current?.focus({ preventScroll: true });
                }}
              >
                <Icon name="close" />
              </button>
            )}
          </div>
        ))}
        <form
          class="line person"
          onSubmit={(e) => {
            e.preventDefault();
            const name = added.trim();
            if (!name) return;
            void save(async () => {
              const next = await api.addPerson(bill.id, name);
              setAdded("");
              return next;
            }, t.personAdded(name, bill.expenses.length > 0));
          }}
        >
          <input
            ref={addInput}
            value={added}
            maxLength={LIMITS.personName}
            autocomplete="off"
            placeholder={t.addPerson}
            aria-label={t.addPerson}
            onInput={(e) => setAdded(e.currentTarget.value)}
          />
          {added.trim() && <button class="small" disabled={busy}>{t.add}</button>}
        </form>
      </div>
      <ErrorText text={error} />
      <p class="hint" role="status">{saved || t.autosave}</p>
      <p class="hint">{t.expires(longDate(bill.createdAt + LIMITS.retentionDays * 24 * 60 * 60 * 1000))}</p>
    </Modal>
  );
}
