-- 079: The launch offer — the first month of a paid plan, free, until 28 February 2027.
--
-- The owner's call (16 December 2026): AskLocker launches with paid plans,
-- and every new account may try one for a month, free, with no card:
--   * a family vault (or a personal vault) gets a month of Family Plus,
--   * a business gets a month of Business Plus.
-- It runs until the end of 28 February 2027, India time
-- (`launch_offer.ends_at`; _shared/launch-offer.ts says the same date, and
-- the QA self-test checks the two agree).
--
-- How it starts: the app asks once a person creates their first family or
-- business, and Home offers it on a vault they are an admin of that has never
-- had a plan (start_launch_trial(), the caller from auth.uid()). The trial is
-- an ordinary plan row with source 'trial' (set_family_plan), so every limit,
-- star and screen treats it as the plan it is, and nothing new decides it.
--
-- Rules the server keeps:
--   * once per person, ever (`launch_trials`, keyed on the person), and once
--     per vault (a vault that has ever had a plan row or a payment is not
--     given one);
--   * only an admin of the vault starts it;
--   * only while the offer is open.
--
-- When it ends: a business goes back to Free and keeps everything (051's
-- trial). A family's ends like any Family Plus (040): it keeps whatever fits
-- in Free's space, and is told, with the usual warnings, before anything
-- above it is removed. Seven days before the end, its members are told
-- (queue_trial_reminders(), pg_cron at four past every hour, so 034's run at
-- five past puts it on their devices), with no price in the words: the
-- Android app may not point anyone to pay elsewhere.
--
-- Run in the SQL editor, DEV first, then PROD. Safe to run again.

-- ─── 1. The offer ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.launch_offer (
  id       boolean PRIMARY KEY DEFAULT true CHECK (id),
  ends_at  timestamptz NOT NULL,
  trial_length interval NOT NULL DEFAULT interval '1 month'
);
INSERT INTO public.launch_offer (id, ends_at)
VALUES (true, timestamptz '2027-03-01 00:00:00+05:30')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.launch_offer ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.launch_offer FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.launch_offer TO anon, authenticated;
DROP POLICY IF EXISTS launch_offer_read ON public.launch_offer;
CREATE POLICY launch_offer_read ON public.launch_offer FOR SELECT TO anon, authenticated USING (true);


-- ─── 2. Who has had it ─────────────────────────────────────────────────────
-- The server's alone: no client reads or writes it; launch_offer_status()
-- tells a person about their own.
CREATE TABLE IF NOT EXISTS public.launch_trials (
  user_id      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id    uuid REFERENCES public.families(id) ON DELETE SET NULL,
  plan         text NOT NULL,
  started_at   timestamptz NOT NULL DEFAULT now(),
  ends_at      timestamptz NOT NULL,
  reminded_at  timestamptz
);
CREATE INDEX IF NOT EXISTS launch_trials_family_idx ON public.launch_trials (family_id);
CREATE INDEX IF NOT EXISTS launch_trials_due_idx ON public.launch_trials (ends_at) WHERE reminded_at IS NULL;

ALTER TABLE public.launch_trials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.launch_trials FROM PUBLIC, anon, authenticated;


-- ─── 3. Is it open, and has this person had it? ────────────────────────────
CREATE OR REPLACE FUNCTION public.launch_offer_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_me    uuid := auth.uid();
  v_offer public.launch_offer%ROWTYPE;
  v_trial public.launch_trials%ROWTYPE;
BEGIN
  SELECT * INTO v_offer FROM public.launch_offer WHERE id;
  IF v_me IS NOT NULL THEN
    SELECT * INTO v_trial FROM public.launch_trials WHERE user_id = v_me;
  END IF;
  RETURN jsonb_build_object(
    'open', coalesce(now() < v_offer.ends_at, false),
    'ends_at', v_offer.ends_at,
    'used', v_trial.user_id IS NOT NULL,
    'family_id', v_trial.family_id,
    'trial_ends_at', v_trial.ends_at
  );
END;
$fn$;
REVOKE ALL ON FUNCTION public.launch_offer_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.launch_offer_status() TO anon, authenticated;


