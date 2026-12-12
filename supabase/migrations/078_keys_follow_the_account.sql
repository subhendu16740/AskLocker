-- 078: A person's keys follow their Google account, and a locked vault's
-- key is handed to a person when they are invited (the owner's ask, 12
-- December 2026: nobody keeps track of a key, nothing is lost with a
-- phone, and joining a vault needs nothing but the invitation and a yes).
-- docs/end-to-end-encryption.md, "A person's keys" and "A vault's key".
-- Test builds only, like 071: nothing here can be written where this
-- project does not allow locking (e2e_config). Apply after 074.
--
-- New tables:
--   account_key_unlocks  a person's identity sealed with a key made from
--                        two parts: one kept in their own Google account
--                        (Google Drive's hidden app folder, which their
--                        browser reads straight from Google and AskLocker's
--                        servers never see), and one kept here
--                        (server_part). Neither part alone opens it. One
--                        row a person, their own only.
--   vault_invite_grants  a version of a locked vault's key, locked for
--                        someone who has been invited and has not answered
--                        yet. No client reads it. When they accept, the
--                        rows become their vault_key_grants, so the vault
--                        opens at once.
--
-- Rules, kept here:
--   * Every write goes through a function that takes the caller from
--     auth.uid() (CLAUDE.md, point 2).
--   * Only an admin of the vault, holding the version they lock, hands a
--     key to an invited person, and only to someone with an invitation
--     waiting there. To lock it, their app is told the invited account's id
--     and public keys (vault_invite_key_status): an admin of a locked vault
--     learns those for a pending invitation; nobody else does.
--   * A key handed over waits where its invitation waits: it goes when the
--     invitation is declined or withdrawn, and with the vault.
--   * New keys (replace_my_identity) make the Google way's row useless, so
--     it goes; the app saves a new one.
--
-- Safe to run twice. DEV, then PROD.


-- ─── 1. A person's keys, opened with their Google account ───────────────────
CREATE TABLE IF NOT EXISTS public.account_key_unlocks (
  user_id          uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  -- AskLocker's part of the key: 32 random bytes, made on the device.
  server_part      text NOT NULL CHECK (server_part ~ '^[A-Za-z0-9_-]{43}$'),
  sealed_identity  text NOT NULL,
  identity_version integer NOT NULL CHECK (identity_version >= 1),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT account_key_unlocks_sealed_shape CHECK (sealed_identity ~ '^e1\.[A-Za-z0-9_-]+$' AND length(sealed_identity) BETWEEN 300 AND 4000)
);

ALTER TABLE public.account_key_unlocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_key_unlocks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.account_key_unlocks TO authenticated;
GRANT ALL ON public.account_key_unlocks TO service_role;

