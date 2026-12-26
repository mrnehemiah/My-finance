-- My Finance AI Action Approval Center
-- User-owned proposals and immutable audit events. No bank or payment integrations.
CREATE TABLE IF NOT EXISTS public.ai_action_proposals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id text NOT NULL DEFAULT auth.user_id(),
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
 summary text NOT NULL CHECK(length(summary) BETWEEN 1 AND 4000),
 status text NOT NULL DEFAULT 'pending_confirmation' CHECK(status IN ('pending_confirmation','executed','cancelled','expired','undone','failed')),
 before_data jsonb NOT NULL,
 after_data jsonb NOT NULL,
 expected_updated_at timestamptz NOT NULL,
 executed_updated_at timestamptz,
 expires_at timestamptz NOT NULL DEFAULT(now()+interval '30 minutes'),
 created_at timestamptz NOT NULL DEFAULT now(),
 approved_at timestamptz,
 executed_at timestamptz,
 cancelled_at timestamptz,
 undone_at timestamptz
);

-- Keep workspace timestamps current so optimistic action previews detect ordinary cloud-sync edits.
CREATE OR REPLACE FUNCTION public.mf_touch_workspace_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $mf$ BEGIN NEW.updated_at:=clock_timestamp(); RETURN NEW; END $mf$;
DROP TRIGGER IF EXISTS trg_mf_workspace_updated_at ON public.my_finance_user_data;
CREATE TRIGGER trg_mf_workspace_updated_at BEFORE UPDATE ON public.my_finance_user_data FOR EACH ROW EXECUTE FUNCTION public.mf_touch_workspace_updated_at();
REVOKE ALL ON FUNCTION public.mf_touch_workspace_updated_at() FROM PUBLIC;

CREATE INDEX IF NOT EXISTS ai_action_proposals_user_created_idx ON public.ai_action_proposals(user_id,created_at DESC);
ALTER TABLE public.ai_action_proposals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_action_proposals_user_read ON public.ai_action_proposals;
CREATE POLICY ai_action_proposals_user_read ON public.ai_action_proposals FOR SELECT TO authenticated USING(user_id=(SELECT auth.user_id()));
REVOKE ALL ON public.ai_action_proposals FROM PUBLIC,authenticated;
GRANT SELECT ON public.ai_action_proposals TO authenticated;

CREATE TABLE IF NOT EXISTS public.ai_action_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 proposal_id uuid NOT NULL REFERENCES public.ai_action_proposals(id) ON DELETE RESTRICT,
 user_id text NOT NULL DEFAULT auth.user_id(),
 event_type text NOT NULL CHECK(event_type IN ('prepared','approved_and_executed','cancelled','undone','expired','failed')),
 before_data jsonb,
 after_data jsonb,
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_action_audit_user_created_idx ON public.ai_action_audit(user_id,created_at DESC);
ALTER TABLE public.ai_action_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_action_audit_user_read ON public.ai_action_audit;
CREATE POLICY ai_action_audit_user_read ON public.ai_action_audit FOR SELECT TO authenticated USING(user_id=(SELECT auth.user_id()));
REVOKE ALL ON public.ai_action_audit FROM PUBLIC,authenticated;
GRANT SELECT ON public.ai_action_audit TO authenticated;

CREATE OR REPLACE FUNCTION public.create_ai_action_proposal(p_title text,p_summary text,p_after_data jsonb,p_expected_updated_at timestamptz)
RETURNS public.ai_action_proposals LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_user text:=auth.user_id(); v_before jsonb; v_updated timestamptz; v_row public.ai_action_proposals;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 IF p_after_data IS NULL OR jsonb_typeof(p_after_data)<>'object' THEN RAISE EXCEPTION 'Proposed workspace must be a JSON object'; END IF;
 IF length(trim(coalesce(p_title,''))) NOT BETWEEN 1 AND 160 OR length(trim(coalesce(p_summary,''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Invalid proposal title or summary'; END IF;
 SELECT data,updated_at INTO v_before,v_updated FROM public.my_finance_user_data WHERE user_id=v_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Workspace not found'; END IF;
 IF p_expected_updated_at IS NULL OR p_expected_updated_at<>v_updated THEN RAISE EXCEPTION 'Workspace changed. Refresh before preparing this action.' USING ERRCODE='40001'; END IF;
 IF (p_after_data-ARRAY['transactions','budgets','goals','debts','payments','categories']) IS DISTINCT FROM (v_before-ARRAY['transactions','budgets','goals','debts','payments','categories']) THEN RAISE EXCEPTION 'Only financial record sections may be changed by an AI action'; END IF;
 IF pg_column_size(p_after_data)>2000000 THEN RAISE EXCEPTION 'Proposed workspace is too large'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['transactions','budgets','goals','debts','payments','categories']) k WHERE p_after_data?k AND jsonb_typeof(p_after_data->k)<>'array') THEN RAISE EXCEPTION 'Financial record sections must be arrays'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_after_data) e WHERE e.key=ANY(ARRAY['transactions','budgets','goals','debts','payments','categories']) AND jsonb_typeof(e.value)='array' AND EXISTS(SELECT 1 FROM jsonb_array_elements(e.value) item(value) WHERE jsonb_typeof(item.value)<>'object')) THEN RAISE EXCEPTION 'Every financial record must be a JSON object'; END IF;
 INSERT INTO public.ai_action_proposals(user_id,title,summary,before_data,after_data,expected_updated_at) VALUES(v_user,trim(p_title),trim(p_summary),v_before,p_after_data,v_updated) RETURNING * INTO v_row;
 INSERT INTO public.ai_action_audit(proposal_id,user_id,event_type,before_data,after_data,details) VALUES(v_row.id,v_user,'prepared',v_before,p_after_data,jsonb_build_object('expires_at',v_row.expires_at));
 RETURN v_row;
