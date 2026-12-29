-- My Finance Shared Budget foundation.
-- Apply only after review and explicit production approval.
-- Shared records are isolated from my_finance_user_data and personal transactions.

CREATE TABLE IF NOT EXISTS public.my_finance_shared_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 100),
  currency text NOT NULL DEFAULT 'TZS' CHECK (currency ~ '^[A-Z]{3}$'),
  limit_amount numeric(18,2) NOT NULL CHECK (limit_amount > 0),
  period text NOT NULL DEFAULT 'monthly'
    CHECK (period IN ('weekly','monthly','quarterly','yearly')),
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  end_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS public.my_finance_shared_budget_members (
  budget_id uuid NOT NULL REFERENCES public.my_finance_shared_budgets(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (budget_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.my_finance_shared_budget_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id uuid NOT NULL REFERENCES public.my_finance_shared_budgets(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  invited_by text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','revoked','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_by text,
  accepted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS my_finance_shared_budget_active_invite_uq
  ON public.my_finance_shared_budget_invitations (budget_id, lower(email))
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS my_finance_shared_budget_member_user_idx
  ON public.my_finance_shared_budget_members (user_id, joined_at DESC);
CREATE TABLE IF NOT EXISTS public.my_finance_shared_budget_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id uuid NOT NULL REFERENCES public.my_finance_shared_budgets(id) ON DELETE CASCADE,
  created_by text NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  category text NOT NULL CHECK (length(btrim(category)) BETWEEN 1 AND 80),
  description text CHECK (description IS NULL OR length(description) <= 300),
  spent_on date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS my_finance_shared_budget_expense_date_idx
  ON public.my_finance_shared_budget_expenses (budget_id, spent_on DESC);

ALTER TABLE public.my_finance_shared_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.my_finance_shared_budget_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.my_finance_shared_budget_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.my_finance_shared_budget_expenses ENABLE ROW LEVEL SECURITY;

-- No direct table access. Authenticated users use narrowly scoped RPCs below.
REVOKE ALL ON TABLE public.my_finance_shared_budgets FROM PUBLIC, anonymous, authenticated;
REVOKE ALL ON TABLE public.my_finance_shared_budget_members FROM PUBLIC, anonymous, authenticated;
REVOKE ALL ON TABLE public.my_finance_shared_budget_invitations FROM PUBLIC, anonymous, authenticated;
REVOKE ALL ON TABLE public.my_finance_shared_budget_expenses FROM PUBLIC, anonymous, authenticated;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_create(
  p_name text,
  p_limit_amount numeric,
  p_period text DEFAULT 'monthly',
  p_currency text DEFAULT 'TZS',
  p_start_date date DEFAULT CURRENT_DATE,
  p_end_date date DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); bid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 100
     OR p_limit_amount IS NULL OR p_limit_amount <= 0
     OR p_period IS NULL OR p_period NOT IN ('weekly','monthly','quarterly','yearly')
     OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$'
     OR (p_end_date IS NOT NULL AND p_end_date < p_start_date) THEN
    RAISE EXCEPTION 'Invalid shared budget details';
  END IF;
  INSERT INTO public.my_finance_shared_budgets
    (owner_id,name,limit_amount,period,currency,start_date,end_date)
  VALUES (uid,btrim(p_name),p_limit_amount,p_period,p_currency,p_start_date,p_end_date)
  RETURNING id INTO bid;
  INSERT INTO public.my_finance_shared_budget_members(budget_id,user_id,role)
  VALUES (bid,uid,'owner');
  RETURN jsonb_build_object('id',bid,'name',btrim(p_name),'role','owner');
END;
$$;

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
      'spent',(SELECT COALESCE(sum(e.amount),0) FROM public.my_finance_shared_budget_expenses e WHERE e.budget_id=b.id AND e.spent_on>=b.start_date AND (b.end_date IS NULL OR e.spent_on<=b.end_date))
    ) ORDER BY b.created_at DESC
  ),'[]'::jsonb) INTO result
  FROM public.my_finance_shared_budget_members m
  JOIN public.my_finance_shared_budgets b ON b.id=m.budget_id
  WHERE m.user_id=uid;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_invite(p_budget_id uuid,p_email text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); invite_id uuid; clean_email text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  clean_email := lower(btrim(p_email));
  IF clean_email IS NULL OR clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(clean_email)>254 THEN
    RAISE EXCEPTION 'Enter a valid email address';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid AND role='owner') THEN
    RAISE EXCEPTION 'Only the budget owner can invite members';
  END IF;
  IF EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members m JOIN neon_auth."user" u ON u.id::text=m.user_id WHERE m.budget_id=p_budget_id AND lower(u.email)=clean_email) THEN
    RAISE EXCEPTION 'This user is already a member';
  END IF;
  INSERT INTO public.my_finance_shared_budget_invitations(budget_id,email,invited_by)
  VALUES(p_budget_id,clean_email,uid)
  ON CONFLICT (budget_id,lower(email)) WHERE status='pending'
  DO UPDATE SET invited_by=EXCLUDED.invited_by,created_at=now(),expires_at=now()+interval '7 days'
  RETURNING id INTO invite_id;
  RETURN jsonb_build_object('invitationId',invite_id,'email',clean_email,'status','pending','expiresInDays',7);
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_accept_invitation(p_invitation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); user_email text; bid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT lower(u.email) INTO user_email FROM neon_auth."user" u WHERE u.id::text=uid AND u."emailVerified" IS TRUE;
  IF user_email IS NULL OR user_email='' THEN RAISE EXCEPTION 'A verified account email is required'; END IF;
  SELECT budget_id INTO bid
  FROM public.my_finance_shared_budget_invitations
  WHERE id=p_invitation_id AND lower(email)=user_email AND status='pending' AND expires_at>now()
  FOR UPDATE;
  IF bid IS NULL THEN RAISE EXCEPTION 'Invitation is invalid, expired, or not addressed to this account'; END IF;
  INSERT INTO public.my_finance_shared_budget_members(budget_id,user_id,role)
  VALUES(bid,uid,'member') ON CONFLICT (budget_id,user_id) DO NOTHING;
  UPDATE public.my_finance_shared_budget_invitations
  SET status='accepted',accepted_by=uid,accepted_at=now()
  WHERE id=p_invitation_id;
  RETURN jsonb_build_object('budgetId',bid,'role','member','status','accepted');
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_invitations_list()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); user_email text; result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT lower(u.email) INTO user_email FROM neon_auth."user" u WHERE u.id::text=uid AND u."emailVerified" IS TRUE;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',i.id,'budgetId',i.budget_id,'budgetName',b.name,'email',i.email,
    'status',i.status,'expiresAt',i.expires_at,'createdAt',i.created_at
  ) ORDER BY i.created_at DESC),'[]'::jsonb) INTO result
  FROM public.my_finance_shared_budget_invitations i
  JOIN public.my_finance_shared_budgets b ON b.id=i.budget_id
  WHERE i.status='pending' AND i.expires_at>now()
    AND (i.invited_by=uid OR i.email=user_email);
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_remove_member(p_budget_id uuid,p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid AND role='owner') THEN
    RAISE EXCEPTION 'Only the budget owner can remove members';
  END IF;
  IF p_user_id=uid OR EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=p_user_id AND role='owner') THEN
    RAISE EXCEPTION 'The budget owner cannot be removed';
  END IF;
  DELETE FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=p_user_id AND role='member';
  IF NOT FOUND THEN RAISE EXCEPTION 'Member not found'; END IF;
  RETURN jsonb_build_object('budgetId',p_budget_id,'removedUserId',p_user_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_add_expense(
  p_budget_id uuid,p_amount numeric,p_category text,p_description text DEFAULT NULL,p_spent_on date DEFAULT CURRENT_DATE
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); expense_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid) THEN
    RAISE EXCEPTION 'You are not a member of this shared budget';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budgets WHERE id=p_budget_id AND status='active') THEN
    RAISE EXCEPTION 'Shared budget is not active';
  END IF;
  IF p_amount IS NULL OR p_amount<=0 OR p_amount>9999999999999999
     OR p_category IS NULL OR length(btrim(p_category)) NOT BETWEEN 1 AND 80
     OR (p_description IS NOT NULL AND length(p_description)>300)
     OR p_spent_on IS NULL THEN
    RAISE EXCEPTION 'Invalid shared expense details';
  END IF;
  INSERT INTO public.my_finance_shared_budget_expenses
    (budget_id,created_by,amount,category,description,spent_on)
  VALUES(p_budget_id,uid,p_amount,btrim(p_category),NULLIF(btrim(p_description),''),p_spent_on)
  RETURNING id INTO expense_id;
  RETURN jsonb_build_object('id',expense_id,'budgetId',p_budget_id,'amount',p_amount,'category',btrim(p_category),'spentOn',p_spent_on);
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_members_list(p_budget_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid) THEN
    RAISE EXCEPTION 'You are not a member of this shared budget';
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'userId',m.user_id,'role',m.role,'name',u.name,'email',u.email,'joinedAt',m.joined_at
  ) ORDER BY CASE WHEN m.role='owner' THEN 0 ELSE 1 END,m.joined_at),'[]'::jsonb) INTO result
  FROM public.my_finance_shared_budget_members m
  LEFT JOIN neon_auth."user" u ON u.id::text=m.user_id
  WHERE m.budget_id=p_budget_id;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_expenses_list(p_budget_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid) THEN
    RAISE EXCEPTION 'You are not a member of this shared budget';
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',e.id,'amount',e.amount,'category',e.category,'description',e.description,
    'spentOn',e.spent_on,'createdAt',e.created_at,'createdBy',e.created_by
  ) ORDER BY e.spent_on DESC,e.created_at DESC),'[]'::jsonb) INTO result
  FROM public.my_finance_shared_budget_expenses e WHERE e.budget_id=p_budget_id;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.mf_shared_budget_create(text,numeric,text,text,date,date) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_list() FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_invite(uuid,text) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_accept_invitation(uuid) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_invitations_list() FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_remove_member(uuid,text) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_add_expense(uuid,numeric,text,text,date) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_expenses_list(uuid) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_members_list(uuid) FROM PUBLIC, anonymous;

