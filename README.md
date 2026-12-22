<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/bills-logo-dark.svg">
    <img src="public/bills-logo-light.svg" alt="Northstar Bills" width="330">
  </picture>
</h1>

Split shared expenses and see who should pay whom, in as few transfers as possible. Create a bill, send the link, and everyone adds what they paid. Nobody needs an account.

Try it at **[northstar-bills.s-kumor.com](https://northstar-bills.s-kumor.com)**.

<p align="center">
  <img src="docs/screenshots/bill.png" width="200" alt="A bill: your balance at the top, shared expenses below">
  <img src="docs/screenshots/expense.png" width="200" alt="Adding an expense split between three of four people">
  <img src="docs/screenshots/settle.png" width="200" alt="Who pays whom, with a button to mark each transfer as paid back">
  <img src="docs/screenshots/dark.png" width="200" alt="The same settlement in the dark theme">
</p>

## What it does

- **No sign-up.** A bill lives at a secret link. Anyone who has the link can see and edit it.
- **As few transfers as possible.** The result is the exact minimum for up to 16 people who still owe or are owed money, and a close approximation above that.
- **Split between everyone or only some.** Each expense has its own list of people. Nothing gets lost in rounding.
- **Settling up.** Mark a transfer as paid back and the balances update. Repayments and deleted expenses can be undone.
- **Changes from others appear by themselves** within a few seconds.
- **Bills disappear 30 days after they were created.**
- **English and Polish**, light and dark theme.

Amounts have no currency, so the app works anywhere. Keep each bill in one currency.

## Privacy

There are no accounts, no analytics and no cookies. The server stores the bill name, the nicknames or names people type in, and the expenses. The app suggests using nicknames. The browser remembers recently opened bills, who you are on each of them, the language and the theme. The link is the only protection, so share it only with people on the bill.

The app has a [privacy and rules page](https://northstar-bills.s-kumor.com/privacy) in both languages.

## Run it locally

You need Docker.

```
docker compose up -d --build
```

Open http://localhost:8787. Data stays in the `data` volume; `docker compose down -v` deletes it.

This runs the Cloudflare development server and is meant for trying the app out and working on it, not for hosting it publicly.

To work on the interface with live reload, keep the container running (it provides the API), then run `npm install` and `npm run dev`.

## Deploy to Cloudflare

The app is one Cloudflare Worker with static files and a D1 database.

1. `npm install`
2. `npx wrangler login`
3. `npx wrangler d1 create northstar-bills`, then put the printed `database_id` into `wrangler.jsonc`
4. In the same file, replace `northstar-bills.s-kumor.com` with a domain you have on Cloudflare, or remove `routes` and set `workers_dev` to `true` to get a free `workers.dev` address
5. In `src/client/Privacy.tsx`, replace the name, the email address and the date with your own, and check that the text is true for your copy
6. `npm run deploy`

The last command builds the app, creates or updates the tables and publishes the Worker. Use it for later updates too.

## Tests

- `npm test`: splitting, settling and amounts
- `API_URL=http://127.0.0.1:8787 npm test` (Bash): also the API, against the running container. It leaves a few test bills in the local database.
- `npm run typecheck`

## Where things are

- `src/shared/settle.ts`: splitting amounts and finding the transfers
- `src/worker/index.ts`: the API and the daily removal of old bills
- `src/client`: the interface (Preact); texts are in `i18n.ts`, language and theme in `prefs.tsx`
- `migrations`: the database schema

## License

The source code is released under the [MIT License](LICENSE).

The Northstar name, logos, app icon and other brand artwork are not covered by that license and remain the property of their author, all rights reserved. In this repository that means the `bills-logo-*.svg`, `bills-mark-*.svg`, `favicon.*` and `apple-touch-icon.png` files in `public/`. If you publish a modified version of the app, replace them with your own.
