-- Libera checklist para supervisão/liderança desbloquear em caso de divergência ou bloqueio
-- e libera leitura contínua de lacres na portaria sem exigir pré-salvamento de motorista.
CREATE OR REPLACE FUNCTION public.tt_validate_hygiene(p_order text, p_actor text, p_date text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 o public.loading_orders%rowtype;
 u public.users%rowtype;
 v_raw text;
 v_date date;
 v_due date;
 v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
 v_reason text;
BEGIN
 SELECT * INTO o FROM public.loading_orders WHERE id=p_order FOR UPDATE;
 SELECT * INTO u FROM public.users WHERE id=p_actor AND active=1;
 IF u.id IS NULL THEN RAISE EXCEPTION 'Usuário inválido'; END IF;
 IF p_date IS NULL AND coalesce((o.checklist_extra->>'hygieneExceptionApproved')::boolean, false) = true THEN
  RETURN true;
 END IF;
 v_raw := coalesce(p_date, o.checklist_extra->>'hygieneCertDate', '');
 IF v_raw = '' THEN
  v_reason := 'Certificado de higienização não informado';
 ELSE
  IF v_raw !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Data de higienização inválida'; END IF;
  v_date := v_raw::date;
  IF v_date > v_today THEN RAISE EXCEPTION 'A higienização não pode ter uma data futura'; END IF;
  v_due := (v_date + interval '3 months')::date;
  IF v_due <= v_today THEN
   v_reason := 'Certificado de higienização vencido em ' || to_char(v_due, 'DD/MM/YYYY');
  END IF;
 END IF;
 UPDATE public.loading_orders
    SET checklist_extra = (coalesce(checklist_extra, '{}'::jsonb) - 'hygieneExceptionApproved' - 'hygieneExceptionBy' - 'hygieneExceptionReason')
        || jsonb_build_object('hygieneCertDate', coalesce(v_date::text, ''), 'hygieneCertValidity', coalesce(v_due::text, ''))
  WHERE id = p_order;
 IF v_reason IS NOT NULL THEN
  UPDATE public.loading_orders
     SET blocked_from = CASE WHEN status IN ('bloqueado_checklist', 'bloqueado_divergencia') THEN coalesce(blocked_from, 'aguardando_checklist') ELSE status END,
         status = 'bloqueado_checklist',
         block_type = 'hygiene_expired',
         block_reason = v_reason
   WHERE id = p_order;
  INSERT INTO public.audit_logs(loading_order_id, entity_type, entity_id, action, user_id, before_json, after_json, reason, created_at, offline_created)
  VALUES(p_order, 'order', p_order, 'hygiene_expired', u.id, jsonb_build_object('status', o.status)::text, jsonb_build_object('status', 'bloqueado_checklist', 'usuario', u.name, 'perfil', u.role, 'hygieneCertDate', v_date, 'hygieneCertValidity', v_due)::text, v_reason, clock_timestamp()::text, 0);
  RETURN false;
 END IF;
 IF o.status = 'bloqueado_checklist' AND o.block_type = 'hygiene_expired' THEN
  UPDATE public.loading_orders
     SET status = coalesce(blocked_from, 'aguardando_checklist'),
         blocked_from = NULL,
         block_type = NULL,
         block_reason = NULL
   WHERE id = p_order;
 END IF;
 RETURN true;
END $function$;

