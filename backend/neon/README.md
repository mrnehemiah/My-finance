# My Finance notification delivery

This backend is built on the existing Neon Auth + Neon Data API + Neon Functions stack. It does not introduce Supabase or replace the current sign-in provider.

## Function

`functions/mfnotify/index.mjs` exposes:
- `GET /config`: VAPID public key and provider readiness.
- `POST /subscribe`: validates and stores the signed-in user's browser push subscription.
- `DELETE /subscribe` and `DELETE /subscriptions`: remove one or all subscriptions owned by the signed-in user.
- `POST /push`: sends an encrypted Web Push message only to the signed-in user's subscriptions.
- `POST /email`: sends a notification only to the verified email claim of the signed-in user, once the email provider is configured.

Every private route verifies the Neon Auth Ed25519 JWT against the branch's injected JWKS and checks the issuer. Data API requests carry the same user JWT and are additionally scoped by RLS. Push endpoints are restricted to known browser push services to prevent arbitrary server-side fetches.

## Database

Apply `migrations/20261226_notification_delivery.sql` to the My Finance Neon production branch. It creates:
- RLS-protected push subscriptions, with browser writes restricted to an authenticated RPC.
- RLS-protected email delivery metadata.
- A per-user email reservation function capped at five attempts per hour.

The migration stores no notification body, email address, or financial transaction details.

## Neon Function configuration

Set these as Function config values:
- `DATA_API_URL`: the branch's Neon Data API URL ending in `/rest/v1`.
- `APP_ORIGINS`: comma-separated trusted browser origins.
- `VAPID_SUBJECT`: the app's contact URL.

Set these as write-only Function secrets:
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `RESEND_API_KEY` (only after Resend is selected and configured).

Set `EMAIL_FROM` as a Function config value only after the sender domain/address is verified by Resend. Never commit secret values.

Neon injects `NEON_AUTH_JWKS_URL` and `NEON_AUTH_BASE_URL` when Managed Better Auth is enabled on the branch.

## Email readiness

Push is independent of email. Email remains disabled in the app until both `RESEND_API_KEY` and `EMAIL_FROM` exist on the production function. The account JWT must contain a verified email claim. The sender must be verified with Resend before enabling delivery.
