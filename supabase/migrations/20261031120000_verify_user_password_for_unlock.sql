BEGIN;
CREATE OR REPLACE FUNCTION public.tt_verify_password(p_user_id text, p_password text) RETURNS boolean
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE u public.users%rowtype;
BEGIN
  SELECT * INTO u FROM public.users WHERE id = p_user_id AND active = 1;
  IF NOT FOUND OR p_password IS NULL OR u.password_hash <> extensions.crypt(p_password, u.password_hash) THEN
    RETURN false;
  END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.tt_verify_password(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tt_verify_password(text, text) TO service_role;
COMMIT;

