# desiloads.com

US–Canada freight load board with portable email/password accounts, MySQL persistence, Stripe subscription Checkout, customer portal, and signed Stripe webhooks.

## Local checks

```bash
npm ci
npm run check
npm test
npm run build
```

Copy `.env.example` values into your local environment or Railway variables. Never commit `.env` or expose Stripe secret keys to the browser.

## Railway deployment

- Add a MySQL service and a separate application service from this repository.
- Set the application's `DATABASE_URL` to the MySQL service's private connection URL.
- Optionally set `ADMIN_EMAILS` to a comma-separated list of owner email addresses.
- Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` to sandbox/test values first.
- `railway.json` builds the Dockerfile, applies reviewed migrations before deployment, starts `dist/boot.js`, and checks `/api/health`.
- Railway injects `PORT`; the server listens on that port automatically.

## Stripe webhook

Configure the endpoint as:

```text
https://YOUR-RAILWAY-DOMAIN/api/stripe/webhook
```

Use the four subscription events already required by the application: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`.

Do not enable live payments until real sandbox checkout, webhook synchronization, and customer-portal tests pass. Existing Kimi database records are backed up separately and are not embedded in this source archive.
