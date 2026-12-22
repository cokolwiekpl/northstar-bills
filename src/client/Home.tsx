import { useState } from "preact/hooks";
import { LIMITS } from "../shared/types";
import { api } from "./api";
import { Logo } from "./Brand";
import { t } from "./i18n";
import { navigate } from "./navigate";
import { recentBills, rememberBill, saveMe } from "./storage";
import { ErrorText, invalid, useAction } from "./ui";

export function Home() {
  const [name, setName] = useState("");
  const [people, setPeople] = useState(["", "", ""]);
  const [errors, setErrors] = useState<{ name?: string; people?: string }>({});
  const { busy, error, run } = useAction();
  const recent = recentBills();

  // There is always one empty field at the end, so nobody has to look for an "add" button.
  const setPerson = (index: number, value: string) => {
    const next = people.map((p, i) => (i === index ? value : p));
    if (next.at(-1) !== "" && next.length < LIMITS.people) next.push("");
    setPeople(next);
    setErrors({ ...errors, people: undefined });
  };

  const submit = (e: Event) => {
    e.preventDefault();
    const names = people.map((p) => p.trim()).filter(Boolean);
    const found = {
      name: name.trim() ? undefined : t.nameTheBill,
      people: names.length >= 2 ? undefined : t.errors.two_people(""),
    };
    setErrors(found);
    if (found.name || found.people) {
      const firstEmpty = people.findIndex((p) => !p.trim());
      document.getElementById(found.name ? "bill-name" : `person-${firstEmpty}`)?.focus();
      return;
    }
    void run(async () => {
      const bill = await api.create(name, names);
      rememberBill(bill);
      // The first field is labelled as the author's own name.
      if (people[0]!.trim()) saveMe(bill.id, bill.people[0]!.id);
      navigate(`/r/${bill.id}`);
    });
  };

  return (
    <main class="page">
      <Logo />
      <p class="lead">{t.tagline}</p>

      <form class="card pad form" onSubmit={submit} noValidate>
        <div class="field">
          <label class="label" for="bill-name">{t.billName}</label>
          <input
            id="bill-name"
            value={name}
            maxLength={LIMITS.billName}
            autocomplete="off"
            placeholder={t.billNameExample}
            onInput={(e) => {
              setName(e.currentTarget.value);
              setErrors({ ...errors, name: undefined });
            }}
            {...invalid(errors.name, "error-name")}
          />
          <ErrorText id="error-name" text={errors.name} />
        </div>
        <fieldset aria-describedby="nick-hint">
          <legend>{t.whoShares}</legend>
          <div class="stack">
            <p id="nick-hint" class="hint">{t.nickHint}</p>
            {people.map((p, i) => (
              <input
                key={i}
                id={`person-${i}`}
                value={p}
                maxLength={LIMITS.personName}
                autocomplete="off"
                aria-label={i === 0 ? t.yourName : t.personNumber(i + 1)}
                placeholder={i === 0 ? t.yourName : t.personNumber(i + 1)}
                onInput={(e) => setPerson(i, e.currentTarget.value)}
                onKeyDown={(e) => {
                  const next = e.currentTarget.nextElementSibling;
                  if (e.key === "Enter" && p.trim() && next instanceof HTMLInputElement) {
                    e.preventDefault();
                    next.focus();
                  }
                }}
              />
            ))}
            <ErrorText text={errors.people} />
          </div>
        </fieldset>
        <ErrorText text={error} />
        <button class="primary" disabled={busy}>
          {busy ? t.creating : t.create}
        </button>
      </form>

      {recent.length > 0 && (
        <section>
          <h2>{t.recent}</h2>
          <ul class="rows card">
            {recent.map((b) => (
              <li key={b.id}>
                <a
                  class="row"
                  href={`/r/${b.id}`}
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                    e.preventDefault();
                    navigate(`/r/${b.id}`);
                  }}
                >
                  {b.name}
                </a>
              </li>
            ))}
          </ul>
          <p class="hint">{t.recentHint}</p>
        </section>
      )}
      <p class="hint">{t.rules}</p>
    </main>
  );
}
