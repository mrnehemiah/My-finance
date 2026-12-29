const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const sql = fs.readFileSync(path.join(root, "backend/neon/migrations/20261229_shared_budget.sql"), "utf8");
const periodSql = fs.readFileSync(path.join(root, "backend/neon/migrations/20261229143300_shared_budget_period_spend.sql"), "utf8");
const ui = fs.readFileSync(path.join(root, "shared-budget.js"), "utf8");
const runtime = fs.readFileSync(path.join(root, "workspace-runtime.mjs"), "utf8");
const html = fs.readFileSync(path.join(root, "budget.html"), "utf8");

test("shared budgets use isolated tables and do not rewrite personal workspace data", () => {
  for (const table of [
    "my_finance_shared_budgets",
    "my_finance_shared_budget_members",
    "my_finance_shared_budget_invitations",
    "my_finance_shared_budget_expenses"
  ]) assert.match(sql, new RegExp("CREATE TABLE IF NOT EXISTS public\\." + table));
  assert.doesNotMatch(sql, /\b(DROP|TRUNCATE)\s+(TABLE|public\.my_finance_user_data)\b/i);
  assert.doesNotMatch(sql, /UPDATE\s+public\.my_finance_user_data/i);
});

test("shared data tables enable RLS and deny direct authenticated table access", () => {
  for (const table of [
    "my_finance_shared_budgets",
    "my_finance_shared_budget_members",
    "my_finance_shared_budget_invitations",
    "my_finance_shared_budget_expenses"
  ]) {
    assert.match(sql, new RegExp("ALTER TABLE public\\." + table + " ENABLE ROW LEVEL SECURITY"));
    assert.match(sql, new RegExp("REVOKE ALL ON TABLE public\\." + table + " FROM PUBLIC, anonymous, authenticated"));
  }
});

test("only owners can invite or remove members", () => {
  assert.match(sql, /role='owner'\) THEN\s+RAISE EXCEPTION 'Only the budget owner can invite members'/);
  assert.match(sql, /role='owner'\) THEN\s+RAISE EXCEPTION 'Only the budget owner can remove members'/);
  assert.match(sql, /p_user_id=uid/);
});

test("invitation acceptance requires a verified Neon Auth email matching the invitation", () => {
  assert.match(sql, /neon_auth\."user" u WHERE u\.id::text=uid AND u\."emailVerified" IS TRUE/);
  assert.match(sql, /lower\(email\)=user_email AND status='pending' AND expires_at>now\(\)/);
});

test("budget settings remain owner-controlled and shared expense dates stay within the budget window", () => {
  assert.match(sql, /mf_shared_budget_update[\s\S]*?role='owner'[\s\S]*?Only the budget owner can change budget settings/);
  assert.match(sql, /p_spent_on>=start_date AND \(end_date IS NULL OR p_spent_on<=end_date\)/);
  assert.match(ui, /data-sbud-settings-form/);
  assert.match(ui, /mf_shared_budget_update/);
  assert.match(sql, /Currency cannot be changed after shared expenses have been recorded/);
});

test("members can add and read shared expenses only after membership checks", () => {
  assert.match(sql, /mf_shared_budget_add_expense[\s\S]*?WHERE budget_id=p_budget_id AND user_id=uid/);
  assert.match(sql, /mf_shared_budget_expenses_list[\s\S]*?WHERE budget_id=p_budget_id AND user_id=uid/);
  assert.match(ui, /mf_shared_budget_add_expense/);
  assert.match(ui, /mf_shared_budget_expenses_list/);
});

test("shared budget client uses authenticated RPCs and never saves to personal workspace collections", () => {
  assert.match(ui, /api\.getToken\(\)/);
  assert.match(ui, /api\.dataApiUrl\s*\+\s*"\/rpc\/"\s*\+\s*name/);
  assert.doesNotMatch(ui, /api\.save\s*\(/);
  assert.doesNotMatch(ui, /api\.state\.(transactions|budgets|goals|debts|payments)\s*=/);
  assert.match(runtime, /getToken};/);
  assert.match(html, /shared-budget\.js/);
});

test("Shared Budget usage totals are calculated inside the current configured period", () => {
  assert.match(periodSql, /CREATE OR REPLACE FUNCTION public\.mf_shared_budget_list\(\)/);
  assert.match(periodSql, /WHEN 'weekly' THEN date_trunc\('week', CURRENT_DATE::timestamp\)::date/);
  assert.match(periodSql, /WHEN 'monthly' THEN date_trunc\('month', CURRENT_DATE::timestamp\)::date/);
  assert.match(periodSql, /WHEN 'quarterly' THEN date_trunc\('quarter', CURRENT_DATE::timestamp\)::date/);
  assert.match(periodSql, /date_trunc\('year', CURRENT_DATE::timestamp\)::date/);
  assert.match(periodSql, /GREATEST\(b\.start_date/);
  assert.match(periodSql, /LEAST\(COALESCE\(b\.end_date/);
  assert.match(periodSql, /GRANT EXECUTE ON FUNCTION public\.mf_shared_budget_list\(\) TO authenticated/);
  assert.doesNotMatch(periodSql, /\b(DROP|TRUNCATE)\s+(TABLE|public\.my_finance_user_data)\b/i);
});

test("Shared Budget expense defaults use the local calendar date rather than UTC", () => {
  assert.match(ui, /const dateToday = \(\) => \{ const now = new Date\(\); return \[now\.getFullYear\(\),String\(now\.getMonth\(\)\+1\)\.padStart\(2,"0"\),String\(now\.getDate\(\)\)\.padStart\(2,"0"\)\]\.join\("-"\); \};/);
  assert.doesNotMatch(ui, /dateToday\s*=\s*\(\)\s*=>\s*new Date\(\)\.toISOString\(\)/);
});
