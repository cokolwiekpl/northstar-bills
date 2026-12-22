import { LIMITS } from "../shared/types";
import { Mark } from "./Brand";
import { lang, t } from "./i18n";
import { navigate } from "./navigate";

// Running your own copy? Replace these with your own details.
const OPERATOR = "Stanisław Kumor";
const EMAIL = "contact@s-kumor.com";
const UPDATED = { pl: "22 grudnia 2026", en: "22 December 2026" };

const mail = <a href={`mailto:${EMAIL}`}>{EMAIL}</a>;
const days = LIMITS.retentionDays;

const pl = () => (
  <>
    <h2>W skrócie</h2>
    <p>
      Nie ma kont, reklam, statystyk ani ciasteczek. Rachunek może otworzyć i zmienić każdy, kto ma link. Po {days} dniach od
      utworzenia rachunek znika.
    </p>

    <h2>Kto prowadzi aplikację</h2>
    <p>
      Northstar Bills to darmowy projekt hobbystyczny. Prowadzenie i administrator danych: {OPERATOR}. Kontakt: {mail}.
    </p>

    <h2>Co zapisujemy</h2>
    <ul>
      <li>
        <strong>Na serwerze:</strong> nazwę rachunku, wpisane nicki lub imiona, wydatki, zwroty i daty ich dodania. Najlepiej używać
        nicków, wystarczy, że znajomi się rozpoznają.
      </li>
      <li>
        <strong>Adres IP:</strong> służy tylko do dostarczenia strony i ograniczenia liczby zapytań. Nie zapisujemy go przy rachunku.
      </li>
      <li>
        <strong>W Twojej przeglądarce:</strong> ostatnio otwierane rachunki, to, kim na nich jesteś, język i motyw. Usuniesz je,
        czyszcząc dane strony w przeglądarce.
      </li>
    </ul>

    <h2>Po co i na jakiej podstawie</h2>
    <p>
      Dane są potrzebne tylko do tego, żeby rozliczyć wspólne wydatki i chronić aplikację przed nadużyciami. Podstawą jest prawnie
      uzasadniony interes (art. 6 ust. 1 lit. f RODO): udostępnienie działającego narzędzia osobom, które chcą się rozliczyć.
      Podanie danych jest dobrowolne. Nick lub imię na rachunku mógł wpisać ktoś inny, kto ma link.
    </p>

    <h2>Gdzie są dane i jak długo</h2>
    <p>
      Aplikacja i baza działają w Cloudflare, które przetwarza dane w naszym imieniu. Mogą one trafić poza Europejski Obszar
      Gospodarczy, a chronią je wtedy standardowe klauzule umowne. Nikomu innemu danych nie przekazujemy.
    </p>
    <p>
      Rachunek jest kasowany automatycznie po {days} dniach od utworzenia, zwykle w ciągu doby. Usunięty wydatek można przywrócić,
      więc znika dopiero razem z rachunkiem. W kopiach zapasowych bazy dane mogą zostać jeszcze do 30 dni.
    </p>

    <h2>Twoje prawa</h2>
    <p>
      Możesz poprosić o dostęp do swoich danych, ich poprawienie, usunięcie lub ograniczenie przetwarzania, a także wnieść sprzeciw.
      Napisz na {mail} i podaj link do rachunku, bo bez niego trudno ustalić, które dane są Twoje. Możesz też złożyć skargę do
      Prezesa Urzędu Ochrony Danych Osobowych.
    </p>

    <h2>Zasady korzystania</h2>
    <ul>
      <li>Wysyłaj link tylko osobom, które mają widzieć rachunek. Innego zabezpieczenia nie ma.</li>
      <li>Używaj nicków zamiast imion i nazwisk, zwłaszcza gdy wpisujesz inne osoby.</li>
      <li>Nie wpisuj haseł, numerów kont ani innych poufnych danych.</li>
      <li>Nie umieszczaj treści bezprawnych i nie zakłócaj działania aplikacji. Takie rachunki mogą zostać usunięte.</li>
      <li>
        Aplikacja jest darmowa i działa bez gwarancji. Może mieć przerwy, a wynik warto sprawdzić przed przelewem. Aplikacja sama
        nie przelewa pieniędzy.
      </li>
    </ul>
    <p>Treść bezprawną lub błąd zgłosisz na {mail}.</p>
  </>
);

const en = () => (
  <>
    <h2>In short</h2>
    <p>
      There are no accounts, ads, analytics or cookies. Anyone who has the link can open and change the bill. A bill disappears{" "}
      {days} days after it was created.
    </p>

    <h2>Who runs the app</h2>
    <p>
      Northstar Bills is a free hobby project. It is run by {OPERATOR}, who is also the data controller. Contact: {mail}.
    </p>

    <h2>What is stored</h2>
    <ul>
      <li>
        <strong>On the server:</strong> the bill name, the nicknames or names typed in, expenses, repayments and the dates they were
        added. Nicknames are best, as long as your friends recognise each other.
      </li>
      <li>
        <strong>IP address:</strong> used only to deliver the page and to limit the number of requests. It is not stored with the bill.
      </li>
      <li>
        <strong>In your browser:</strong> recently opened bills, who you are on each of them, the language and the theme. Clear the
        site data in your browser to remove them.
      </li>
    </ul>

    <h2>Why, and on what legal basis</h2>
    <p>
      The data is needed only to settle shared expenses and to protect the app from abuse. The legal basis is legitimate interest
      (Article 6(1)(f) GDPR): offering a working tool to people who want to settle up. Giving the data is voluntary. A nickname or name on a bill
      may have been entered by someone else who has the link.
    </p>

    <h2>Where the data is and for how long</h2>
    <p>
      The app and its database run on Cloudflare, which processes the data on our behalf. The data may leave the European Economic
      Area, in which case standard contractual clauses protect it. It is not passed on to anyone else.
    </p>
    <p>
      A bill is deleted automatically {days} days after it was created, usually within a day. A deleted expense can be restored, so
      it only disappears together with the bill. Database backups may keep the data for up to 30 more days.
    </p>

    <h2>Your rights</h2>
    <p>
      You can ask for access to your data, for it to be corrected or deleted, or for its processing to be restricted, and you can
      object to it. Write to {mail} and include the link to the bill, because without it it is hard to tell which data is yours. You
      can also complain to the data protection authority in your country; in Poland it is the President of the Personal Data
      Protection Office (UODO).
    </p>

    <h2>Rules of use</h2>
    <ul>
      <li>Send the link only to people who should see the bill. There is no other protection.</li>
      <li>Use nicknames instead of full names, especially when you enter other people.</li>
      <li>Do not enter passwords, account numbers or other confidential data.</li>
      <li>Do not post illegal content or disrupt the app. Such bills may be deleted.</li>
      <li>
        The app is free and comes without a warranty. It may be unavailable at times, and it is worth checking the result before you
        send money. The app does not move any money itself.
      </li>
    </ul>
    <p>Report illegal content or a bug to {mail}.</p>
  </>
);

export function Privacy() {
  return (
    <main class="page">
      <nav class="top">
        <button class="quiet" onClick={() => navigate("/")}>
          <Mark /> {t.bills}
        </button>
      </nav>
      <header>
        <h1>{t.privacy}</h1>
        <p class="hint">{t.updated(UPDATED[lang])}</p>
      </header>
      <article class="card prose">{lang === "pl" ? pl() : en()}</article>
    </main>
  );
}
