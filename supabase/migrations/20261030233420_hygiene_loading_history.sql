BEGIN;
ALTER TABLE public.loading_orders ADD COLUMN block_type text;
ALTER TABLE public.loading_orders ADD COLUMN loading_started_by text;
ALTER TABLE public.loading_orders ADD COLUMN loading_finished_by text;
CREATE TABLE public.loading_events (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
 sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 loading_order_id text NOT NULL REFERENCES public.loading_orders(id) ON DELETE CASCADE,
 event_type text NOT NULL CHECK(event_type IN ('inicio','pausa','retomada','finalizacao')),
 user_id text REFERENCES public.users(id),user_name text NOT NULL,user_profile text,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),reason text,observation text,
 details jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX loading_events_order_idx ON public.loading_events(loading_order_id,sequence);
CREATE INDEX loading_events_user_idx ON public.loading_events(user_id);
ALTER TABLE public.loading_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.loading_events FROM anon,authenticated;
GRANT ALL ON public.loading_events TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.loading_events_sequence_seq TO service_role;
-- Recover known responsible names from prior audit, without assigning the creator as operator.
UPDATE public.loading_orders o SET
 loading_started_by=coalesce((SELECT coalesce(a.after_json::jsonb->>'usuario',u.name) FROM public.audit_logs a LEFT JOIN public.users u ON u.id=a.user_id WHERE a.loading_order_id=o.id AND a.action='start' ORDER BY a.created_at LIMIT 1),'Registro anterior'),
 loading_finished_by=coalesce((SELECT coalesce(a.after_json::jsonb->>'usuario',u.name) FROM public.audit_logs a LEFT JOIN public.users u ON u.id=a.user_id WHERE a.loading_order_id=o.id AND a.action='finish' ORDER BY a.created_at DESC LIMIT 1),'Registro anterior')
 WHERE loading_started_at IS NOT NULL OR loading_finished_at IS NOT NULL;
INSERT INTO public.loading_events(loading_order_id,event_type,user_name,occurred_at)
 SELECT id,'inicio',loading_started_by,loading_started_at::timestamptz FROM public.loading_orders WHERE loading_started_at IS NOT NULL;
INSERT INTO public.loading_events(loading_order_id,event_type,user_name,occurred_at,observation,details)
 SELECT id,'finalizacao',loading_finished_by,loading_finished_at::timestamptz,loading_observation,jsonb_build_object('volumeLoaded',loaded_volume_liters,'occurrences',loading_occurrences) FROM public.loading_orders WHERE loading_finished_at IS NOT NULL;