GRANT EXECUTE ON FUNCTION public.mf_shared_budget_create(text,numeric,text,text,date,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_invite(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_accept_invitation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_invitations_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_remove_member(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_add_expense(uuid,numeric,text,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_expenses_list(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_members_list(uuid) TO authenticated;

     OR (p_end_date IS NOT NULL AND p_end_date < p_start_date) THEN
    RAISE EXCEPTION 'Invalid shared budget details';
  END IF;
  INSERT INTO public.my_finance_shared_budgets
    (owner_id,name,limit_amount,period,currency,start_date,end_date)
  VALUES (uid,btrim(p_name),p_limit_amount,p_period,p_currency,p_start_date,p_end_date)
  RETURNING id INTO bid;
  INSERT INTO public.my_finance_shared_budget_members(budget_id,user_id,role)
  VALUES (bid,uid,'owner');
  RETURN jsonb_build_object('id',bid,'name',btrim(p_name),'role','owner');
END;
$$;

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
      'spent',(SELECT COALESCE(sum(e.amount),0) FROM public.my_finance_shared_budget_expenses e WHERE e.budget_id=b.id AND e.spent_on>=b.start_date AND (b.end_date IS NULL OR e.spent_on<=b.end_date))
    ) ORDER BY b.created_at DESC
  ),'[]'::jsonb) INTO result
  FROM public.my_finance_shared_budget_members m
  JOIN public.my_finance_shared_budgets b ON b.id=m.budget_id
  WHERE m.user_id=uid;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_invite(p_budget_id uuid,p_email text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); invite_id uuid; clean_email text;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  clean_email := lower(btrim(p_email));
  IF clean_email IS NULL OR clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(clean_email)>254 THEN
    RAISE EXCEPTION 'Enter a valid email address';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid AND role='owner') THEN
    RAISE EXCEPTION 'Only the budget owner can invite members';
  END IF;
  IF EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members m JOIN neon_auth."user" u ON u.id::text=m.user_id WHERE m.budget_id=p_budget_id AND lower(u.email)=clean_email) THEN
    RAISE EXCEPTION 'This user is already a member';
  END IF;
  INSERT INTO public.my_finance_shared_budget_invitations(budget_id,email,invited_by)
  VALUES(p_budget_id,clean_email,uid)
  ON CONFLICT (budget_id,lower(email)) WHERE status='pending'
  DO UPDATE SET invited_by=EXCLUDED.invited_by,created_at=now(),expires_at=now()+interval '7 days'
  RETURNING id INTO invite_id;
  RETURN jsonb_build_object('invitationId',invite_id,'email',clean_email,'status','pending','expiresInDays',7);
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_accept_invitation(p_invitation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); user_email text; bid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT lower(u.email) INTO user_email FROM neon_auth."user" u WHERE u.id::text=uid AND u."emailVerified" IS TRUE;
  IF user_email IS NULL OR user_email='' THEN RAISE EXCEPTION 'A verified account email is required'; END IF;
  SELECT budget_id INTO bid
  FROM public.my_finance_shared_budget_invitations
  WHERE id=p_invitation_id AND lower(email)=user_email AND status='pending' AND expires_at>now()
  FOR UPDATE;
  IF bid IS NULL THEN RAISE EXCEPTION 'Invitation is invalid, expired, or not addressed to this account'; END IF;
  INSERT INTO public.my_finance_shared_budget_members(budget_id,user_id,role)
  VALUES(bid,uid,'member') ON CONFLICT (budget_id,user_id) DO NOTHING;
  UPDATE public.my_finance_shared_budget_invitations
  SET status='accepted',accepted_by=uid,accepted_at=now()
  WHERE id=p_invitation_id;
  RETURN jsonb_build_object('budgetId',bid,'role','member','status','accepted');
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_invitations_list()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); user_email text; result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT lower(u.email) INTO user_email FROM neon_auth."user" u WHERE u.id::text=uid AND u."emailVerified" IS TRUE;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',i.id,'budgetId',i.budget_id,'budgetName',b.name,'email',i.email,
    'status',i.status,'expiresAt',i.expires_at,'createdAt',i.created_at
  ) ORDER BY i.created_at DESC),'[]'::jsonb) INTO result
  FROM public.my_finance_shared_budget_invitations i
  JOIN public.my_finance_shared_budgets b ON b.id=i.budget_id
  WHERE i.status='pending' AND i.expires_at>now()
    AND (i.invited_by=uid OR i.email=user_email);
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_remove_member(p_budget_id uuid,p_user_id text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid AND role='owner') THEN
    RAISE EXCEPTION 'Only the budget owner can remove members';
  END IF;
  IF p_user_id=uid OR EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=p_user_id AND role='owner') THEN
    RAISE EXCEPTION 'The budget owner cannot be removed';
  END IF;
  DELETE FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=p_user_id AND role='member';
  IF NOT FOUND THEN RAISE EXCEPTION 'Member not found'; END IF;
  RETURN jsonb_build_object('budgetId',p_budget_id,'removedUserId',p_user_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_add_expense(
  p_budget_id uuid,p_amount numeric,p_category text,p_description text DEFAULT NULL,p_spent_on date DEFAULT CURRENT_DATE
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); expense_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid) THEN
    RAISE EXCEPTION 'You are not a member of this shared budget';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budgets WHERE id=p_budget_id AND status='active') THEN
    RAISE EXCEPTION 'Shared budget is not active';
  END IF;
  IF p_amount IS NULL OR p_amount<=0 OR p_amount>9999999999999999
     OR p_category IS NULL OR length(btrim(p_category)) NOT BETWEEN 1 AND 80
     OR (p_description IS NOT NULL AND length(p_description)>300)
     OR p_spent_on IS NULL THEN
    RAISE EXCEPTION 'Invalid shared expense details';
  END IF;
  INSERT INTO public.my_finance_shared_budget_expenses
    (budget_id,created_by,amount,category,description,spent_on)
  VALUES(p_budget_id,uid,p_amount,btrim(p_category),NULLIF(btrim(p_description),''),p_spent_on)
  RETURNING id INTO expense_id;
  RETURN jsonb_build_object('id',expense_id,'budgetId',p_budget_id,'amount',p_amount,'category',btrim(p_category),'spentOn',p_spent_on);
