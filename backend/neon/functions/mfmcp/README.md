# My Finance MCP Server

A read-only Model Context Protocol server hosted on Neon Functions and protected by Neon Managed Better Auth OAuth 2.1.

## Endpoint
`/mcp` — Streamable HTTP. OAuth access tokens are verified by `@neon/oauth`; the verified token subject is the only user identifier used in database queries.

## Read-only tools
- `get_finance_overview`
- `list_transactions`
- `list_budgets`
- `list_savings_goals`
- `list_debts`
- `list_planned_payments`
- `list_savings_contributions`

Every tool reads only `public.my_finance_user_data` for the authenticated token subject. User IDs are never accepted as tool arguments. No tool writes, edits, deletes, or initiates payments. Access events log only user ID, tool name, record count where applicable, and timestamp; no finance payload is logged.

## Required Function configuration
- `MCP_RESOURCE`: exact public `/mcp` URL for this function.
- Neon injects `DATABASE_URL` and `NEON_AUTH_BASE_URL` for the branch.

## Deploy
The first deployment establishes the Function URL. Set `MCP_RESOURCE` to that URL plus `/mcp`, then deploy again. Configure Neon Auth OAuth provider with the same MCP resource, the My Finance login and consent page URLs, and CIMD enabled. Keep dynamic client registration disabled unless a required client cannot use CIMD.
