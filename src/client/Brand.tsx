import { isDark } from "./prefs";

const variant = () => (isDark() ? "dark" : "light");

/** Full logo; the brand guide allows it from 32 px of height. */
export const Logo = () => (
  <h1 class="logo">
    <img src={`/bills-logo-${variant()}.svg`} alt="Northstar Bills" />
  </h1>
);

/** Symbol alone, for narrow places. Decorative: a label stands next to it. */
export const Mark = () => <img class="mark" src={`/bills-mark-${variant()}.svg`} alt="" />;