DROP POLICY IF EXISTS account_key_unlocks_own ON public.account_key_unlocks;
CREATE POLICY account_key_unlocks_own ON public.account_key_unlocks FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Only where this project allows locking (074's rule for every key table).
DROP TRIGGER IF EXISTS account_key_unlocks_allowed ON public.account_key_unlocks;
CREATE TRIGGER account_key_unlocks_allowed BEFORE INSERT OR UPDATE ON public.account_key_unlocks
  FOR EACH ROW EXECUTE FUNCTION public.e2e_keys_writes_allowed();

CREATE OR REPLACE FUNCTION public.save_account_key_unlock(p_server_part text, p_sealed_identity text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $fn$
DECLARE
  v_me      uuid := auth.uid();
  v_version integer;
  v_new     boolean;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501';
  END IF;
  SELECT k.key_version INTO v_version FROM public.user_keys k WHERE k.user_id = v_me;
  IF v_version IS NULL THEN
    RAISE EXCEPTION 'Your keys are not set up yet.' USING ERRCODE = 'P0001', HINT = 'no_identity';
  END IF;
  BEGIN
    INSERT INTO public.account_key_unlocks (user_id, server_part, sealed_identity, identity_version)
    VALUES (v_me, p_server_part, p_sealed_identity, v_version)
    ON CONFLICT (user_id) DO UPDATE
      SET server_part = excluded.server_part, sealed_identity = excluded.sealed_identity,
          identity_version = excluded.identity_version, updated_at = now()
    RETURNING (xmax = 0) INTO v_new;
  EXCEPTION WHEN check_violation THEN
    RAISE EXCEPTION 'This is not in the form AskLocker expects.' USING ERRCODE = 'P0001', HINT = 'bad_keys';
  END;
  IF v_new THEN
    INSERT INTO public.audit_logs (user_id, action, resource_type)
    VALUES (v_me, 'account_unlock_saved', 'account_key_unlocks');
  END IF;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.remove_account_key_unlock()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $fn$
DECLARE
  v_me uuid := auth.uid();
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.account_key_unlocks WHERE user_id = v_me;
END;
$fn$;

-- New keys, or no keys: a row sealed for the old ones opens nothing.
CREATE OR REPLACE FUNCTION public.account_key_unlocks_follow_keys()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $fn$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.account_key_unlocks WHERE user_id = OLD.user_id;
    RETURN OLD;
  END IF;
  IF NEW.key_version IS DISTINCT FROM OLD.key_version THEN
    DELETE FROM public.account_key_unlocks WHERE user_id = NEW.user_id AND identity_version <> NEW.key_version;
  END IF;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS account_key_unlocks_follow_keys ON public.user_keys;
CREATE TRIGGER account_key_unlocks_follow_keys
  AFTER UPDATE OR DELETE ON public.user_keys
  FOR EACH ROW EXECUTE FUNCTION public.account_key_unlocks_follow_keys();


-- ─── 2. A vault's key, handed over with the invitation ──────────────────────
CREATE TABLE IF NOT EXISTS public.vault_invite_grants (
  family_id        uuid NOT NULL,
  version          integer NOT NULL,
  user_id          uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  identity_version integer NOT NULL CHECK (identity_version >= 1),
  key_grant        text NOT NULL,
  granted_by       uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (family_id, version, user_id),
  FOREIGN KEY (family_id, version) REFERENCES public.vault_keys (family_id, version) ON DELETE CASCADE,
  CONSTRAINT vault_invite_grants_shape CHECK (
    key_grant ~ '^g1\.[A-Za-z0-9_-]{100,200}\.[A-Za-z0-9_-]{22}\.e1\.[A-Za-z0-9_-]+$'
    AND length(key_grant) BETWEEN 150 AND 2000)
);

-- The server's alone: RLS on, no policy, nothing for a client.
ALTER TABLE public.vault_invite_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vault_invite_grants FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.vault_invite_grants TO service_role;

-- Who has been invited to a locked vault and has keys, for an admin's app to
-- lock the vault's key for them. The caller is checked before anything is
-- said (072).
CREATE OR REPLACE FUNCTION public.vault_invite_key_status(p_family_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $fn$
DECLARE
  v_me uuid := auth.uid();
BEGIN
  IF v_me IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.family_members m
        WHERE m.family_id = p_family_id AND m.user_id = v_me AND m.role = 'admin') THEN
    RAISE EXCEPTION 'Only an admin of this vault can do that.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.locked_vaults lv WHERE lv.family_id = p_family_id) THEN
    RETURN '[]'::jsonb;
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
             'invite_id', i.id,
             'user_id', i.user_id,
             'encrypt_public', k.encrypt_public,
             'sign_public', k.sign_public,
             'fingerprint', k.fingerprint,
             'identity_version', k.key_version,
             'versions', coalesce((SELECT jsonb_agg(p.version ORDER BY p.version) FROM public.vault_invite_grants p
                                    WHERE p.family_id = p_family_id AND p.user_id = i.user_id
                                      AND p.identity_version = k.key_version), '[]'::jsonb),
             -- Here before, with other keys: an admin lets them back in after they join (074), not now.
             'keys_changed', EXISTS (
               SELECT 1 FROM public.vault_key_grants g
                WHERE g.family_id = p_family_id AND g.user_id = i.user_id AND g.identity_version < k.key_version)
           ) ORDER BY i.created_at)
      FROM public.family_invites i
      JOIN public.user_keys k ON k.user_id = i.user_id
     WHERE i.family_id = p_family_id), '[]'::jsonb);
END;
$fn$;

