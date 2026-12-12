-- ============================================================================
-- 077: feedback from the app is emailed to the team too
--
-- Settings › Help & FAQ › Send feedback writes a row to public.feedback
-- (027), which the team could only read in the Table editor. Now each new
-- row is also emailed to the support inbox, like the contact form's
-- messages (076), with Reply-To the sender's own email, so a reply from the
-- inbox reaches them.
--
--   • feedback.emailed_at says a row has been emailed, and
--     feedback.email_claimed_at holds it for ten minutes while one is
--     being sent, so two calls never send the same row twice. No client
--     grant: clients still insert only 027's four columns.
--   • claim_feedback_emails() hands the `contact` Edge Function the rows
--     not yet emailed (three days at most: older ones are left in the
--     table), with the sender's name and email, and
--     mark_feedback_emailed() records the ones it sent. Both read every
--     row, so both are service role only.
--   • A trigger on feedback asks the function to send (pg_net, at the
--     address push keeps in push_config, 034), and pg_cron asks again
--     every 15 minutes while anything is waiting, so an email the first
--     call missed (Cloudflare busy, the token not set yet) goes later. The
--     function reads nothing from the request but the action, and sends
--     only rows not yet emailed, to the team's own inbox: calling it more
--     often sends nothing more. The trigger never stops a feedback row
--     from being saved.
--   • Rows from before this migration are marked emailed, so nothing old
--     is sent; those from the last day are not, so the first run after
--     applying sends them, a test of its own.
--
-- The 023 sweep stays at zero: every new function is revoked from every
-- client role.
--
-- Apply: paste into the SQL editor — DEV, then PROD — then run
-- qa/sql/sweep.sql (zero rows) and qa/sql/fingerprint.sql on both. Without
-- the contact function that knows the `feedback` action, the calls answer
-- 400 and nothing is sent; the rows wait. Idempotent.
-- ============================================================================

BEGIN;

-- ─── 1. Which rows have been emailed ───────────────────────────────────────

ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS emailed_at timestamptz;
ALTER TABLE public.feedback ADD COLUMN IF NOT EXISTS email_claimed_at timestamptz;

-- Everything older than a day was read in the Table editor already.
UPDATE public.feedback
   SET emailed_at = created_at
 WHERE emailed_at IS NULL
   AND created_at < now() - interval '1 day';

CREATE INDEX IF NOT EXISTS feedback_not_emailed_idx
  ON public.feedback (created_at)
  WHERE emailed_at IS NULL;

-- ─── 2. Handing rows to the function, and marking them sent ────────────────

CREATE OR REPLACE FUNCTION public.claim_feedback_emails(p_limit int DEFAULT 10)
RETURNS TABLE (
  id uuid,
  topic text,
  message text,
  app_version text,
  platform text,
  created_at timestamptz,
  sender_email text,
  sender_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT f.id
      FROM public.feedback f
     WHERE f.emailed_at IS NULL
       AND f.created_at > now() - interval '3 days'
       AND (f.email_claimed_at IS NULL OR f.email_claimed_at < now() - interval '10 minutes')
     ORDER BY f.created_at
     LIMIT greatest(1, least(coalesce(p_limit, 10), 50))
     FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.feedback f
       SET email_claimed_at = now()
      FROM due
     WHERE f.id = due.id
    RETURNING f.id, f.user_id, f.topic, f.message, f.app_version, f.platform, f.created_at
  )
  SELECT c.id, c.topic, c.message, c.app_version, c.platform, c.created_at,
         au.email::text,
         nullif(btrim(coalesce(u.display_name, au.raw_user_meta_data ->> 'full_name', '')), '')
    FROM claimed c
    LEFT JOIN auth.users au ON au.id = c.user_id
    LEFT JOIN public.users u ON u.id = c.user_id
   ORDER BY c.created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_feedback_emails(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_feedback_emails(int) TO service_role;

CREATE OR REPLACE FUNCTION public.mark_feedback_emailed(p_ids uuid[])
RETURNS int
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH done AS (
    UPDATE public.feedback
       SET emailed_at = now()
     WHERE id = ANY (coalesce(p_ids, '{}'))
       AND emailed_at IS NULL
    RETURNING 1
  )
  SELECT count(*)::int FROM done;
$$;

REVOKE ALL ON FUNCTION public.mark_feedback_emailed(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_feedback_emailed(uuid[]) TO service_role;

-- ─── 3. Asking the function to send ────────────────────────────────────────

-- Asks the contact function to email what is waiting. Never raises: a
-- feedback row is saved whatever happens here.
CREATE OR REPLACE FUNCTION public.feedback_email_poke()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_cfg public.push_config%ROWTYPE;
BEGIN
  SELECT * INTO v_cfg FROM public.push_config WHERE id;
  IF NOT FOUND OR v_cfg.functions_url IS NULL OR v_cfg.anon_key IS NULL THEN
    RETURN;
  END IF;
  PERFORM net.http_post(
    url                  := v_cfg.functions_url || '/contact',
    body                 := jsonb_build_object('action', 'feedback'),
    headers              := jsonb_build_object(
                              'Content-Type', 'application/json',
                              'Authorization', 'Bearer ' || v_cfg.anon_key,
                              'apikey', v_cfg.anon_key),
    timeout_milliseconds := 30000
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'feedback email not asked for: %', SQLERRM;
END;
$$;

REVOKE ALL ON FUNCTION public.feedback_email_poke() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.feedback_email_poke() TO service_role;

CREATE OR REPLACE FUNCTION public.feedback_email_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.feedback_email_poke();
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.feedback_email_after_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS feedback_email_after_insert ON public.feedback;
CREATE TRIGGER feedback_email_after_insert
  AFTER INSERT ON public.feedback
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.feedback_email_after_insert();

-- Every 15 minutes, only while something is waiting.
CREATE OR REPLACE FUNCTION public.feedback_email_sweep()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.feedback f
     WHERE f.emailed_at IS NULL
       AND f.created_at > now() - interval '3 days'
       AND (f.email_claimed_at IS NULL OR f.email_claimed_at < now() - interval '10 minutes')
  ) THEN
    PERFORM public.feedback_email_poke();
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.feedback_email_sweep() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.feedback_email_sweep() TO service_role;

DO $do$
BEGIN
  PERFORM cron.schedule('asklocker-feedback-email', '*/15 * * * *', 'SELECT public.feedback_email_sweep()');
EXCEPTION WHEN undefined_function OR invalid_schema_name THEN
  RAISE NOTICE 'pg_cron is not here: feedback is emailed only when it is sent.';
END
$do$;

COMMIT;