CREATE FUNCTION public.tt_validate_hygiene(p_order text,p_actor text,p_date text DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE o public.loading_orders%rowtype;u public.users%rowtype;v_raw text;v_date date;v_due date;v_today date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;v_reason text;
BEGIN
 SELECT * INTO o FROM public.loading_orders WHERE id=p_order FOR UPDATE;
 SELECT * INTO u FROM public.users WHERE id=p_actor AND active=1;
 IF u.id IS NULL THEN RAISE EXCEPTION 'Usuário inválido'; END IF;
 v_raw:=coalesce(p_date,o.checklist_extra->>'hygieneCertDate','');
 IF v_raw='' THEN v_reason:='Certificado de higienização não informado';
 ELSE
  IF v_raw !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Data de higienização inválida'; END IF;
  v_date:=v_raw::date;
  IF v_date>v_today THEN RAISE EXCEPTION 'A higienização não pode ter uma data futura'; END IF;
  v_due:=(v_date+interval '3 months')::date;
  IF v_due<=v_today THEN v_reason:='Certificado de higienização vencido em '||to_char(v_due,'DD/MM/YYYY'); END IF;
 END IF;
 UPDATE public.loading_orders SET checklist_extra=checklist_extra||jsonb_build_object('hygieneCertDate',coalesce(v_date::text,''),'hygieneCertValidity',coalesce(v_due::text,'')) WHERE id=p_order;
 IF v_reason IS NOT NULL THEN
  UPDATE public.loading_orders SET blocked_from=CASE WHEN status IN ('bloqueado_checklist','bloqueado_divergencia') THEN blocked_from ELSE status END,status='bloqueado_checklist',block_type='hygiene_expired',block_reason=v_reason WHERE id=p_order;
  INSERT INTO public.audit_logs(loading_order_id,entity_type,entity_id,action,user_id,before_json,after_json,reason,created_at,offline_created)
  VALUES(p_order,'order',p_order,'hygiene_expired',u.id,jsonb_build_object('status',o.status)::text,jsonb_build_object('status','bloqueado_checklist','usuario',u.name,'perfil',u.role,'hygieneCertDate',v_date,'hygieneCertValidity',v_due)::text,v_reason,clock_timestamp()::text,0);
  RETURN false;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.tt_validate_hygiene(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tt_validate_hygiene(text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.tt_action(p_order text,p_actor text,p_action text,p_payload jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
 u public.users%rowtype; o public.loading_orders%rowtype; s public.seals%rowtype;
 v_id text := p_order; v_now text := clock_timestamp()::text;
 v_code text := upper(regexp_replace(trim(coalesce(p_payload->>'seal_number','')), '\s+', '', 'g'));
 v_pos text := p_payload->>'position'; v_reason text := trim(coalesce(p_payload->>'justification',''));
 v_used_order text; v_stage text;
 v_count int; v_next text; v_before jsonb; v_item public.checklist_items%rowtype;
BEGIN
 SELECT * INTO u FROM public.users WHERE id=p_actor AND active=1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Usuário inativo ou inválido'; END IF;
 IF p_action='create' THEN
  IF u.role NOT IN ('admin','lideranca') THEN RAISE EXCEPTION 'Somente liderança e administrador podem cadastrar ordens'; END IF;
  IF coalesce(p_payload->>'placa','')='' OR coalesce(p_payload->>'destino','')='' OR coalesce(p_payload->>'transportadora','')='' OR coalesce(p_payload->>'tanque','')='' OR coalesce(p_payload->>'produtoCodigo','')='' OR coalesce(p_payload->>'produtoDescricao','')='' OR coalesce(p_payload->>'lote','')='' OR coalesce((p_payload->>'volumeProgramado')::numeric,0)<=0 THEN RAISE EXCEPTION 'Preencha todos os dados da ordem e um volume positivo'; END IF;
  v_id:=gen_random_uuid()::text;
  INSERT INTO public.loading_orders(id,order_number,status,trailer_plate,destination,carrier,tank_code,product_code,product_description,lot_number,planned_volume_liters,created_by,created_at,order_date,observations)
  VALUES(v_id,'CAR-'||extract(year from now())::text||'-'||lpad(nextval('public.order_number_seq')::text,6,'0'),'aguardando_cadastro_lacres',upper(p_payload->>'placa'),p_payload->>'destino',p_payload->>'transportadora',p_payload->>'tanque',p_payload->>'produtoCodigo',p_payload->>'produtoDescricao',p_payload->>'lote',(p_payload->>'volumeProgramado')::numeric,u.name,v_now,(p_payload->>'data')::date,p_payload->>'observacoes');
 ELSE
  SELECT * INTO o FROM public.loading_orders WHERE id=p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ordem não encontrada'; END IF;
  v_before:=jsonb_build_object('status',o.status);
  IF o.status IN ('finalizado','cancelado') THEN RAISE EXCEPTION 'Ordem encerrada não pode ser alterada'; END IF;
  IF o.status IN ('bloqueado_divergencia','bloqueado_checklist') AND p_action<>'unblock' AND NOT(p_action='hygiene' AND u.role='admin' AND coalesce(o.block_type,'')='hygiene_expired') THEN RAISE EXCEPTION 'Ordem bloqueada. Solicite desbloqueio ao administrador'; END IF;
  IF p_action IN ('register','remove','release') THEN
   IF u.role NOT IN ('admin','lideranca') THEN RAISE EXCEPTION 'A operação não pode alterar o cadastro da ordem'; END IF;
   IF o.status<>'aguardando_cadastro_lacres' THEN RAISE EXCEPTION 'Cadastro encerrado para esta ordem'; END IF;
  ELSIF p_action='hygiene' THEN
   IF u.role NOT IN ('admin','operador') OR (u.role='operador' AND o.status<>'aguardando_checklist') THEN RAISE EXCEPTION 'Somente a operação no checklist ou um administrador pode registrar o certificado'; END IF;
  ELSIF p_action='unblock' THEN
   IF u.role<>'admin' THEN RAISE EXCEPTION 'Somente administrador pode desbloquear'; END IF;
   IF length(v_reason)<5 THEN RAISE EXCEPTION 'Informe uma justificativa de pelo menos 5 caracteres'; END IF;
   IF o.status NOT IN ('bloqueado_divergencia','bloqueado_checklist') OR o.blocked_from IS NULL THEN RAISE EXCEPTION 'Esta ordem não está bloqueada'; END IF;
  ELSIF p_action='leadership' THEN
   IF u.role NOT IN ('admin','lideranca') THEN RAISE EXCEPTION 'Somente liderança e administrador podem liberar'; END IF;
  ELSIF p_action IN ('gate','finalize') THEN
   IF u.role NOT IN ('admin','portaria') THEN RAISE EXCEPTION 'Somente portaria ou administrador podem revisar a saída'; END IF;
  ELSIF p_action='cancel' THEN
   IF u.role<>'admin' OR length(v_reason)<5 THEN RAISE EXCEPTION 'Cancelamento exige administrador e justificativa'; END IF;
  ELSE
   IF u.role NOT IN ('operador','admin') THEN RAISE EXCEPTION 'Esta etapa é de responsabilidade da operação'; END IF;
  END IF;
  CASE p_action
  WHEN 'hygiene' THEN
   IF NOT public.tt_validate_hygiene(p_order,u.id,p_payload->>'date') THEN RETURN jsonb_build_object('id',p_order,'blocked',true); END IF;
  WHEN 'register' THEN
   IF v_code='' THEN RAISE EXCEPTION 'Informe o número do lacre'; END IF;
   SELECT order_number INTO v_used_order FROM public.seal_registry WHERE seal_number=v_code AND first_order_id<>p_order;
   IF FOUND THEN RAISE EXCEPTION 'O lacre % já foi usado na ordem % e não pode ser reutilizado.',v_code,v_used_order; END IF;
   IF EXISTS(SELECT 1 FROM public.seals WHERE loading_order_id=p_order AND seal_number=v_code) THEN RAISE EXCEPTION 'Este lacre já está cadastrado nesta ordem'; END IF;
   -- These are internal record keys, not physical lower/upper positions.
   SELECT slot INTO v_pos FROM unnest(ARRAY['SAIDA_1','SAIDA_2','SAIDA_3','BOCA_1','BOCA_2','BOCA_3']) WITH ORDINALITY AS slots(slot,sequence)
   WHERE NOT EXISTS(SELECT 1 FROM public.seals WHERE loading_order_id=p_order AND position=slot) ORDER BY sequence LIMIT 1;
   IF v_pos IS NULL THEN RAISE EXCEPTION 'Os seis lacres desta ordem já estão cadastrados'; END IF;
   INSERT INTO public.seals(loading_order_id,position,seal_number,entry_method,status,initial_checked,applied,created_by)
   VALUES(p_order,v_pos,v_code,coalesce(p_payload->>'entry_method','KEYBOARD'),'REGISTERED',0,0,u.name);
  WHEN 'remove' THEN
   DELETE FROM public.seals WHERE loading_order_id=p_order AND position=v_pos;
  WHEN 'release' THEN
   SELECT count(*) INTO v_count FROM public.seals WHERE loading_order_id=p_order;
   IF v_count<>6 THEN RAISE EXCEPTION 'Cadastre os seis lacres antes de liberar'; END IF;
   UPDATE public.loading_orders SET status='aguardando_conferencia_inicial' WHERE id=p_order;
  WHEN 'verify','apply','gate' THEN
   IF v_code='' THEN RAISE EXCEPTION 'Informe o código do lacre'; END IF;
   IF p_action='verify' AND o.status<>'aguardando_conferencia_inicial' THEN RAISE EXCEPTION 'Etapa de conferência inicial indisponível'; END IF;
   IF p_action='apply' AND o.status NOT IN ('aguardando_lacres_inferiores','aguardando_lacres_superiores') THEN RAISE EXCEPTION 'Etapa de aplicação indisponível'; END IF;
   IF p_action='gate' AND o.status<>'aguardando_portaria' THEN RAISE EXCEPTION 'A ordem ainda não está na portaria'; END IF;
   v_stage:=CASE WHEN o.status='aguardando_lacres_inferiores' THEN 'inferior' ELSE 'superior' END;
   SELECT * INTO s FROM public.seals WHERE loading_order_id=p_order AND seal_number=v_code
   AND (p_action<>'gate' OR (applied=1 AND application_stage='inferior'));
   IF NOT FOUND THEN
    UPDATE public.loading_orders SET blocked_from=status,status='bloqueado_divergencia',block_reason='Lacre divergente na etapa '||p_action WHERE id=p_order;
    INSERT INTO public.audit_logs(loading_order_id,action,user_id,entity_type,entity_id,before_json,after_json,reason,created_at,offline_created)
    VALUES(p_order,'divergencia',u.id,'order',p_order,v_before::text,jsonb_build_object('status','bloqueado_divergencia','etapa',p_action,'codigo_lido',v_code)::text,'Lacre divergente',v_now,0);
    RETURN jsonb_build_object('blocked',true,'id',p_order);
   END IF;
   v_pos:=s.position;
   IF p_action='verify' THEN
    UPDATE public.seals SET initial_checked=1,initial_checked_by=u.name,initial_checked_at=v_now,status='CHECKED' WHERE id=s.id;
    SELECT count(*) INTO v_count FROM public.seals WHERE loading_order_id=p_order AND initial_checked=1;
    IF v_count=6 THEN UPDATE public.loading_orders SET status='aguardando_checklist' WHERE id=p_order; END IF;
   ELSIF p_action='apply' THEN
    IF s.applied=1 THEN RAISE EXCEPTION 'Este lacre já foi aplicado. Leia outro lacre da ordem'; END IF;
    IF s.initial_checked<>1 THEN RAISE EXCEPTION 'Conclua a conferência inicial antes de aplicar'; END IF;
    UPDATE public.seals SET applied=1,applied_by=u.name,applied_at=v_now,status='APPLIED',application_stage=v_stage WHERE id=s.id;
    SELECT count(*) INTO v_count FROM public.seals WHERE loading_order_id=p_order AND applied=1 AND application_stage=v_stage;
    IF v_count=3 THEN UPDATE public.loading_orders SET status=CASE WHEN v_stage='inferior' THEN 'aguardando_lideranca' ELSE 'aguardando_motorista' END WHERE id=p_order; END IF;
   ELSE
    INSERT INTO public.gate_checks(loading_order_id,position,seal_number,checked_by) VALUES(p_order,s.position,v_code,u.name) ON CONFLICT(loading_order_id,position) DO NOTHING;
   END IF;
  WHEN 'answer' THEN
   IF o.status<>'aguardando_checklist' THEN RAISE EXCEPTION 'Checklist indisponível'; END IF;
   SELECT * INTO v_item FROM public.checklist_items WHERE id=p_payload->>'itemId' AND active=1;
   IF NOT FOUND OR p_payload->>'response' IS NULL OR p_payload->>'response' NOT IN ('sim','nao','na') THEN RAISE EXCEPTION 'Item ou resposta inválido'; END IF;
   IF p_payload->>'response'='na' AND v_item.id<>'8' THEN RAISE EXCEPTION 'N/A não permitido neste item'; END IF;
   IF p_payload->>'response'='nao' AND length(trim(coalesce(p_payload->>'observation','')))<5 THEN RAISE EXCEPTION 'Resposta negativa exige observação'; END IF;
   INSERT INTO public.checklist_responses(loading_order_id,checklist_item_id,response,observation,answered_by,answered_at)
   VALUES(p_order,v_item.id,p_payload->>'response',p_payload->>'observation',u.name,v_now)
   ON CONFLICT(loading_order_id,checklist_item_id) DO UPDATE SET response=excluded.response,observation=excluded.observation,answered_by=excluded.answered_by,answered_at=excluded.answered_at,approved_by=NULL,approval_reason=NULL;
   IF p_payload->>'response'='nao' THEN UPDATE public.loading_orders SET blocked_from=status,status='bloqueado_checklist',block_reason=p_payload->>'observation' WHERE id=p_order; END IF;
  WHEN 'checklist' THEN
   IF o.status<>'aguardando_checklist' THEN RAISE EXCEPTION 'Checklist indisponível'; END IF;
   IF NOT public.tt_validate_hygiene(p_order,u.id,coalesce(p_payload->'extras'->>'hygieneCertDate','')) THEN RETURN jsonb_build_object('id',p_order,'blocked',true); END IF;
   IF EXISTS(SELECT 1 FROM public.checklist_items i LEFT JOIN public.checklist_responses r ON r.checklist_item_id=i.id AND r.loading_order_id=p_order WHERE i.active=1 AND (r.id IS NULL OR (r.response='nao' AND r.approved_by IS NULL))) THEN RAISE EXCEPTION 'Conclua todos os itens do checklist'; END IF;
   UPDATE public.loading_orders SET status='aguardando_lacres_inferiores',checklist_extra=checklist_extra || (coalesce(p_payload->'extras','{}') - 'hygieneCertDate' - 'hygieneCertValidity'),checklist_approved_at=now(),checklist_approved_by=u.name WHERE id=p_order;
  WHEN 'unblock' THEN
   IF o.block_type='hygiene_expired' AND NOT public.tt_validate_hygiene(p_order,u.id) THEN RETURN jsonb_build_object('id',p_order,'blocked',true); END IF;
   IF o.status='bloqueado_checklist' AND o.block_type IS DISTINCT FROM 'hygiene_expired' THEN UPDATE public.checklist_responses SET approved_by=u.name,approval_reason=v_reason WHERE loading_order_id=p_order AND response='nao' AND approved_by IS NULL; END IF;
   UPDATE public.loading_orders SET status=blocked_from,blocked_from=NULL,block_reason=NULL,block_type=NULL WHERE id=p_order;
  WHEN 'leadership' THEN
   IF o.status<>'aguardando_lideranca' THEN RAISE EXCEPTION 'Aguarde a aplicação dos três lacres inferiores'; END IF;
   IF NOT public.tt_validate_hygiene(p_order,u.id) THEN RETURN jsonb_build_object('id',p_order,'blocked',true); END IF;
   IF EXISTS (SELECT 1 FROM unnest(ARRAY['trailer_confirmed','tank_confirmed','product_confirmed','lot_confirmed','line_confirmed','maneuvers_confirmed','valves_confirmed','safe_condition_confirmed','loto_removed']) k WHERE coalesce(p_payload->>k,'0') NOT IN ('1','true')) THEN RAISE EXCEPTION 'Confirme todas as condições e a retirada do LOTO'; END IF;
   INSERT INTO public.leadership_releases(loading_order_id,leader_id,trailer_confirmed,tank_confirmed,product_confirmed,lot_confirmed,line_confirmed,maneuvers_confirmed,valves_confirmed,safe_condition_confirmed,loto_removed,observation,released_at)
   VALUES(p_order,u.name,1,1,1,1,1,1,1,1,1,p_payload->>'observation',v_now);
   UPDATE public.loading_orders SET status='liberado_para_carregamento' WHERE id=p_order;
  WHEN 'start' THEN
   IF o.status<>'liberado_para_carregamento' THEN RAISE EXCEPTION 'Carregamento ainda não liberado'; END IF;
   IF NOT public.tt_validate_hygiene(p_order,u.id) THEN RETURN jsonb_build_object('id',p_order,'blocked',true); END IF;
   UPDATE public.loading_orders SET status='em_carregamento',loading_started_at=v_now,loading_started_by=u.name WHERE id=p_order;
   INSERT INTO public.loading_events(loading_order_id,event_type,user_id,user_name,user_profile,occurred_at,observation) VALUES(p_order,'inicio',u.id,u.name,u.role,v_now::timestamptz,p_payload->>'observation');
  WHEN 'pause' THEN
   IF o.status<>'em_carregamento' THEN RAISE EXCEPTION 'Somente um carregamento em andamento pode ser pausado'; END IF;
   IF coalesce(p_payload->>'reason','') NOT IN ('almoco','troca_turno','fim_expediente','manutencao','outro') THEN RAISE EXCEPTION 'Selecione o motivo da pausa'; END IF;
   IF p_payload->>'reason'='outro' AND length(trim(coalesce(p_payload->>'observation','')))<3 THEN RAISE EXCEPTION 'Descreva o motivo da pausa na observação'; END IF;
   UPDATE public.loading_orders SET status='carregamento_pausado' WHERE id=p_order;
   INSERT INTO public.loading_events(loading_order_id,event_type,user_id,user_name,user_profile,occurred_at,reason,observation) VALUES(p_order,'pausa',u.id,u.name,u.role,v_now::timestamptz,p_payload->>'reason',p_payload->>'observation');
  WHEN 'resume' THEN
   IF o.status<>'carregamento_pausado' THEN RAISE EXCEPTION 'Este carregamento não está pausado'; END IF;
   IF NOT public.tt_validate_hygiene(p_order,u.id) THEN RETURN jsonb_build_object('id',p_order,'blocked',true); END IF;
   UPDATE public.loading_orders SET status='em_carregamento' WHERE id=p_order;
   INSERT INTO public.loading_events(loading_order_id,event_type,user_id,user_name,user_profile,occurred_at,observation) VALUES(p_order,'retomada',u.id,u.name,u.role,v_now::timestamptz,p_payload->>'observation');
  WHEN 'finish' THEN
   IF o.status<>'em_carregamento' OR coalesce((p_payload->>'loaded_volume_liters')::numeric,0)<=0 THEN RAISE EXCEPTION 'Carregamento inválido ou volume não informado'; END IF;
   IF NOT public.tt_validate_hygiene(p_order,u.id) THEN RETURN jsonb_build_object('id',p_order,'blocked',true); END IF;
   UPDATE public.loading_orders SET status='aguardando_lacres_superiores',loading_finished_at=v_now,loaded_volume_liters=(p_payload->>'loaded_volume_liters')::numeric,loading_occurrences=p_payload->>'occurrences',loading_observation=p_payload->>'observation',loading_finished_by=u.name WHERE id=p_order;
   INSERT INTO public.loading_events(loading_order_id,event_type,user_id,user_name,user_profile,occurred_at,observation,details) VALUES(p_order,'finalizacao',u.id,u.name,u.role,v_now::timestamptz,p_payload->>'observation',jsonb_build_object('volumeLoaded',p_payload->'loaded_volume_liters','occurrences',p_payload->>'occurrences'));
  WHEN 'driver' THEN
   IF o.status<>'aguardando_motorista' THEN RAISE EXCEPTION 'Aguarde a aplicação dos três lacres superiores'; END IF;
   IF trim(coalesce(p_payload->>'driver_name',''))='' OR trim(coalesce(p_payload->>'document_number',''))='' OR coalesce(p_payload->>'departure_date','')='' OR coalesce(p_payload->>'departure_time','')='' OR coalesce(p_payload->>'driver_signature_key','') NOT LIKE 'data:image/png;base64,%' OR coalesce(p_payload->>'operator_signature_key','') NOT LIKE 'data:image/png;base64,%' OR coalesce((p_payload->>'docs_received')::boolean,false)=false THEN RAISE EXCEPTION 'Identifique o motorista, confirme documentos e registre as duas assinaturas'; END IF;
   INSERT INTO public.departures(loading_order_id,driver_name,document_type,document_number,departure_date,departure_time,driver_signature_key,operator_signature_key,created_at)
   VALUES(p_order,p_payload->>'driver_name',p_payload->>'document_type',p_payload->>'document_number',p_payload->>'departure_date',p_payload->>'departure_time',p_payload->>'driver_signature_key',p_payload->>'operator_signature_key',v_now);
   UPDATE public.loading_orders SET status='aguardando_portaria' WHERE id=p_order;
  WHEN 'finalize' THEN
   IF o.status<>'aguardando_portaria' THEN RAISE EXCEPTION 'A revisão da portaria é obrigatória'; END IF;
   SELECT count(*) INTO v_count FROM public.gate_checks WHERE loading_order_id=p_order;
   IF v_count<>3 THEN RAISE EXCEPTION 'Bipe os três lacres inferiores na portaria antes de finalizar'; END IF;
   IF (SELECT count(*) FROM public.seals WHERE loading_order_id=p_order AND initial_checked=1 AND applied=1)<>6 OR NOT EXISTS(SELECT 1 FROM public.departures WHERE loading_order_id=p_order) OR NOT EXISTS(SELECT 1 FROM public.leadership_releases WHERE loading_order_id=p_order AND loto_removed=1) OR o.loading_finished_at IS NULL OR o.checklist_approved_at IS NULL THEN RAISE EXCEPTION 'Existem etapas anteriores incompletas'; END IF;
   UPDATE public.loading_orders SET status='finalizado',finalized_at=v_now,gate_finished_at=now() WHERE id=p_order;
  WHEN 'cancel' THEN UPDATE public.loading_orders SET status='cancelado' WHERE id=p_order;
  ELSE RAISE EXCEPTION 'Ação não permitida';
  END CASE;
 END IF;
 SELECT status INTO v_next FROM public.loading_orders WHERE id=v_id;
 INSERT INTO public.audit_logs(loading_order_id,action,user_id,entity_type,entity_id,before_json,after_json,reason,created_at,offline_created)
 VALUES(v_id,p_action,u.id,'order',v_id,v_before::text,jsonb_build_object('status',v_next,'perfil',u.role,'usuario',u.name,'position',v_pos,'motivo',p_payload->>'reason','observacao',p_payload->>'observation','hygieneCertDate',p_payload->>'date')::text,nullif(v_reason,''),v_now,0);
 RETURN jsonb_build_object('id',v_id,'status',v_next);
END $$;
REVOKE ALL ON FUNCTION public.tt_action(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tt_action(text,text,text,jsonb) TO service_role;
COMMIT;
