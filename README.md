# ManaBinder

ManaBinder is a Magic: The Gathering binder and local trading app built with Node.js and PostgreSQL. Organize your collection, share the cards you want to trade, and find players who trade at the same game stores. Binder listings show the printing, finish, and condition. Your collection locations and wanted list stay private.

The project is under active development and is available to run locally.

## Download and run locally

You need Git, Node.js `>=22.23.2 <23`, and Docker with Compose. The Compose stack provides PostgreSQL, runs the database migrations, and starts the background services that deliver verification and password reset messages.

```sh
git clone https://github.com/MurdockMakes/manaBinder.git
cd manaBinder
node scripts/init-services-env.mjs
docker compose -p manabinder-local --env-file .env.services -f compose.services.yaml up --build -d --wait
```

Run `node scripts/init-services-env.mjs` once per checkout. It creates `.env.services` with local credentials. Keep that file for future restarts. When Compose finishes, open [http://127.0.0.1:8080](http://127.0.0.1:8080/). If Compose reports that the API is unhealthy, see [Troubleshooting](#troubleshooting).

### Run the API directly for development

From the repository root, install dependencies, copy the example environment, and generate a session secret.

```sh
npm ci
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Paste the generated value into `SESSION_SECRET` in `.env`, then start PostgreSQL, apply migrations, and start the API.

```sh
docker compose -p manabinder-api up -d --wait db
node --env-file=.env scripts/migrate.mjs
node --env-file=.env server.js
```

Open [http://127.0.0.1:4174](http://127.0.0.1:4174/). Use the full Compose stack above when you need background jobs such as local verification email delivery.

## Use ManaBinder

### 1. Create and verify an account

Open **Login** and fill in **Create Account** with an email address, a site-wide nickname, and a password of at least 10 characters. Click **Create account** and open the verification link before requesting a trade.

![Login and Create Account forms, including the email, nickname, and password fields](docs/screenshots/account.png)

The local Docker stack writes verification messages to files. List them with the first command, then replace `<filename>.json` with the file for your test address and open its `url` in the browser.

```sh
docker compose -p manabinder-local --env-file .env.services -f compose.services.yaml exec worker ls /mail
docker compose -p manabinder-local --env-file .env.services -f compose.services.yaml exec worker cat "/mail/<filename>.json"
```

### 2. Add a card to your private collection

Open **Profile** and find **Collection**. Search for a card, choose its printing and finish, then set the wear and quantity. You can enter a location to remember where you keep it. Click **Add to collection**.

For example, add two copies of **Sol Ring** and enter `Commander deck box` as the location. The new entry appears under **Collection**.

![The Collection panel showing two copies of Sol Ring in a Commander deck box](docs/screenshots/collection.png)

### 3. List a card in your public trade binder

Open **Binder** and search for a card you want to trade. Choose the printing and finish in the catalog result, set **Wear**, and add an optional **Public note**. Click **Add to binder** and check that the card appears under **My Binder**. You can remove a listing there when the card is no longer available.

![The Binder screen showing a search for Lightning Bolt and its listing under My Binder](docs/screenshots/binder.png)

### 4. Find a nearby binder and request a trade

1. Open **Stores**, search for a store, select it, and click **Save stores**. The current store list covers Massachusetts Wizards Play Network stores. Other players can see your selected stores alongside your public binder.
2. Add cards to **Profile → Looking For** if you want to filter for them. In **Trade**, pick a store and use **Show cards I want** to find matching public binders.
3. Click **Request** on a binder. Select the cards you want and what you are offering, then click **Send request**. Use **Trade inbox** to see the request and its status.
4. Arrange the meeting with the other player. After the exchange, both players click **Confirm physical handoff** in **Trade inbox** to complete the trade.

## Troubleshooting

| What you see | What to try |
| --- | --- |
| A verification email never arrives | The local stack saves it under `/mail` in the worker container. Run the commands under [Create and verify an account](#1-create-and-verify-an-account). If the link expired, use **Profile → Resend verification email** and open the newest message. |
| **No matching public binders** | Clear **Show cards I want** and set **Store** to **All stores**. On a fresh local database, create a second test account and add a public binder listing to see it from your first account. |
| The browser cannot connect | Check that Docker is running and run `docker compose -p manabinder-local --env-file .env.services -f compose.services.yaml ps -a`. Check the `edge` and `api` services, then confirm that you opened `http://127.0.0.1:8080`. |
| The API is unhealthy because the bundled catalog is over 180 days old | Run `node scripts/import-scryfall-cards.mjs` from the repository root to refresh the card catalog, then rerun the Compose startup command with `--build`. |

## Features and roadmap

- **Private collection and public binder.** Track cards and storage locations privately. Publish the individual cards you are willing to trade.
- **Local trading.** Browse store-based binders, find wanted cards, and request trades that complete after an in-person exchange. Trade quotes use on-demand price estimates.
- **Running costs.** See annual operating costs and the contributions received so far in the **Running costs** tab.
- **Planned.** Camera-based card scanning, more advanced matching such as multi-player trades, and in-app meetup scheduling.

## Public API access

ManaBinder uses cookie-based sessions and stores passwords as salted scrypt hashes. The catalog, binders, private collection, wanted list, and trade quotes have separate API routes and access rules. See the [API reference](docs/API.md) for endpoints and authorization requirements.

ManaBinder uses **Scryfall** for card catalog and pricing data and the **Wizards Play Network** store locator for Massachusetts store data. The local stack uses **RabbitMQ** for background jobs and **Prometheus** for monitoring. See the [local services guide](docs/DISTRIBUTED.md) for details.

### Contributing

The project is currently closed to outside contributions.

### License

No license has been specified.
