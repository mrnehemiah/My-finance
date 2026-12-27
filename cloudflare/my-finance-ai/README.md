# My Finance AI Worker

This folder contains the source extracted from the active `my-finance-ai` Worker, with security hardening prepared for review. It is **not deployed** by this repository change.

## Required bindings before deployment

The Worker now fails closed unless both bindings are configured:

- `AUTH_AUDIENCE`: the exact audience claim issued in a real access token by this My Finance Neon Auth instance. Confirm the value from a test token issued by the configured Auth project; do not guess it. If the token has an array-valued `aud`, one configured comma-separated value must match.
- `AI_RATE_LIMIT`: a Cloudflare Rate Limiting binding. Configure it with a per-user key (the Worker uses the verified JWT subject as `key`) and a product-approved request threshold/window.

Do not deploy this source until the expected audience is verified and both bindings are configured. Missing configuration returns HTTP 503 rather than silently allowing unbounded requests.

## Deployment safety

- No production Worker, Auth settings, database schema, user data, or secrets were changed by preparing this source.
- Preserve the existing Worker name, AI bindings, and environment variables when creating a reviewed version.
- Test successful login, invalid audience, expired token, missing rate-limit binding, rate-limited requests, normal AI response, document analysis, and image analysis before promotion.
