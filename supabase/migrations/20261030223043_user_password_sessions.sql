BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
ALTER TABLE public.users RENAME COLUMN employee_number TO username;
ALTER TABLE public.users ADD COLUMN password_hash text;
UPDATE public.users SET password_hash=extensions.crypt('1234',extensions.gen_salt('bf',10));
ALTER TABLE public.users ALTER COLUMN password_hash SET NOT NULL;
CREATE TABLE public.user_sessions (
 token_hash text PRIMARY KEY,
 user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_seen_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours'
);
CREATE INDEX user_sessions_user_idx ON public.user_sessions(user_id);
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_sessions FROM anon,authenticated;
GRANT ALL ON public.user_sessions TO service_role;

CREATE FUNCTION public.tt_login(p_username text,p_password text,p_token text) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE u public.users%rowtype;
BEGIN
 SELECT * INTO u FROM public.users WHERE lower(username)=lower(trim(p_username)) AND active=1 FOR UPDATE;
 IF NOT FOUND OR u.password_hash<>extensions.crypt(p_password,u.password_hash) THEN RETURN NULL; END IF;
 DELETE FROM public.user_sessions WHERE expires_at<now() OR last_seen_at<now()-interval '15 minutes';
 INSERT INTO public.user_sessions(token_hash,user_id) VALUES(encode(extensions.digest(p_token,'sha256'),'hex'),u.id);
 RETURN jsonb_build_object('id',u.id,'name',u.name,'username',u.username,'profile',u.role,'active',u.active=1);
END $$;
CREATE FUNCTION public.tt_session(p_token text,p_touch boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE u public.users%rowtype; v_user text;
BEGIN
 SELECT user_id INTO v_user FROM public.user_sessions WHERE token_hash=encode(extensions.digest(p_token,'sha256'),'hex') AND expires_at>now() AND last_seen_at>now()-interval '15 minutes' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO u FROM public.users WHERE id=v_user AND active=1;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_touch THEN UPDATE public.user_sessions SET last_seen_at=now() WHERE token_hash=encode(extensions.digest(p_token,'sha256'),'hex'); END IF;
 RETURN jsonb_build_object('id',u.id,'name',u.name,'username',u.username,'role',u.role);
END $$;
CREATE FUNCTION public.tt_logout(p_token text) RETURNS void
LANGUAGE sql SET search_path='' AS $$
 DELETE FROM public.user_sessions WHERE token_hash=encode(extensions.digest(p_token,'sha256'),'hex');
$$;
CREATE FUNCTION public.tt_save_user(p_actor text,p_payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE u public.users%rowtype; v_id text:=p_payload->>'id'; v_name text:=trim(p_payload->>'name');v_username text:=lower(trim(p_payload->>'username'));v_role text:=p_payload->>'profile';v_password text:=p_payload->>'password';
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=p_actor AND role='admin' AND active=1) THEN RAISE EXCEPTION 'Somente administrador/supervisor pode gerenciar usuários'; END IF;
 IF coalesce(v_name,'')='' OR coalesce(v_username,'')!~'^[a-z0-9._-]{3,40}$' OR coalesce(v_role,'') NOT IN ('admin','lideranca','operador','portaria','consulta') THEN RAISE EXCEPTION 'Informe nome, nome de usuário válido e perfil'; END IF;
 IF v_id IS NULL AND coalesce(v_password,'')='' THEN v_password:='1234'; END IF;
 IF coalesce(v_password,'')<>'' AND (length(v_password)<4 OR octet_length(v_password)>72) THEN RAISE EXCEPTION 'A senha deve ter entre 4 e 72 bytes'; END IF;
 IF v_id=p_actor AND (v_role<>'admin' OR coalesce((p_payload->>'active')::boolean,true)=false) THEN RAISE EXCEPTION 'Você não pode remover seu próprio acesso administrativo'; END IF;
 IF v_id IS NULL THEN
  INSERT INTO public.users(name,username,role,active,password_hash,created_at)
  VALUES(v_name,v_username,v_role,1,extensions.crypt(v_password,extensions.gen_salt('bf',10)),now()::text) RETURNING * INTO u;
 ELSE
  SELECT * INTO u FROM public.users WHERE id=v_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuário não encontrado'; END IF;
  IF coalesce(v_password,'')<>'' OR u.role<>v_role OR u.active<>(CASE WHEN coalesce((p_payload->>'active')::boolean,true) THEN 1 ELSE 0 END) THEN DELETE FROM public.user_sessions WHERE user_id=v_id; END IF;
  UPDATE public.users SET name=v_name,username=v_username,role=v_role,active=CASE WHEN coalesce((p_payload->>'active')::boolean,true) THEN 1 ELSE 0 END,password_hash=CASE WHEN coalesce(v_password,'')<>'' THEN extensions.crypt(v_password,extensions.gen_salt('bf',10)) ELSE password_hash END WHERE id=v_id RETURNING * INTO u;
 END IF;
 RETURN jsonb_build_object('id',u.id,'name',u.name,'username',u.username,'profile',u.role,'active',u.active=1);
END $$;
REVOKE ALL ON FUNCTION public.tt_login(text,text,text),public.tt_session(text,boolean),public.tt_logout(text),public.tt_save_user(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tt_login(text,text,text),public.tt_session(text,boolean),public.tt_logout(text),public.tt_save_user(text,jsonb) TO service_role;
COMMIT;