END $$;

CREATE OR REPLACE FUNCTION public.approve_ai_action_proposal(p_proposal_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_user text:=auth.user_id(); v public.ai_action_proposals; v_new_updated timestamptz;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 SELECT * INTO v FROM public.ai_action_proposals WHERE id=p_proposal_id AND user_id=v_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Proposal not found'; END IF;
 IF v.status<>'pending_confirmation' THEN RAISE EXCEPTION 'Proposal is not awaiting confirmation'; END IF;
 IF v.expires_at<=now() THEN
  UPDATE public.ai_action_proposals SET status='expired' WHERE id=v.id;
  INSERT INTO public.ai_action_audit(proposal_id,user_id,event_type) VALUES(v.id,v_user,'expired');
  RETURN jsonb_build_object('success',false,'status','expired','error','Proposal expired. Prepare it again.');
 END IF;
 UPDATE public.my_finance_user_data SET data=v.after_data,updated_at=clock_timestamp() WHERE user_id=v_user AND updated_at=v.expected_updated_at RETURNING updated_at INTO v_new_updated;
 IF NOT FOUND THEN RAISE EXCEPTION 'Workspace changed since preview. No changes were applied; refresh and prepare again.' USING ERRCODE='40001'; END IF;
 UPDATE public.ai_action_proposals SET status='executed',approved_at=now(),executed_at=now(),executed_updated_at=v_new_updated WHERE id=v.id;
 INSERT INTO public.ai_action_audit(proposal_id,user_id,event_type,before_data,after_data,details) VALUES(v.id,v_user,'approved_and_executed',v.before_data,v.after_data,jsonb_build_object('workspace_updated_at',v_new_updated));
 RETURN jsonb_build_object('success',true,'proposal_id',v.id,'status','executed','workspace_updated_at',v_new_updated,'workspace',v.after_data);
END $$;

CREATE OR REPLACE FUNCTION public.cancel_ai_action_proposal(p_proposal_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_user text:=auth.user_id(); v public.ai_action_proposals;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 SELECT * INTO v FROM public.ai_action_proposals WHERE id=p_proposal_id AND user_id=v_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Proposal not found'; END IF;
 IF v.status<>'pending_confirmation' THEN RAISE EXCEPTION 'Only pending proposals can be cancelled'; END IF;
 UPDATE public.ai_action_proposals SET status='cancelled',cancelled_at=now() WHERE id=v.id;
 INSERT INTO public.ai_action_audit(proposal_id,user_id,event_type) VALUES(v.id,v_user,'cancelled');
 RETURN jsonb_build_object('success',true,'proposal_id',v.id,'status','cancelled');
END $$;

CREATE OR REPLACE FUNCTION public.undo_ai_action_proposal(p_proposal_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_user text:=auth.user_id(); v public.ai_action_proposals; v_new_updated timestamptz;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 SELECT * INTO v FROM public.ai_action_proposals WHERE id=p_proposal_id AND user_id=v_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Proposal not found'; END IF;
 IF v.status<>'executed' THEN RAISE EXCEPTION 'Only executed proposals can be undone'; END IF;
 UPDATE public.my_finance_user_data SET data=v.before_data,updated_at=clock_timestamp() WHERE user_id=v_user AND data=v.after_data RETURNING updated_at INTO v_new_updated;
 IF NOT FOUND THEN RAISE EXCEPTION 'Workspace has changed since this action. Automatic undo is unsafe; no changes were applied.' USING ERRCODE='40001'; END IF;
 UPDATE public.ai_action_proposals SET status='undone',undone_at=now() WHERE id=v.id;
 INSERT INTO public.ai_action_audit(proposal_id,user_id,event_type,before_data,after_data,details) VALUES(v.id,v_user,'undone',v.after_data,v.before_data,jsonb_build_object('workspace_updated_at',v_new_updated));
 RETURN jsonb_build_object('success',true,'proposal_id',v.id,'status','undone','workspace_updated_at',v_new_updated,'workspace',v.before_data);
END $$;

REVOKE ALL ON FUNCTION public.create_ai_action_proposal(text,text,jsonb,timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_ai_action_proposal(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cancel_ai_action_proposal(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.undo_ai_action_proposal(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_ai_action_proposal(text,text,jsonb,timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_ai_action_proposal(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_ai_action_proposal(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.undo_ai_action_proposal(uuid) TO authenticated;
