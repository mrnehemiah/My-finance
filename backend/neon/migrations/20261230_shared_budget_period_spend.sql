-- Correct Shared Budget "spent" totals to reflect the current configured period.
-- This is an additive function replacement; it does not alter or delete user records.

CREATE OR REPLACE FUNCTION public.mf_shared_budget_list()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id',b.id,'name',b.name,'currency',b.currency,'limitAmount',b.limit_amount,
      'period',b.period,'startDate',b.start_date,'endDate',b.end_date,'status',b.status,
      'role',m.role,'memberCount',(SELECT count(*) FROM public.my_finance_shared_budget_members mm WHERE mm.budget_id=b.id),
      'spent',(
        SELECT COALESCE(sum(e.amount),0)
        FROM public.my_finance_shared_budget_expenses e
        WHERE e.budget_id=b.id
          AND e.spent_on >= GREATEST(b.start_date, CASE b.period
            WHEN 'weekly' THEN date_trunc('week', CURRENT_DATE::timestamp)::date
            WHEN 'monthly' THEN date_trunc('month', CURRENT_DATE::timestamp)::date
            WHEN 'quarterly' THEN date_trunc('quarter', CURRENT_DATE::timestamp)::date
            ELSE date_trunc('year', CURRENT_DATE::timestamp)::date
          END)
          AND e.spent_on <= LEAST(COALESCE(b.end_date, CASE b.period
            WHEN 'weekly' THEN (date_trunc('week', CURRENT_DATE::timestamp) + interval '1 week - 1 day')::date
            WHEN 'monthly' THEN (date_trunc('month', CURRENT_DATE::timestamp) + interval '1 month - 1 day')::date
            WHEN 'quarterly' THEN (date_trunc('quarter', CURRENT_DATE::timestamp) + interval '3 months - 1 day')::date
            ELSE (date_trunc('year', CURRENT_DATE::timestamp) + interval '1 year - 1 day')::date
          END), CASE b.period
            WHEN 'weekly' THEN (date_trunc('week', CURRENT_DATE::timestamp) + interval '1 week - 1 day')::date
            WHEN 'monthly' THEN (date_trunc('month', CURRENT_DATE::timestamp) + interval '1 month - 1 day')::date
            WHEN 'quarterly' THEN (date_trunc('quarter', CURRENT_DATE::timestamp) + interval '3 months - 1 day')::date
            ELSE (date_trunc('year', CURRENT_DATE::timestamp) + interval '1 year - 1 day')::date
          END)
      )
    ) ORDER BY b.created_at DESC
  ),'[]'::jsonb) INTO result
  FROM public.my_finance_shared_budget_members m
  JOIN public.my_finance_shared_budgets b ON b.id=m.budget_id
  WHERE m.user_id=uid;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.mf_shared_budget_list() FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_list() TO authenticated;