END;
$$;

CREATE OR REPLACE FUNCTION public.mf_shared_budget_expenses_list(p_budget_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE uid text := auth.user_id(); result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.my_finance_shared_budget_members WHERE budget_id=p_budget_id AND user_id=uid) THEN
    RAISE EXCEPTION 'You are not a member of this shared budget';
  END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',e.id,'amount',e.amount,'category',e.category,'description',e.description,
    'spentOn',e.spent_on,'createdAt',e.created_at,'createdBy',e.created_by
  ) ORDER BY e.spent_on DESC,e.created_at DESC),'[]'::jsonb) INTO result
  FROM public.my_finance_shared_budget_expenses e WHERE e.budget_id=p_budget_id;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.mf_shared_budget_create(text,numeric,text,text,date,date) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_list() FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_invite(uuid,text) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_accept_invitation(uuid) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_invitations_list() FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_remove_member(uuid,text) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_add_expense(uuid,numeric,text,text,date) FROM PUBLIC, anonymous;
REVOKE ALL ON FUNCTION public.mf_shared_budget_expenses_list(uuid) FROM PUBLIC, anonymous;

GRANT EXECUTE ON FUNCTION public.mf_shared_budget_create(text,numeric,text,text,date,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_invite(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_accept_invitation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_invitations_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_remove_member(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_add_expense(uuid,numeric,text,text,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mf_shared_budget_expenses_list(uuid) TO authenticated;