CREATE OR REPLACE FUNCTION public.grant_invite_key(
  p_family_id        uuid,
  p_version          integer,
  p_member           uuid,
  p_identity_version integer,
  p_grant            text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $fn$
DECLARE
  v_me     uuid := auth.uid();
  v_mine   integer;
  v_theirs integer;
  v_new    boolean;
BEGIN
  IF v_me IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.family_members m
        WHERE m.family_id = p_family_id AND m.user_id = v_me AND m.role = 'admin') THEN
    RAISE EXCEPTION 'Only an admin of this vault can do that.' USING ERRCODE = '42501';
  END IF;
  SELECT k.key_version INTO v_mine FROM public.user_keys k WHERE k.user_id = v_me;
  IF v_mine IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.vault_key_grants g
        WHERE g.family_id = p_family_id AND g.version = p_version AND g.user_id = v_me AND g.identity_version = v_mine) THEN
    RAISE EXCEPTION 'You do not hold this key.' USING ERRCODE = '42501', HINT = 'no_key';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.family_invites i WHERE i.family_id = p_family_id AND i.user_id = p_member) THEN
    RAISE EXCEPTION 'They have no invitation waiting here.' USING ERRCODE = 'P0001', HINT = 'no_invite';
  END IF;
  SELECT k.key_version INTO v_theirs FROM public.user_keys k WHERE k.user_id = p_member;
  IF v_theirs IS NULL OR v_theirs <> p_identity_version THEN
    RAISE EXCEPTION 'Their keys have changed. Open the vault again.' USING ERRCODE = 'P0001', HINT = 'stale_identity';
  END IF;
  IF EXISTS (SELECT 1 FROM public.vault_key_grants g
              WHERE g.family_id = p_family_id AND g.user_id = p_member AND g.identity_version < p_identity_version) THEN
    RAISE EXCEPTION 'Their keys changed. Let them back in once they have joined.' USING ERRCODE = 'P0001', HINT = 'needs_admin';
  END IF;

  BEGIN
    INSERT INTO public.vault_invite_grants (family_id, version, user_id, identity_version, key_grant, granted_by)
    VALUES (p_family_id, p_version, p_member, p_identity_version, p_grant, v_me)
    ON CONFLICT (family_id, version, user_id) DO UPDATE
      SET identity_version = excluded.identity_version, key_grant = excluded.key_grant,
          granted_by = excluded.granted_by, created_at = now()
    RETURNING (xmax = 0) INTO v_new;
  EXCEPTION WHEN check_violation THEN
    RAISE EXCEPTION 'This key is not in the form AskLocker expects.' USING ERRCODE = 'P0001', HINT = 'bad_keys';
  END;
  IF v_new THEN
    INSERT INTO public.audit_logs (user_id, family_id, action, resource_type, metadata)
    VALUES (v_me, p_family_id, 'vault_key_handed_to_invited', 'family',
            jsonb_build_object('member', p_member, 'version', p_version, 'identity_version', p_identity_version));
  END IF;
END;
$fn$;

-- They said yes: what was handed over becomes theirs, for the keys it was
-- locked for. A copy they already hold is left as it is.
CREATE OR REPLACE FUNCTION public.vault_invite_grants_follow_members()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $fn$
BEGIN
  INSERT INTO public.vault_key_grants (family_id, version, user_id, identity_version, key_grant, granted_by)
  SELECT p.family_id, p.version, p.user_id, p.identity_version, p.key_grant, p.granted_by
    FROM public.vault_invite_grants p
    JOIN public.user_keys k ON k.user_id = p.user_id AND k.key_version = p.identity_version
   WHERE p.family_id = NEW.family_id AND p.user_id = NEW.user_id
  ON CONFLICT (family_id, version, user_id) DO NOTHING;
  DELETE FROM public.vault_invite_grants WHERE family_id = NEW.family_id AND user_id = NEW.user_id;
  RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS vault_invite_grants_follow_members ON public.family_members;
CREATE TRIGGER vault_invite_grants_follow_members
  AFTER INSERT ON public.family_members
  FOR EACH ROW EXECUTE FUNCTION public.vault_invite_grants_follow_members();

-- The invitation is gone (declined, withdrawn, or answered): nothing handed
-- over for it stays. At the end of the transaction, so an acceptance, which
-- removes the invitation as it makes the membership, has moved its rows
-- first, whichever happens first.
CREATE OR REPLACE FUNCTION public.vault_invite_grants_follow_invites()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $fn$
BEGIN
  DELETE FROM public.vault_invite_grants p
   WHERE p.family_id = OLD.family_id AND p.user_id = OLD.user_id
     AND NOT EXISTS (SELECT 1 FROM public.family_invites i WHERE i.family_id = OLD.family_id AND i.user_id = OLD.user_id);
  RETURN NULL;
END;
$fn$;
DROP TRIGGER IF EXISTS vault_invite_grants_follow_invites ON public.family_invites;
CREATE CONSTRAINT TRIGGER vault_invite_grants_follow_invites
  AFTER DELETE ON public.family_invites
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.vault_invite_grants_follow_invites();


-- ─── 3. Who may call what ───────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.save_account_key_unlock(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_account_key_unlock() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vault_invite_key_status(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.grant_invite_key(uuid, integer, uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_account_key_unlock(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_account_key_unlock() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vault_invite_key_status(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.grant_invite_key(uuid, integer, uuid, integer, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.account_key_unlocks_follow_keys() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vault_invite_grants_follow_members() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.vault_invite_grants_follow_invites() FROM PUBLIC, anon, authenticated;