-- ─── 4. Starting it ────────────────────────────────────────────────────────
-- The caller from auth.uid(), an admin of the vault. Answers what happened,
-- never raises for a rule (the app reads `reason`): closed, not_admin,
-- has_plan (the vault has had a plan or a payment), used (this person has
-- had theirs).
CREATE OR REPLACE FUNCTION public.start_launch_trial(p_family_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_me    uuid := auth.uid();
  v_offer public.launch_offer%ROWTYPE;
  v_kind  text;
  v_plan  text;
  v_until timestamptz;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501';
  END IF;
  -- Who is asking comes first, so nobody learns anything about a vault
  -- they are not an admin of.
  IF NOT EXISTS (SELECT 1 FROM public.family_members m
                  WHERE m.family_id = p_family_id AND m.user_id = v_me AND m.role = 'admin') THEN
    RETURN jsonb_build_object('started', false, 'reason', 'not_admin');
  END IF;

  SELECT * INTO v_offer FROM public.launch_offer WHERE id;
  IF NOT FOUND OR now() >= v_offer.ends_at THEN
    RETURN jsonb_build_object('started', false, 'reason', 'closed');
  END IF;

  -- One vault at a time: two admins asking at once see each other's row.
  SELECT f.kind INTO v_kind FROM public.families f WHERE f.id = p_family_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.family_plans fp WHERE fp.family_id = p_family_id)
     OR EXISTS (SELECT 1 FROM public.plan_payments pp WHERE pp.family_id = p_family_id) THEN
    RETURN jsonb_build_object('started', false, 'reason', 'has_plan');
  END IF;

  v_plan  := CASE WHEN v_kind = 'business' THEN 'business_plus' ELSE 'plus' END;
  v_until := now() + v_offer.trial_length;

  INSERT INTO public.launch_trials (user_id, family_id, plan, ends_at)
  VALUES (v_me, p_family_id, v_plan, v_until)
  ON CONFLICT (user_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('started', false, 'reason', 'used');
  END IF;

  PERFORM public.set_family_plan(p_family_id, v_until, 'trial', 'launch', v_plan);
  RETURN jsonb_build_object('started', true, 'plan', v_plan, 'ends_at', v_until);
END;
$fn$;
REVOKE ALL ON FUNCTION public.start_launch_trial(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_launch_trial(uuid) TO authenticated;


-- ─── 5. Seven days before it ends ──────────────────────────────────────────
-- Every member of the vault, once, from 9 in the morning India time, while
-- the trial is still the vault's plan (a vault that has paid since is not
-- told). Type 'trial', which the app opens on the Plans page.
CREATE OR REPLACE FUNCTION public.queue_trial_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_n integer := 0;
BEGIN
  IF extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata') < 9 THEN
    RETURN 0;
  END IF;

  WITH due AS (
    SELECT t.user_id, t.family_id, fp.plan, fp.paid_until, f.name, f.kind, f.is_personal
      FROM public.launch_trials t
      JOIN public.family_plans fp ON fp.family_id = t.family_id
      JOIN public.families f ON f.id = t.family_id
     WHERE t.reminded_at IS NULL
       AND fp.source = 'trial' AND fp.source_ref = 'launch'
       AND fp.paid_until > now() AND fp.paid_until <= now() + interval '7 days'
     FOR UPDATE OF t SKIP LOCKED
  ), told AS (
    INSERT INTO public.notifications (user_id, family_id, type, title, message)
    SELECT fm.user_id, d.family_id, 'trial',
           left(format('Your free month of %s ends on %s',
                       CASE WHEN d.kind = 'business' THEN 'Plus' ELSE public.family_plan_name(d.plan) END,
                       public.ist_day(d.paid_until)), 200),
           CASE WHEN d.kind = 'business'
                THEN format('%s goes back to Free then, and keeps its records. To keep Plus, ask us.', d.name)
                WHEN d.is_personal
                THEN 'Your personal vault goes back to Free then. See Plans to keep it.'
                ELSE format('%s goes back to Free then. See Plans to keep it.', d.name) END
      FROM due d
      JOIN public.family_members fm ON fm.family_id = d.family_id
    RETURNING 1
  )
  UPDATE public.launch_trials t SET reminded_at = now()
    FROM due d WHERE t.user_id = d.user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$fn$;
REVOKE ALL ON FUNCTION public.queue_trial_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.queue_trial_reminders() TO service_role;

DO $do$
BEGIN
  PERFORM cron.schedule('asklocker-trial-reminders', '4 * * * *', 'SELECT public.queue_trial_reminders()');
EXCEPTION WHEN undefined_function OR invalid_schema_name THEN
  RAISE NOTICE 'pg_cron is not here: trial reminders are made only when queue_trial_reminders() is called.';
END
$do$;


-- ─── Check ─────────────────────────────────────────────────────────────────
-- select * from public.launch_offer;                     -- ends 2027-02-28 18:30 UTC
-- select public.launch_offer_status();                    -- as a signed-in person
-- select jobname, schedule from cron.job where jobname = 'asklocker-trial-reminders';
-- The 023 sweep (qa/sql/sweep.sql) must return no rows.
