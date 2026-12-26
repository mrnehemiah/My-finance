-- My Finance notification delivery infrastructure.
-- Apply to the My Finance Neon production branch after reviewing the PR.

CREATE TABLE IF NOT EXISTS public.my_finance_notification_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT auth.user_id(),
  endpoint text NOT NULL UNIQUE CHECK (length(endpoint) <= 2048),
  p256dh text NOT NULL CHECK (length(p256dh) <= 256),
  auth text NOT NULL CHECK (length(auth) <= 256),
  expiration_time bigint,
  user_agent text CHECK (length(user_agent) <= 512),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz
);

CREATE INDEX IF NOT EXISTS my_finance_notification_subscriptions_user_idx
  ON public.my_finance_notification_subscriptions (user_id, created_at DESC);

ALTER TABLE public.my_finance_notification_subscriptions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'my_finance_notification_subscriptions'
      AND policyname = 'my_finance_notification_subscriptions_owner'
  ) THEN
    CREATE POLICY my_finance_notification_subscriptions_owner
      ON public.my_finance_notification_subscriptions
      FOR ALL TO authenticated
      USING (user_id = (SELECT auth.user_id()))
      WITH CHECK (user_id = (SELECT auth.user_id()));
  END IF;
END
$$;

REVOKE ALL ON TABLE public.my_finance_notification_subscriptions FROM PUBLIC, anonymous;
GRANT SELECT, DELETE ON TABLE public.my_finance_notification_subscriptions TO authenticated;

-- Only this authenticated, identity-bound RPC may create or transfer a
-- browser subscription. The browser cannot directly insert/update endpoints.
CREATE OR REPLACE FUNCTION public.save_my_finance_notification_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_expiration_time bigint DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE current_user_id text := auth.user_id();
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_endpoint IS NULL OR length(p_endpoint) > 2048
     OR p_p256dh IS NULL OR length(p_p256dh) > 256
     OR p_auth IS NULL OR length(p_auth) > 256
     OR (p_user_agent IS NOT NULL AND length(p_user_agent) > 512) THEN
    RAISE EXCEPTION 'Invalid push subscription';
  END IF;
  INSERT INTO public.my_finance_notification_subscriptions
    (user_id, endpoint, p256dh, auth, expiration_time, user_agent, updated_at)
  VALUES
    (current_user_id, p_endpoint, p_p256dh, p_auth, p_expiration_time, p_user_agent, now())
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        expiration_time = EXCLUDED.expiration_time,
        user_agent = EXCLUDED.user_agent,
        updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.save_my_finance_notification_subscription(text, text, text, bigint, text) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.save_my_finance_notification_subscription(text, text, text, bigint, text) TO authenticated;

-- Store only email-delivery metadata, never notification content or addresses.
CREATE TABLE IF NOT EXISTS public.my_finance_notification_email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT auth.user_id(),
  attempted_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'sent', 'failed')),
  provider_message_id text
);

CREATE INDEX IF NOT EXISTS my_finance_notification_email_log_user_time_idx
  ON public.my_finance_notification_email_log (user_id, attempted_at DESC);

ALTER TABLE public.my_finance_notification_email_log ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'my_finance_notification_email_log'
      AND policyname = 'my_finance_notification_email_log_owner'
  ) THEN
    CREATE POLICY my_finance_notification_email_log_owner
      ON public.my_finance_notification_email_log
      FOR ALL TO authenticated
      USING (user_id = (SELECT auth.user_id()))
      WITH CHECK (user_id = (SELECT auth.user_id()));
  END IF;
END
$$;

REVOKE ALL ON TABLE public.my_finance_notification_email_log FROM PUBLIC, anonymous;
GRANT SELECT, INSERT, UPDATE ON TABLE public.my_finance_notification_email_log TO authenticated;

-- Atomic per-user quota: at most five transactional notification emails/hour.
CREATE OR REPLACE FUNCTION public.reserve_my_finance_notification_email_slot()
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
AS $$
DECLARE current_user_id text := auth.user_id();
DECLARE reserved_id uuid;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(current_user_id, 0));
  IF (
    SELECT count(*)
    FROM public.my_finance_notification_email_log
    WHERE user_id = current_user_id
      AND attempted_at > now() - interval '1 hour'
  ) >= 5 THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.my_finance_notification_email_log (user_id)
  VALUES (current_user_id)
  RETURNING id INTO reserved_id;
  RETURN reserved_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_my_finance_notification_email_slot() FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.reserve_my_finance_notification_email_slot() TO authenticated;
