# Doorbell, a help desk for many companies

Each company opens a desk, asks its people in, and answers customers in one inbox. Customers need no account.

```sh
git clone https://github.com/tsiresymila1/vein && cd vein/examples/desk/web
cp .env.example .env
vein dev
```

Open http://localhost:3000, join, and open a desk. Its page **Inbox** shows the address where customers ask: open that in a second browser, and watch the question arrive. E-mails appear in the terminal.

## What to look at

| | |
|---|---|
| [`web/models.blood`](web/models.blood) | the tables. Each belongs to a company |
| [`web/desk.blood`](web/desk.blood) | who may see what, and what happens to a ticket |
| [`web/hooks.blood`](web/hooks.blood) | outgoing webhooks: written, signed, sent and tried again |
| [`web/app/d/[org]/`](web/app/d/%5Borg%5D) | inbox, ticket, reports, team and settings |
| [`web/app/api/v1/`](web/app/api/v1) | the API. Its page is at `/api/v1/docs` |
| [`web/web_tests.blood`](web/web_tests.blood) | `vein test 'web.*'` |

## What an app for many companies has to get right

- **One company never sees another.** Each page and action first finds the company of whoever asks, and looks for tickets only there. The tests try it with the other's address, with their numbers, and with a key.
- **A company that you aren't in looks like one that doesn't exist**: 404, and not 403. Tickets count from 1 in each, so their numbers tell nothing either.
- **Roles.** Members answer. Admins also change the team and the settings, but can't touch owners. The last owner can't leave.
- **Notes stay inside.** They reach neither the customer's page, nor an e-mail, nor a webhook.
- **No webhook gets lost.** It is written in the same transaction as what it tells of, and sent by a job: six times, with more time in between, while the other side is down.
- **Webhooks go out to the internet only**, and with TLS. Otherwise a customer could reach what is behind your firewall.
- **Strangers don't send mail through you.** The form is limited for each visitor and each address, and the first mail has nothing of what they wrote.

## Before others rely on it

Fill in `.env`: `SITE_URL`, `MAIL_KEY` and `DATABASE_URL` for Postgres. Files with a ticket, and answers by e-mail, aren't here: customers answer on the page that the mail leads to.
