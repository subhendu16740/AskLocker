-- ============================================================================
-- 076: the contact page's form — a message to the team, from anyone
--
-- asklocker.com/contact asks three short questions (Family or Business,
-- what it is about, and a message with a WhatsApp number to reply on) and
-- sends them to the `contact` Edge Function, which needs no account. The
-- function checks every field, then calls submit_contact_request() here.
--
--   • contact_requests keeps each message: the stream, the topic (its
--     words), the message, the WhatsApp number to reply on, and
--     `sender_key`, an HMAC of the sender's internet address under the
--     function's own key, so limits can count a sender without keeping the
--     address. RLS on, no policies, every client grant revoked: no client
--     reads or writes it. Requests older than 180 days are deleted daily.
--   • contact_recipients says who on the team is told: each gets a
--     `contact` notification in their own personal vault, with the message
--     and the number, so it reaches their devices like any notification
--     (034, 075). Nobody is on it until the owner adds themselves (below).
--   • submit_contact_request() takes no caller (the sender has no account),
--     so it is service role only. It keeps the limits: 5 messages a day
--     from one sender, 200 a day in all (HINT contact_limit, contact_busy),
--     so the form cannot fill the database or anyone's phone.
--
-- The 023 sweep stays at zero: the one new function is revoked from every
-- client role.
--
-- Apply: paste into the SQL editor — DEV, then PROD — then run
-- qa/sql/sweep.sql (zero rows) and qa/sql/fingerprint.sql on both. Then, on
-- each project, put yourself on the list (your sign-in email):
--   insert into public.contact_recipients (user_id)
--   select id from auth.users where email = '<your email>'
--   on conflict do nothing;
-- Idempotent.
-- ============================================================================

BEGIN;

-- ─── 1. The messages ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.contact_requests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  stream      text NOT NULL CHECK (stream IN ('family', 'business')),
  topic       text NOT NULL CHECK (char_length(topic) BETWEEN 1 AND 80),
  message     text CHECK (message IS NULL OR char_length(message) <= 2000),
  whatsapp    text NOT NULL CHECK (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  sender_key  text NOT NULL CHECK (char_length(sender_key) BETWEEN 16 AND 128)
);

CREATE INDEX IF NOT EXISTS contact_requests_sender_idx
  ON public.contact_requests (sender_key, created_at DESC);
CREATE INDEX IF NOT EXISTS contact_requests_created_idx
  ON public.contact_requests (created_at DESC);

ALTER TABLE public.contact_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contact_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.contact_requests TO service_role;


-- ─── 2. Who on the team is told ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.contact_recipients (
  user_id   uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  added_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.contact_recipients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contact_recipients FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.contact_recipients TO service_role;


-- ─── 3. Taking a message ───────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.submit_contact_request(
  p_stream     text,
  p_topic      text,
  p_message    text,
  p_whatsapp   text,
  p_sender_key text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_id       uuid;
  v_message  text := nullif(btrim(coalesce(p_message, '')), '');
  v_stream   text := CASE p_stream WHEN 'business' THEN 'Business' ELSE 'Family' END;
  r          record;
BEGIN
  -- One message at a time, so two at once cannot both take the last place.
  PERFORM pg_advisory_xact_lock(hashtext('asklocker-contact-requests'));

  IF (SELECT count(*) FROM public.contact_requests
       WHERE sender_key = p_sender_key AND created_at > now() - interval '1 day') >= 5 THEN
    RAISE EXCEPTION 'You have sent 5 messages today. We will reply to those first.'
      USING ERRCODE = 'P0001', HINT = 'contact_limit';
  END IF;
  IF (SELECT count(*) FROM public.contact_requests
       WHERE created_at > now() - interval '1 day') >= 200 THEN
    RAISE EXCEPTION 'We have had a lot of messages today. Please write to support@asklocker.com.'
      USING ERRCODE = 'P0001', HINT = 'contact_busy';
  END IF;

  INSERT INTO public.contact_requests (stream, topic, message, whatsapp, sender_key)
  VALUES (p_stream, btrim(p_topic), v_message, p_whatsapp, p_sender_key)
  RETURNING id INTO v_id;

  -- The team hears in their own personal vault, as 057's notices do.
  FOR r IN
    SELECT c.user_id, pv.id AS personal_id
      FROM public.contact_recipients c
      JOIN public.families pv ON pv.created_by = c.user_id AND pv.is_personal
      JOIN public.family_members pm ON pm.family_id = pv.id AND pm.user_id = c.user_id
  LOOP
    INSERT INTO public.notifications (user_id, family_id, type, title, message)
    VALUES (r.user_id, r.personal_id, 'contact',
            format('Contact form: %s · %s', v_stream, left(btrim(p_topic), 60)),
            concat_ws(E'\n', left(v_message, 600), format('Reply on WhatsApp: %s', p_whatsapp)));
  END LOOP;

  RETURN v_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.submit_contact_request(text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_contact_request(text, text, text, text, text) TO service_role;


-- ─── 4. Kept 180 days ──────────────────────────────────────────────────────
-- The messages, and the team's notifications that carry them.

CREATE OR REPLACE FUNCTION public.tidy_contact_requests()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_n integer;
BEGIN
  DELETE FROM public.contact_requests WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  DELETE FROM public.notifications WHERE type = 'contact' AND created_at < now() - interval '180 days';
  RETURN v_n;
END;
$fn$;

REVOKE ALL ON FUNCTION public.tidy_contact_requests() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tidy_contact_requests() TO service_role;

DO $do$
BEGIN
  PERFORM cron.schedule('asklocker-contact-tidy', '41 3 * * *', 'SELECT public.tidy_contact_requests()');
EXCEPTION WHEN undefined_function OR invalid_schema_name THEN
  RAISE NOTICE 'pg_cron is not here: old contact messages go only when tidy_contact_requests() is called.';
END
$do$;

COMMIT;
