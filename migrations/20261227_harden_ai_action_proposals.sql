-- P1 hardening for My Finance AI Action Approval Center.
-- REVIEW ONLY: this migration is intentionally not applied to any database.
-- Each proposal may change exactly one existing, allowlisted scalar field.
-- Inserts, deletes, identity changes, settings changes and multi-field edits are rejected.

CREATE OR REPLACE FUNCTION public.mf_ai_validate_workspace_edit(p_before jsonb,p_after jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path=pg_catalog,public
AS $mf$
DECLARE
 v_collection text;
 v_old jsonb;
 v_new jsonb;
 v_old_item jsonb;
 v_new_item jsonb;
 v_key text;
 v_allowed text[];
 v_index integer;
 v_old_len integer;
 v_new_len integer;
 v_changed_count integer:=0;
 v_value jsonb;
 v_text text;
BEGIN
 IF jsonb_typeof(p_before) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_after) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 IF pg_column_size(p_after)>2000000 THEN RETURN false; END IF;
 IF (p_before-ARRAY['transactions','budgets','goals','debts','payments','categories'])
    IS DISTINCT FROM
    (p_after-ARRAY['transactions','budgets','goals','debts','payments','categories']) THEN
   RETURN false;
 END IF;

 FOREACH v_collection IN ARRAY ARRAY['transactions','budgets','goals','debts','payments','categories'] LOOP
   v_old:=p_before->v_collection;
   v_new:=p_after->v_collection;
   IF v_old IS NOT DISTINCT FROM v_new THEN CONTINUE; END IF;
   IF jsonb_typeof(v_old) IS DISTINCT FROM 'array'
      OR jsonb_typeof(v_new) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
   v_old_len:=jsonb_array_length(v_old);
   v_new_len:=jsonb_array_length(v_new);
   IF v_old_len<>v_new_len THEN RETURN false; END IF;

   CASE v_collection
     WHEN 'transactions' THEN v_allowed:=ARRAY['date','type','category','amount','description','note'];
     WHEN 'budgets' THEN v_allowed:=ARRAY['category','period','limit'];
     WHEN 'goals' THEN v_allowed:=ARRAY['name','target','date','dueDate','targetDate'];
     WHEN 'debts' THEN v_allowed:=ARRAY['person','direction','amount','remaining','repaid','dueDate','note'];
     WHEN 'payments' THEN v_allowed:=ARRAY['title','amount','dueDate','category','status'];
     WHEN 'categories' THEN v_allowed:=ARRAY['name','type'];
     ELSE RETURN false;
   END CASE;

   IF v_old_len>0 THEN
     FOR v_index IN 0..v_old_len-1 LOOP
       v_old_item:=v_old->v_index;
       v_new_item:=v_new->v_index;
       IF jsonb_typeof(v_old_item) IS DISTINCT FROM 'object'
          OR jsonb_typeof(v_new_item) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
       IF (v_old_item->'id') IS DISTINCT FROM (v_new_item->'id') THEN RETURN false; END IF;

       FOR v_key IN
         SELECT key FROM jsonb_object_keys(v_old_item) AS old_keys(key)
         UNION
         SELECT key FROM jsonb_object_keys(v_new_item) AS new_keys(key)
       LOOP
         IF (v_old_item->v_key) IS DISTINCT FROM (v_new_item->v_key) THEN
           IF NOT (v_old_item?v_key) OR NOT (v_new_item?v_key) OR NOT (v_key=ANY(v_allowed)) THEN RETURN false; END IF;
           v_changed_count:=v_changed_count+1;
           IF v_changed_count>1 THEN RETURN false; END IF;
           v_value:=v_new_item->v_key;
           v_text:=NULL;

           IF v_key IN ('amount','limit','target','remaining','repaid') THEN
             IF jsonb_typeof(v_value) IS DISTINCT FROM 'number'
                OR (v_value#>>'{}')::numeric<0
                OR (v_value#>>'{}')::numeric>1000000000000 THEN RETURN false; END IF;
           ELSE
             IF jsonb_typeof(v_value) IS DISTINCT FROM 'string' THEN RETURN false; END IF;
             v_text:=v_value#>>'{}';
             IF length(v_text)>240 THEN RETURN false; END IF;
           END IF;

           IF v_collection='transactions' AND v_key='type' AND v_text NOT IN ('income','expense') THEN RETURN false; END IF;
           IF v_collection='budgets' AND v_key='period' AND v_text NOT IN ('monthly','yearly') THEN RETURN false; END IF;
           IF v_collection='debts' AND v_key='direction' AND v_text NOT IN ('owe','lent') THEN RETURN false; END IF;
           IF v_collection='categories' AND v_key='type' AND v_text NOT IN ('both','income','expense') THEN RETURN false; END IF;
           IF v_key IN ('date','dueDate','targetDate') AND v_text<>'' AND v_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}([T ].*)?$' THEN RETURN false; END IF;
         END IF;
       END LOOP;
     END LOOP;
   END IF;
 END LOOP;

 RETURN v_changed_count=1;
END
$mf$;

REVOKE ALL ON FUNCTION public.mf_ai_validate_workspace_edit(jsonb,jsonb) FROM PUBLIC,anonymous,authenticated;

CREATE OR REPLACE FUNCTION public.create_ai_action_proposal(
 p_title text,
 p_summary text,
 p_after_data jsonb,
 p_expected_updated_at timestamptz
)
RETURNS public.ai_action_proposals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public,pg_temp
AS $mf$
DECLARE
 v_user text:=auth.user_id();
 v_before jsonb;
 v_updated timestamptz;
 v_row public.ai_action_proposals;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
 IF length(trim(coalesce(p_title,''))) NOT BETWEEN 1 AND 160
    OR length(trim(coalesce(p_summary,''))) NOT BETWEEN 1 AND 4000 THEN
   RAISE EXCEPTION 'Invalid proposal title or summary';
 END IF;

 SELECT data,updated_at INTO v_before,v_updated
 FROM public.my_finance_user_data
 WHERE user_id=v_user
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Workspace not found'; END IF;
 IF p_expected_updated_at IS NULL OR p_expected_updated_at<>v_updated THEN
   RAISE EXCEPTION 'Workspace changed. Refresh before preparing this action.' USING ERRCODE='40001';
 END IF;
 IF NOT public.mf_ai_validate_workspace_edit(v_before,p_after_data) THEN
   RAISE EXCEPTION 'AI proposal rejected. Only one allowlisted field on one existing record may change.';
 END IF;

 INSERT INTO public.ai_action_proposals(user_id,title,summary,before_data,after_data,expected_updated_at)
 VALUES(v_user,trim(p_title),trim(p_summary),v_before,p_after_data,v_updated)
 RETURNING * INTO v_row;

 INSERT INTO public.ai_action_audit(proposal_id,user_id,event_type,before_data,after_data,details)
 VALUES(v_row.id,v_user,'prepared',v_before,p_after_data,jsonb_build_object('expires_at',v_row.expires_at));

 RETURN v_row;
END
$mf$;

REVOKE ALL ON FUNCTION public.create_ai_action_proposal(text,text,jsonb,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_ai_action_proposal(text,text,jsonb,timestamptz) TO authenticated;
