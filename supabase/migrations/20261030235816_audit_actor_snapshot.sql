BEGIN;
DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.tt_action(text,text,text,jsonb)'::regprocedure) INTO definition;
 definition:=replace(definition,'''codigo_lido'',v_code)', '''codigo_lido'',v_code,''usuario'',u.name,''perfil'',u.role)');
 EXECUTE definition;
END $migration$;
-- Historic names remain stable when an account is later renamed.
UPDATE public.audit_logs a SET after_json=(coalesce(nullif(a.after_json,''),'{}')::jsonb||jsonb_build_object('usuario',u.name,'perfil',u.role))::text
FROM public.users u WHERE a.user_id=u.id AND a.action='divergencia' AND NOT(coalesce(nullif(a.after_json,''),'{}')::jsonb ? 'usuario');
COMMIT;
