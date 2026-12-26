# My Finance Notifications Delivery

The `mfnotify` Neon Function sends browser Web Push notifications and optional email alerts.

## Existing deployment

- Runtime: Node.js 24
- Endpoint: `https://br-old-block-boxqidvy-mfnotify.compute.c-11.us-east-2.aws.neon.tech`
- Browser push uses VAPID and the user-scoped `my_finance_notification_subscriptions` table.
- Email requires a verified Neon Auth account email.
- Email is limited to five notification messages per user per hour.

## Gmail SMTP configuration

The sender identity is configured as:

- `GMAIL_USER=mrnehemiah04@gmail.com`
- `EMAIL_FROM=My Finance <mrnehemiah04@gmail.com>`
- SMTP host: `smtp.gmail.com`
- Port: `465` with TLS

Add the following as a **Neon Function secret**, not a GitHub variable and not in chat:

- `GMAIL_APP_PASSWORD`: the Google App Password created for the sender account.

The Function reports email delivery as unavailable until that secret exists. Do not commit the App Password or print it in logs.

## Other required configuration

Keep the existing values:

- `APP_ORIGINS=https://mrnehemiah.github.io`
- `DATA_API_URL` — Neon Data API REST URL for the My Finance branch
- `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` — existing secrets
- `VAPID_SUBJECT=https://mrnehemiah.github.io/`

The function verifies Neon Auth JWTs, requires a verified recipient email, reserves a per-user rate-limit slot, and logs only delivery status and provider metadata. Notification message content and email addresses are not written to the delivery log.


## Email templates

The `/email` route sends a responsive, branded HTML email with a plain-text alternative (`multipart/alternative`). It selects a template by the notification `type`: `money`, `budget`, `debts`, `payments`, `goals`, `ai`, `reports`, or `security`. The frontend passes the notification category, priority, and timestamp with each email request. Dynamic titles and message bodies are HTML-escaped before rendering. The email includes the My Finance link, notification category, priority, local Tanzania timestamp, and a reminder that no payment or money movement is initiated.
