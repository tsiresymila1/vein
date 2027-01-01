# Radicle, a seed shop

A complete shop with VeinJs: a catalogue, a cart, orders, payments, a back office and an API.

```sh
git clone https://github.com/tsiresymila1/vein && cd vein/examples/shop/web
cp .env.example .env    # and put your address after ADMIN_EMAIL=
vein dev
```

Open http://localhost:3000, buy something, and pay on the test page. For the back office, join with the address of `ADMIN_EMAIL` and open the link that appears in the terminal. Then `/admin` is yours.

## What to look at

| | |
|---|---|
| [`web/models.blood`](web/models.blood) | the tables, with rules that the database itself keeps |
| [`web/orders.blood`](web/orders.blood) | placing, paying, shipping and cancelling |
| [`web/catalog.blood`](web/catalog.blood) | search, filters, pages by cursor, and the numbers of the dashboard |
| [`web/pay.blood`](web/pay.blood) | Stripe Checkout in 50 lines |
| [`web/app/api/v1/`](web/app/api/v1) | the API, with a signed webhook. Its page is at `/api/v1/docs` |
| [`web/web_tests.blood`](web/web_tests.blood) | `vein test 'web.*'` |

## What a shop has to get right

- **Nothing is sold twice.** Stock goes down in the statement that checks it. Thirty people after the last seven packets: seven get one.
- **One click, one order.** The form and the API name each order themselves. The same name again gives the same order.
- **Paid means that Stripe said so**, with its signature. The browser that comes back proves nothing, and the same message twice changes nothing.
- **Nobody paid?** After 35 minutes a job cancels the order and puts the packets back. A payment that still comes is marked for a refund.
- **Prices come from the database**, never from the cart, which is a cookie that anyone can change.
- **Each page and action of the back office asks who is there.** A layout protects neither.

## Before you sell something

Fill in `.env`: `STRIPE_KEY`, `STRIPE_HOOK_SECRET`, `MAIL_KEY`, `SITE_URL`, and `DATABASE_URL` for Postgres. Taxes, shipping costs, returns and the legal pages of your country aren't here.
