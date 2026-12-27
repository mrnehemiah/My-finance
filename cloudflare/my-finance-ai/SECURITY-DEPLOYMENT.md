# My Finance AI Worker — P1 security deployment checklist

This document records configuration prerequisites for the reviewed Worker source. It does not deploy or change any Cloudflare resource.

## Read-only production finding (2026-12-27)

The active Worker deployment inspected during the P1 audit was deployment
`93f3ec04-48b5-44c3-a567-ce23ec8cda7b`. Its active script included general chat,
My Finance help and structured action proposals, but its JWT verifier did not
validate the `aud` claim and it did not enforce per-user rate limiting.

The active Worker settings exposed only the Workers AI binding named `AI`.
No `AUTH_AUDIENCE` variable or `AI_RATE_LIMIT` binding was present in the
read-only settings response. The source in this repository had the newer
audience/rate-limit checks but had lost the deployed general-chat/action-proposal
features. This branch reconciles those code paths.

## Required configuration before a separately approved deployment

The reviewed source intentionally fails closed unless both controls are configured:

1. `AUTH_AUDIENCE`: set to the exact audience claim issued in the signed Neon Auth
   access token used by My Finance. Do not guess this value from the issuer URL.
   Confirm it from a controlled, non-production token inspection before release.
2. `AI_RATE_LIMIT`: add a Cloudflare Workers Rate Limiting binding keyed by the
   authenticated `sub` claim. Select and document a per-user threshold appropriate
   to the AI cost budget before deployment.
3. Keep the existing Workers AI binding `AI` and the exact production origin allowlist.
4. Verify that the JWT issuer and JWKS URL match the Neon Auth project before release.

Do not copy token values, private keys, API secrets or user financial records into
this document, GitHub Actions logs or test fixtures.

## Action approval requirements

- The browser reads the latest authenticated workspace and `updated_at`.
- The browser creates a short-lived proposal through the authenticated RPC.
- The database validates one allowlisted scalar-field edit to one existing record.
- Approval is a separate authenticated RPC; optimistic timestamp matching prevents
  stale previews from overwriting newer cloud data.
- Every prepared, executed, cancelled, expired or undone event is audited.
- The frontend does not fall back to local-only edits if the secure RPC is missing.
- The base migration `20261226_ai_action_approval_center.sql` and the hardening migration
  `20261227_harden_ai_action_proposals.sql` are both review-only in this PR sequence.
  Neither has **not** been applied to Neon or any other database.

## Release boundary

This PR changes GitHub source and adds tests only. It does not deploy the Worker,
change Worker variables/bindings/secrets, modify Neon schema/data/Auth/RLS, or
publish the GitHub Pages site. Each of those operations requires separate approval.