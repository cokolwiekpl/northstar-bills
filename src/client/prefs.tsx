import type { Lang } from "../shared/types";
import { applyLanguage, lang, t } from "./i18n";
import { read, write } from "./storage";
import { Icon } from "./ui";

type Theme = "light" | "dark";

const stored = read<string | null>("theme", null);
/** Until someone chooses, start with what the device uses. */
let theme: Theme =
  stored === "light" || stored === "dark" ? stored : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
let notify = () => {};

export const isDark = () => theme === "dark";

function applyTheme() {
  // public/theme.js does the same before the first paint.
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", isDark() ? "#101C37" : "#F4F6FC");
}

/** Call once before rendering. `onChange` has to redraw the whole app. */
export function initPreferences(onChange: () => void) {
  notify = onChange;
  applyLanguage(read<Lang | null>("lang", null) ?? (navigator.language.toLowerCase().startsWith("pl") ? "pl" : "en"));
  applyTheme();
}

function setLanguage(next: Lang) {
  write("lang", next);
  applyLanguage(next);
  notify();
}

function setTheme(next: Theme) {
  theme = next;
  write("theme", next);
  applyTheme();
  notify();
}

export function Preferences() {
  const themes = [
    ["light", t.themeLight],
    ["dark", t.themeDark],
  ] as const;
  return (
    <footer class="prefs">
      <div role="group" aria-label={t.language}>
        {(["pl", "en"] as const).map((l) => (
          <button key={l} class="quiet" lang={l} aria-pressed={lang === l} onClick={() => setLanguage(l)}>
            {l === "pl" ? "Polski" : "English"}
          </button>
        ))}
      </div>
      <a href="/privacy">{t.privacyShort}</a>
      <div role="group" aria-label={t.theme}>
        {themes.map(([value, label]) => (
          <button key={value} class="quiet square" aria-pressed={theme === value} aria-label={label} title={label} onClick={() => setTheme(value)}>
            <Icon name={value} />
          </button>
        ))}
      </div>
    </footer>
  );
}
