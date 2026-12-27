-- My Finance Assistant feedback collection.
-- Prepared for review only; do not apply to production without separate approval.
CREATE TABLE IF NOT EXISTS public.my_finance_ai_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT auth.user_id(),
  response_id text CHECK (response_id IS NULL OR length(response_id) <= 120),
  vote text CHECK (vote IS NULL OR vote IN ('up', 'down')),
  rating smallint CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  feedback_type text NOT NULL DEFAULT 'general'
    CHECK (feedback_type IN ('general', 'incorrect', 'unclear', 'suggestion', 'correction')),
  comment text CHECK (comment IS NULL OR length(comment) <= 1200),
  correction text CHECK (correction IS NULL OR length(correction) <= 1200),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT my_finance_ai_feedback_has_signal
    CHECK (vote IS NOT NULL OR rating IS NOT NULL OR coalesce(length(trim(comment)), 0) > 0 OR coalesce(length(trim(correction)), 0) > 0)
);

CREATE INDEX IF NOT EXISTS my_finance_ai_feedback_owner_created_idx
  ON public.my_finance_ai_feedback (user_id, created_at DESC);

ALTER TABLE public.my_finance_ai_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS my_finance_ai_feedback_owner_read ON public.my_finance_ai_feedback;
CREATE POLICY my_finance_ai_feedback_owner_read
  ON public.my_finance_ai_feedback
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.user_id()));

DROP POLICY IF EXISTS my_finance_ai_feedback_owner_insert ON public.my_finance_ai_feedback;
CREATE POLICY my_finance_ai_feedback_owner_insert
  ON public.my_finance_ai_feedback
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.user_id()));

DROP POLICY IF EXISTS my_finance_ai_feedback_owner_delete ON public.my_finance_ai_feedback;
CREATE POLICY my_finance_ai_feedback_owner_delete
  ON public.my_finance_ai_feedback
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.user_id()));

REVOKE ALL ON TABLE public.my_finance_ai_feedback FROM PUBLIC, anonymous, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.my_finance_ai_feedback TO authenticated;
