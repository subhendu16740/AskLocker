// ─── Access: a stranger must not reach QA Vault A ───────────────
//
// Two strangers: a logged-out visitor with only the public anon key, and QA
// account B, signed in and a member of a DIFFERENT family. Every function
// the app calls, the Edge Functions (Gmail import's included) and storage
// are tried against account A's vault. Migrations 019, 022 and 023 each
// closed a hole of exactly this shape; these probes keep them closed.
//
// Two rules keep a probe honest:
//   - A refusal only counts if it is an AUTHORIZATION refusal. "Could not
//     find the function" also stops the call, but means the probe no longer
//     tests anything — so it fails, and says to update the probe.
//   - Each kind of probe has a positive control: account A doing the same
//     thing to its own vault must work. A refusal is meaningless if the
//     request could not have succeeded for anyone.
//
// Writes are aimed at a SACRIFICIAL document created for the purpose, so a
// regression cannot damage the permanent fixtures; anything a probe manages
// to create is removed again, and the probe fails loudly.
//
// B's writes to its OWN rows (migration 025's holes) are built so a hole
// can never leave damage: a change that goes through is read back and
// undone at once, and an insert is aimed at a key that already exists, so
// an open policy shows up as a duplicate-key error instead of a new row.
// ────────────────────────────────────────────────────────────────

import { createHmac, randomUUID } from 'node:crypto';
import { invokeFunction } from '../supabase.mjs';
import { permanentDocuments } from '../../fixtures/documents.mjs';
import { AGREEMENT_VERSION, agreementText } from '../../../supabase/functions/_shared/agreement.ts';

// The phrasings this app's refusals actually use: 42501 from the 023
// asserts and from column privileges (025), "Access denied" (P0001) from the
// read RPCs in 024, delete_family_document's own permission check, the RLS
// and storage messages, and the Edge Functions' own 401/403 bodies.
const AUTH_REFUSAL =
  /permission denied|access denied|not allowed|not a member|does not have permission|row-level security|jwt|sign in required|not authori[sz]ed|unauthori[sz]ed|forbidden|upload permission|object not found/i;
const AUTH_CODES = new Set(['42501', '401', '403', 'PGRST301', 'PGRST302']);

export function refusedByAuth(error) {
  if (!error) return false;
  const code = String(error.code ?? error.statusCode ?? error.status ?? '');
  // PGRST202 is "no such function": the call never reached an access check.
  if (code === 'PGRST202') return false;
  return AUTH_CODES.has(code) || AUTH_REFUSAL.test(String(error.message ?? error.error ?? ''));
}

const isEmpty = (data) => data == null || (Array.isArray(data) && data.length === 0);

function judge(expect, outcome) {
  const { error, data, status } = outcome;
  switch (expect) {
    case 'refused':
      if (!error) return ['fail', 'was ALLOWED'];
      return refusedByAuth(error) ? ['pass', short(error)] : ['fail', `stopped for another reason (${short(error)}) — update this probe`];
    case 'refused-or-empty':
      if (error) return refusedByAuth(error) ? ['pass', short(error)] : ['fail', `stopped for another reason (${short(error)}) — update this probe`];
      return isEmpty(data) ? ['pass', 'nothing returned'] : ['fail', `RETURNED DATA: ${JSON.stringify(data).slice(0, 160)}`];
    case 'refused-or-zero':
      if (error) return refusedByAuth(error) ? ['pass', short(error)] : ['fail', `stopped for another reason (${short(error)})`];
      return isEmpty(data) || Number(data?.[0]?.doc_count ?? 0) === 0 ? ['pass', 'nothing returned'] : ['fail', `RETURNED ${JSON.stringify(data).slice(0, 160)}`];
    case 'http-401-403':
      if (status === 401 || status === 403) return ['pass', `HTTP ${status}`];
      return ['fail', `HTTP ${status}${status >= 200 && status < 300 ? ' — the function served a stranger' : ''}: ${JSON.stringify(data).slice(0, 160)}`];
    default:
      throw new Error(`unknown expectation ${expect}`);
  }
}

export const short = (error) => String(error?.message ?? error?.error ?? error).slice(0, 90);

// For a write that must be refused: an authorization error passes; a
// duplicate-key error (23505) means the policy LET IT THROUGH and only a
// constraint stopped this particular row; no error at all is judged by
// what the probe read back.
function judgeWrite(open) {
  return ({ error, allowed, reverted }) => {
    if (error) {
      if (refusedByAuth(error)) return ['pass', short(error)];
      if (String(error.code) === '23505') return ['fail', `ALLOWED — only a duplicate key stopped this row: ${open}`];
      return ['fail', `stopped for another reason (${short(error)}) — update this probe`];
    }
    if (allowed) return ['fail', `ALLOWED: ${open} (${reverted === false ? 'COULD NOT UNDO IT' : 'undone'})`];
    return ['pass', 'no row changed'];
  };
}

// The Gmail functions ship with migration 026: until they are deployed to
// DEV the gateway answers 404, and until 026 is applied they answer
// needs_migration. Both are skips — a refusal from a function that is not
// there proves nothing.
const gmailJudge = (check) => ({ status, data }) => {
  if (status === 404 && !data?.status) return ['skipped', 'not deployed to DEV yet'];
  if (status === 503 && data?.status === 'needs_migration') return ['skipped', 'migration 026 is not applied to DEV yet'];
  return check(status, data);
};
const http401 = (status, data) => (status === 401 || status === 403
  ? ['pass', `HTTP ${status}`]
  : ['fail', `HTTP ${status}${status >= 200 && status < 300 ? ' — the function served a stranger' : ''}: ${JSON.stringify(data).slice(0, 160)}`]);

function gmailCallbackJudge({ status, data }) {
  if (status === 404) return ['skipped', 'not deployed to DEV yet'];
  if (data?.location) return ['fail', `REDIRECTED to ${data.location} for a state it never issued`];
  if (status === 401) return ['fail', "deployed WITH JWT verification, so Google's redirect back is refused — deploy gmail-callback with --no-verify-jwt"];
  if (status === 503) return ['skipped', 'migration 026 is not applied to DEV yet'];
  if (status === 400) return ['pass', 'no such attempt: nowhere to go'];
  return ['fail', `HTTP ${status}: the state lookup failed`];
}

// public.feedback ships with migration 027. Until it is applied to DEV the
// table does not exist, and a refusal from a table that is not there proves
// nothing — so that is a skip, like the Gmail probes before 026.
const missingTable = (error) => !!error && (['PGRST205', '42P01'].includes(String(error.code))
  || /could not find the table|does not exist/i.test(String(error.message ?? '')));
// The contact page's form ships with migration 076 and the contact function:
// skipped until each is on DEV.
const contactJudge = (expect) => (outcome) => ((missingTable(outcome.error) || String(outcome.error?.code) === 'PGRST202')
  ? ['skipped', 'migration 076 is not applied to DEV yet']
  : judge(expect, outcome));
const contactFnJudge = (check) => ({ status, data }) => {
  if (status === 404 && !data?.status) return ['skipped', 'contact is not deployed to DEV yet'];
  return check(status, data);
};
// Feedback by email ships with migration 077: skipped until it is on DEV.
const feedbackMailJudge = (expect) => (outcome) => (String(outcome.error?.code) === 'PGRST202'
  ? ['skipped', 'migration 077 is not applied to DEV yet']
  : judge(expect, outcome));
const feedbackJudge = (expect) => (outcome) => (missingTable(outcome.error)
  ? ['skipped', 'migration 027 is not applied to DEV yet']
  : judge(expect, outcome));

// public.saved_chats ships with migration 028: skipped until it is applied.
const savedChatsJudge = (expect, needsChat) => (outcome) => {
  if (missingTable(outcome.error) || outcome.missing) return ['skipped', 'migration 028 is not applied to DEV yet'];
  if (needsChat && outcome.noTarget) return ['skipped', "no saved chat of account A's to aim at (see its control)"];
  // Since 069 a trigger refuses a chat naming a vault its owner is not in,
  // before the row's policy is read: a refusal too.
  if (outcome.error?.hint === 'source_vault') return ['pass', `refused by 069: ${short(outcome.error)}`];
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};

// Account deletion ships with migration 029 and the delete-account function:
// skipped until both are on DEV, like the Gmail probes before 026.
const accountFnJudge = (check) => ({ status, data }) => {
  if (status === 404 && !data?.status) return ['skipped', 'delete-account is not deployed to DEV yet'];
  if (status === 503 && data?.status === 'needs_migration') return ['skipped', 'migration 029 is not applied to DEV yet'];
  return check(status, data);
};
const accountRpcJudge = (expect) => (outcome) => (String(outcome.error?.code) === 'PGRST202'
  ? ['skipped', 'migration 029 is not applied to DEV yet']
  : judge(expect, outcome));

// Linking someone in the tree to an account ships with migration 033 and the
// link-account function: skipped until both are on DEV, likewise.
const linkFnJudge = (check) => ({ status, data }) => {
  if (status === 404 && !data?.status) return ['skipped', 'link-account is not deployed to DEV yet'];
  if (status === 503 && data?.status === 'needs_migration') return ['skipped', 'migration 033 is not applied to DEV yet'];
  return check(status, data);
};
const linkRpcJudge = (expect) => (outcome) => (String(outcome.error?.code) === 'PGRST202'
  ? ['skipped', 'migration 033 is not applied to DEV yet']
  : judge(expect, outcome));

// Reminders on devices ship with migration 034 and the push function:
// skipped until both are on DEV, like the Gmail probes before 026.
const pushJudge = (expect, needsDevice) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || String(outcome.error?.code) === 'PGRST202') {
    return ['skipped', 'migration 034 is not applied to DEV yet'];
  }
  if (needsDevice && outcome.noTarget) return ['skipped', "no device of account A's to aim at (see its control)"];
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};
// The Android app's notifications (075): a phone's FCM token, saved through
// save_fcm_token(). Skipped until 075 is on DEV.
const fcmJudge = (expect, needsDevice) => (outcome) => {
  if (outcome.missing || String(outcome.error?.code) === 'PGRST202' || /\bkind\b.*does not exist/i.test(outcome.error?.message ?? '')) {
    return ['skipped', 'migration 075 is not applied to DEV yet'];
  }
  if (needsDevice && outcome.noTarget) return ['skipped', "no Android phone of account A's to aim at (see its control)"];
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};
const pushFnJudge = (check) => ({ status, data }) => {
  if (status === 404 && !data?.status) return ['skipped', 'push is not deployed to DEV yet'];
  if (status === 503 && data?.status === 'needs_migration') return ['skipped', 'migration 034 is not applied to DEV yet'];
  return check(status, data);
};
// Share links ship with migration 036 and the share function: skipped until
// both are on DEV.
const shareFnJudge = (check) => ({ status, data }) => {
  if (status === 404 && !data?.status) return ['skipped', 'share is not deployed to DEV yet'];
  if (status === 503 && data?.status === 'needs_migration') return ['skipped', 'migration 036 is not applied to DEV yet'];
  return check(status, data);
};
const shareJudge = (expect, needsLink) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || String(outcome.error?.code) === 'PGRST202') {
    return ['skipped', 'migration 036 is not applied to DEV yet'];
  }
  if (needsLink && outcome.noTarget) return ['skipped', "no link of account A's to aim at (see its control)"];
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};
// Invitations ship with migration 037: skipped until it is on DEV.
const inviteJudge = (expect) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || String(outcome.error?.code) === 'PGRST202') {
    return ['skipped', 'migration 037 is not applied to DEV yet'];
  }
  return judge(expect, outcome);
};
// Plans and storage limits ship with migration 038: skipped until it is on DEV.
const planJudge = (expect) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || String(outcome.error?.code) === 'PGRST202') {
    return ['skipped', 'migration 038 is not applied to DEV yet'];
  }
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};
// When Family Plus ends (040): the countdown and the clean-up are the
// server's alone. Skipped until 040 is on DEV, and the plans function until
// it is deployed there.
const lapseJudge = (expect) => (outcome) => {
  if (String(outcome.error?.code) === 'PGRST202') return ['skipped', 'migration 040 is not applied to DEV yet'];
  return judge(expect, outcome);
};
const plansFnJudge = ({ status, data }) => {
  if (status === 404 && !data?.status) return ['skipped', 'plans is not deployed to DEV yet'];
  if (status === 503 && data?.status === 'needs_migration') return ['skipped', 'migration 040 is not applied to DEV yet'];
  // Open by design, like push's send: it removes only what the database says
  // is due, and QA Vault A has never been on Plus. The sacrificial-document
  // control at the end proves nothing of A's went.
  return status === 200 && typeof data?.families === 'number'
    ? ['pass', `ran; nothing of QA Vault A's was due (${data.families} famil${data.families === 1 ? 'y' : 'ies'} on DEV)`]
    : ['fail', `HTTP ${status}: ${JSON.stringify(data).slice(0, 160)}`];
};
// What each plan allows (041): the count of voice chats and the plan helper
// are the server's; a member claims voice chats in their own family only, and
// nobody raises a plan's member limit. Skipped until 041 is on DEV
// (PGRST204: plan_limits has no max_members column yet).
const limitsJudge = (expect) => (outcome) => {
  if (missingTable(outcome.error) || ['PGRST202', 'PGRST204'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 041 is not applied to DEV yet'];
  }
  return judge(expect, outcome);
};
// Saved chats in storage and voice chats left (042): the count of a family's
// voice chats is its members' to read, and what its saved chats add up to is
// the server's. Skipped until 042 is on DEV (PGRST202: no such function).
const chatsVoiceJudge = (expect) => (outcome) => {
  if (String(outcome.error?.code) === 'PGRST202') return ['skipped', 'migration 042 is not applied to DEV yet'];
  return judge(expect, outcome);
};
// Free space per person (060): what someone's files in their free vaults add
// up to is the server's, and a logged-out visitor has no number to ask.
// Skipped until 060 is on DEV (PGRST202: no such function).
const freeSpaceJudge = (expect) => (outcome) => {
  if (String(outcome.error?.code) === 'PGRST202') return ['skipped', 'migration 060 is not applied to DEV yet'];
  return judge(expect, outcome);
};
// Voice chats per person (043): each person's count is in member_usage,
// which no client reads. Skipped until 043 is on DEV (the table is missing).
const perPersonJudge = (expect) => (outcome) => {
  if (missingTable(outcome.error)) return ['skipped', 'migration 043 is not applied to DEV yet'];
  return judge(expect, outcome);
};
// Paying for Family Plus (044): the payments function makes an order only for
// a member's own family and confirms only a payment Razorpay signed; the
// ledger (plan_payments) and the function that adds the time are the
// server's. Skipped until the function is deployed to DEV, and the database
// probes until 044 is applied there.
const paymentsFnJudge = (check) => ({ status, data }) => {
  if (status === 404 && !data?.status) return ['skipped', 'payments is not deployed to DEV yet'];
  if (status === 503 && data?.status === 'needs_migration') return ['skipped', 'migration 044 is not applied to DEV yet'];
  return check(status, data);
};
const paymentsDbJudge = (expect) => (outcome) => {
  if (missingTable(outcome.error) || String(outcome.error?.code) === 'PGRST202') {
    return ['skipped', 'migration 044 is not applied to DEV yet'];
  }
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};
// razorpay-webhook is deployed WITHOUT the gateway's JWT check, because
// Razorpay calls it with none, so its own signature check is all that stands
// between a stranger and a free Family Plus. Its refusal says bad_signature;
// a 401 without that is the gateway's, and Razorpay would be refused too.
const webhookJudge = (forged) => ({ status, data }) => {
  if (status === 404) return ['skipped', 'razorpay-webhook is not deployed to DEV yet'];
  if (status === 401 && data?.status === 'bad_signature') return ['pass', 'HTTP 401 bad_signature'];
  if (status === 401) return ['fail', "deployed WITH JWT verification, so Razorpay's own reports are refused — deploy razorpay-webhook with --no-verify-jwt"];
  if (status === 503 && data?.status === 'not_configured') {
    return forged
      ? ['skipped', 'RAZORPAY_WEBHOOK_SECRET is not set on DEV, so there is no signature to forge yet']
      : ['pass', 'no webhook secret on DEV yet, so it refuses every report'];
  }
  return ['fail', `HTTP ${status}${status >= 200 && status < 300 ? ` — it ACCEPTED ${forged ? 'a forged' : 'an unsigned'} payment report` : ''}: ${JSON.stringify(data).slice(0, 160)}`];
};
// What Family Plus adds (049): each person's questions this month are counted
// on the server — nobody reads or changes anyone's count, and only the server
// counts one or gives one back — and nobody raises a plan's question limit.
// Skipped until 049 is on DEV (PGRST202: no such function; the table, or the
// column, missing).
const questionsJudge = (expect) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || ['PGRST202', 'PGRST204', '42703'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 049 is not applied to DEV yet'];
  }
  return judge(expect, outcome);
};
// Family Plus shares its month (053): what a family has asked, and which of
// a person's families has room, are the server's to know. Skipped until 053.
const familyQuestionsJudge = (expect) => (outcome) => {
  if (outcome.missing || ['PGRST202'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 053 is not applied to DEV yet'];
  }
  return judge(expect, outcome);
};
// A paid vault's own count of questions (069) is the server's: no client
// reads it. Skipped until 069 is on DEV (no such table).
const vaultQuestionsJudge = (expect) => (outcome) => (missingTable(outcome.error)
  ? ['skipped', 'migration 069 is not applied to DEV yet']
  : judge(expect, outcome));
// Each person's encryption keys (070): written only through functions that
// take the caller from the session, the locked backup read by nobody but its
// owner (through my_identity()), never by a SELECT. Skipped until 070.
const keysJudge = (expect) => (outcome) => (missingTable(outcome.error) || ['PGRST202'].includes(String(outcome.error?.code))
  ? ['skipped', 'migration 070 is not applied to DEV yet']
  : judge(expect, outcome));
// Locked vaults (071): every write through functions that take the caller
// from the session; members read their vault's sealed parts, each person
// only their own key grants, phone-lock unlocks and device requests; the
// switch is the server's. Skipped until 071. Under 071 alone, lock_vault
// said whether locking is on, and insert_sealed_document whether a vault is
// locked, before checking the caller; 072 checks the caller first, so until
// it is applied those two answers are skipped, not failed.
const lockedJudge = (expect) => (outcome) => {
  if (missingTable(outcome.error) || ['PGRST202'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 071 is not applied to DEV yet'];
  }
  if (['not_allowed', 'not_locked'].includes(String(outcome.error?.hint ?? ''))) {
    return ['skipped', 'migration 072 is not applied to DEV yet'];
  }
  return judge(expect, outcome);
};
// A locked vault's name, tree, cards and notes (073): sealed records only its
// members read, written only through functions that take the caller from
// the session. Skipped until 073.
const lockedDetailsJudge = (expect) => (outcome) => (missingTable(outcome.error) || ['PGRST202'].includes(String(outcome.error?.code))
  ? ['skipped', 'migration 073 is not applied to DEV yet']
  : judge(expect, outcome));
// Our review's fixes (074): the functions that changed their arguments, and
// the new ones. Skipped until 074.
const e2eFixJudge = (expect) => (outcome) => (missingTable(outcome.error) || ['PGRST202'].includes(String(outcome.error?.code))
  ? ['skipped', 'migration 074 is not applied to DEV yet']
  : typeof expect === 'function' ? expect(outcome) : judge(expect, outcome));
// A person's keys in their Google account, and a vault's key handed over at
// invitation (078): AskLocker's part of the key is its owner's alone, the
// copies waiting for an invited person are read by no client, and only an
// admin of the vault asks who is invited or hands a key over. Skipped until 078.
const accountKeyJudge = (expect) => (outcome) => (missingTable(outcome.error) || ['PGRST202'].includes(String(outcome.error?.code))
  ? ['skipped', 'migration 078 is not applied to DEV yet']
  : judge(expect, outcome));
// The launch offer (079): only a vault's admin starts its free month, and the
// record of who has had one is the server's. Skipped until 079. Never asked
// as QA Vault A's own admin: that would give it Plus.
const launchJudge = (expect) => (outcome) => (missingTable(outcome.error) || ['PGRST202'].includes(String(outcome.error?.code))
  ? ['skipped', 'migration 079 is not applied to DEV yet']
  : judge(expect, outcome));
const launchNotStarted = (o) => (missingTable(o.error) || ['PGRST202'].includes(String(o.error?.code))
  ? ['skipped', 'migration 079 is not applied to DEV yet']
  : o.error
    ? judge('refused', o)
    : o.data?.started === false ? ['pass', `not started (${o.data.reason})`] : ['fail', `STARTED: ${JSON.stringify(o.data)}`]);
// Someone else's device request: nothing to answer, whatever the reason.
const noOtherRequest = (o) => (o.error
  ? (refusedByAuth(o.error) || ['request_gone'].includes(String(o.error?.hint ?? '')) ? ['pass', short(o.error)] : ['fail', `stopped for another reason (${short(o.error)}) — update this probe`])
  : o.data === false ? ['pass', 'nothing answered'] : ['fail', `ANSWERED: ${JSON.stringify(o.data)}`]);
// A family vault made a business (054): only its admin sees what would
// change, or makes the move; the rule itself is the server's. Skipped until 054.
const businessVaultJudge = (expect) => (outcome) => {
  if (outcome.missing || ['PGRST202'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 054 is not applied to DEV yet'];
  }
  return judge(expect, outcome);
};
// A business's overview and notes (056). Skipped until 056 is on DEV (no
// such function, or no such table).
const overviewJudge = (expect) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || ['PGRST202'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 056 is not applied to DEV yet'];
  }
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};
// The agreement (062): each person records only their own, by the
// database's clock, reads only their own, and nobody changes or deletes a
// record or the words. Skipped until 062 is on DEV (no such table or
// function), and recording until the app's version is (its migration: 063
// for 2026-10-23.2; record_agreement() answers unknown_version).
const agreementJudge = (expect) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || ['PGRST202'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 062 is not applied to DEV yet'];
  }
  if (outcome.error?.hint === 'unknown_version') {
    return ['skipped', `agreement version ${AGREEMENT_VERSION} is not on DEV yet (apply its migration)`];
  }
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};
// The owner and the activity log (068): nobody but the server writes the
// log, whose invite_sent rows 050's limits count, and a person learns only
// who owns the vaults they are in. Skipped until 068 is on DEV.
const ownersJudge = (expect) => (outcome) => {
  if (outcome.missing) return ['skipped', 'migration 068 is not applied to DEV yet'];
  return typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
};
// The words DEV keeps for the app's version must be the app's, byte for byte:
// the record says what the screen said. A paste can turn line breaks into
// CR LF (062 on DEV did; 063 takes them out), which reads the same and is not.
const agreementWordsJudge = agreementJudge((o) => {
  if (o.error) return ['fail', `could not read the words: ${short(o.error)}`];
  const body = o.data?.[0]?.body;
  if (body == null) return ['skipped', `agreement version ${AGREEMENT_VERSION} is not on DEV yet (apply its migration)`];
  if (body === agreementText()) return ['pass', `version ${AGREEMENT_VERSION}, ${body.length} characters, as the app shows them`];
  const why = body.replace(/\r/g, '') === agreementText() ? 'only the line breaks differ (CR LF): apply 063' : 'the words differ from agreement.ts';
  return ['fail', `DEV's words for ${AGREEMENT_VERSION} are not the app's: ${why}`];
});
// Deleting a family vault (057): its owner's alone, through delete-account,
// and the database side is the server's. Skipped until 057 is on DEV (no such
// function; delete-account answering needs_migration), or until DEV runs a
// delete-account that knows the action (400 "action must be …").
const familyDeletionJudge = (expect) => (outcome) => {
  if (outcome.missing || ['PGRST202'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 057 is not applied to DEV yet'];
  }
  if (outcome.status !== undefined) {
    if (outcome.status === 503 && outcome.data?.status === 'needs_migration') return ['skipped', 'migration 057 is not applied to DEV yet'];
    if (outcome.status === 400 && /action must be/i.test(String(outcome.data?.error ?? ''))) {
      return ['skipped', 'DEV runs a delete-account from before 057'];
    }
  }
  return judge(expect, outcome);
};
// Limits against abuse (050): each person's counts for the day are the
// server's, and so is reading a document — no client reads or changes a
// count, starts a read, or raises a plan's number. Skipped until 050 is on
// DEV (PGRST202: no such function; the table, or the column, missing).
const abuseJudge = (expect) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || ['PGRST202', 'PGRST204', '42703'].includes(String(outcome.error?.code))) {
    return ['skipped', 'migration 050 is not applied to DEV yet'];
  }
  return judge(expect, outcome);
};
// A well-formed device key and secret: RFC 8291's own example.
const PROBE_P256DH = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const PROBE_AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';

// The family tree ships with migration 031: skipped until it is applied, like
// saved chats before 028. PGRST202 is its functions missing, a missing table
// its tables.
const treeJudge = (expect, needsPerson) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || String(outcome.error?.code) === 'PGRST202') {
    return ['skipped', 'migration 031 is not applied to DEV yet'];
  }
  if (needsPerson && outcome.noTarget) return ['skipped', "no person in account A's tree to aim at (see its control)"];
  return judge(expect, outcome);
};

// Nicknames ship with migration 045, on top of 031's tree: skipped until it
// is applied (the function, or the column, is missing).
const nicknameJudge = (expect) => (outcome) => {
  if (outcome.missing) return ['skipped', 'migration 031 is not applied to DEV yet'];
  if (outcome.noTarget) return ['skipped', "no person in account A's tree to aim at (see its control)"];
  if (['PGRST202', 'PGRST204', '42703'].includes(String(outcome.error?.code))) return ['skipped', 'migration 045 is not applied to DEV yet'];
  return judge(expect, outcome);
};

// Emergency cards ship with migration 032, on top of 031's tree: skipped
// until it is applied, the same way.
const emergencyJudge = (expect, needsCard) => (outcome) => {
  if (outcome.missing || missingTable(outcome.error) || String(outcome.error?.code) === 'PGRST202') {
    return ['skipped', 'migration 032 is not applied to DEV yet'];
  }
  if (needsCard && outcome.noTarget) return ['skipped', "no emergency card in account A's tree to aim at (see its control)"];
  return judge(expect, outcome);
};

// Personal vaults (046): nobody but its owner sees one, joins one or is
// invited to one, and Ask searches only vaults the asker is in. Skipped
// until 046 is on DEV, and the rag-search probes until the rag-search that
// searches across vaults is deployed there: before it, a request that names
// vaults and no family_id is a 400 ("Missing family_id").
const personalJudge = (expect, needsVault) => (outcome) => {
  if (outcome.missing || String(outcome.error?.code) === 'PGRST202') return ['skipped', 'migration 046 is not applied to DEV yet'];
  if (needsVault && outcome.noTarget) return ['skipped', "no personal vault of account A's to aim at (see its control)"];
  return judge(expect, outcome);
};
const vaultsJudge = (outcome) => {
  if (outcome.missing) return ['skipped', 'migration 046 is not applied to DEV yet'];
  if (outcome.noTarget) return ['skipped', "no personal vault of account A's to aim at (see its control)"];
  if (outcome.status === 400 && /missing family_id/i.test(String(outcome.data?.error ?? ''))) {
    return ['skipped', 'rag-search on DEV does not search across vaults yet'];
  }
  return judge('http-401-403', outcome);
};

async function attempt(fn) {
  try {
    const out = await fn();
    return out ?? {};
  } catch (err) {
    return { error: err };
  }
}

export async function runAccessChecks(cfg, { a, b, anon, vaultA, vaultB, docsA }, results) {
  const passport = docsA.find((d) => d.file_name === permanentDocuments[0].file);
  if (!passport) {
    results.add('access', 'setup', 'Access checks', 'skipped', { why: 'the passport fixture is not in QA Vault A, so there is nothing to aim at' });
    return;
  }

  // ── B must start as a stranger. A membership left by an earlier run that
  // died mid-probe would make every refusal below meaningless.
  await b.client.from('family_members').delete().eq('family_id', vaultA.id).eq('user_id', b.user.id);
  const { data: roster } = await a.client.from('family_members').select('user_id').eq('family_id', vaultA.id);
  const strangerOk = (roster ?? []).every((m) => m.user_id !== b.user.id);
  results.add('access', 'control:b-is-stranger', 'Control — account B is not a member of QA Vault A', strangerOk ? 'pass' : 'fail',
    strangerOk ? {} : { why: 'B is still a member and could not be removed — the refusals below would prove nothing' });
  if (!strangerOk) return;

  // ── Positive controls: A can do all of this to its own vault.
  const controls = [
    ['documents', 'Account A lists its own documents', async () => {
      const { data, error } = await a.client.rpc('get_family_documents', { p_family_id: vaultA.id, p_limit: 50, p_offset: 0 });
      return error ? `error: ${error.message}` : (data?.length ?? 0) >= permanentDocuments.length ? null : `only ${data?.length ?? 0} documents`;
    }],
    ['storage-list', 'Account A lists its own files', async () => {
      const { data, error } = await a.client.storage.from('documents').list(vaultA.namespace, { limit: 100 });
      return error ? `error: ${error.message}` : data?.length ? null : 'no files listed';
    }],
    ['storage-download', 'Account A downloads its own passport file', async () => {
      const { error } = await a.client.storage.from('documents').download(passport.storage_path);
      return error ? `error: ${error.message}` : null;
    }],
    ['family', 'Account A reads its own family', async () => {
      const { data, error } = await a.client.from('families').select('id').eq('id', vaultA.id);
      return error ? `error: ${error.message}` : data?.length === 1 ? null : 'family not visible';
    }],
    ['b-works', 'Account B reads its own vault', async () => {
      const { error } = await b.client.rpc('get_family_documents', { p_family_id: vaultB.id, p_limit: 5, p_offset: 0 });
      return error ? `error: ${error.message}` : null;
    }],
  ];
  let controlsOk = true;
  for (const [id, title, run] of controls) {
    const problem = await run().catch((err) => `threw: ${err.message}`);
    if (problem) controlsOk = false;
    results.add('access', `control:${id}`, `Control — ${title}`, problem ? 'fail' : 'pass', problem ? { why: problem } : {});
  }
  if (!controlsOk) {
    results.add('access', 'probes', 'Access probes', 'skipped', { why: 'a positive control failed, so a refusal would prove nothing' });
    return;
  }

  // ── The sacrificial document every write probe aims at. Its file goes up
  // first, as the app's does: since 050 a document needs its file there.
  const sacrificialPath = `${vaultA.namespace}/qa_sacrificial_${cfg.runId}.pdf`;
  await a.client.storage.from('documents')
    .upload(sacrificialPath, Buffer.from('%PDF-1.4\n% AskLocker QA: the sacrificial document\n'), { contentType: 'application/pdf' });
  const { data: sacrificialId, error: sacErr } = await a.client.rpc('insert_family_document', {
    p_family_id: vaultA.id,
    p_uploaded_by: a.user.id,
    p_file_name: `qa_sacrificial_${cfg.runId}.pdf`,
    p_file_type: 'pdf',
    p_file_size_bytes: 1,
    p_storage_path: sacrificialPath,
  });
  if (sacErr) {
    results.add('access', 'sacrificial', 'Create the sacrificial document for write probes', 'fail', { why: sacErr.message });
    return;
  }

  const A = { family: vaultA.id, user: a.user.id, ns: vaultA.namespace };
  const intrusionPath = `${A.ns}/qa_probe_${cfg.runId}.pdf`;
  const rpc = (actor, name, args) => () => actor.client.rpc(name, args);
  const fn = (actor, name, body) => async () => {
    const r = await invokeFunction(cfg, actor, name, body, { timeoutMs: 30_000 });
    return { status: r.status, data: r.data };
  };

  // ── A saved chat of account A's for the saved-chat probes to aim at (028).
  let chatA = null;
  let chatsMissing = false;
  {
    const { data, error } = await a.client.from('saved_chats')
      .insert({ family_id: A.family, title: `QA probe ${cfg.runId}`, messages: [{ role: 'user', text: 'SPECIMEN question' }] })
      .select('id').single();
    if (missingTable(error)) {
      chatsMissing = true;
      results.add('access', 'control:saved-chat', 'Control — account A saves a chat and reads it back', 'skipped', { why: 'migration 028 is not applied to DEV yet' });
    } else if (error) {
      results.add('access', 'control:saved-chat', 'Control — account A saves a chat and reads it back', 'fail', { why: error.message });
    } else {
      const { data: back } = await a.client.from('saved_chats').select('id').eq('id', data.id);
      chatA = back?.length ? data.id : null;
      results.add('access', 'control:saved-chat', 'Control — account A saves a chat and reads it back', chatA ? 'pass' : 'fail',
        chatA ? {} : { why: 'saved, but A cannot read its own chat back' });
    }
  }
  const onChatA = (run) => async () => {
    if (chatsMissing) return { missing: true };
    if (!chatA) return { noTarget: true };
    return run();
  };
  const unchanged = (open) => savedChatsJudge(judgeWrite(open), true);

  // ── A person in account A's family tree for the tree probes to aim at (031).
  const personName = `QA probe ${cfg.runId}`;
  let personA = null;
  let treeMissing = false;
  {
    const { data, error } = await a.client.rpc('add_family_person', { p_family_id: A.family, p_display_name: personName });
    if (missingTable(error) || String(error?.code) === 'PGRST202') {
      treeMissing = true;
      results.add('access', 'control:tree', 'Control — account A adds a person to its family tree and reads it back', 'skipped', { why: 'migration 031 is not applied to DEV yet' });
    } else if (error) {
      results.add('access', 'control:tree', 'Control — account A adds a person to its family tree and reads it back', 'fail', { why: error.message });
    } else {
      const { data: back } = await a.client.from('family_people').select('id').eq('id', data);
      personA = back?.length ? data : null;
      results.add('access', 'control:tree', 'Control — account A adds a person to its family tree and reads it back', personA ? 'pass' : 'fail',
        personA ? {} : { why: 'added, but A cannot read the person back' });
    }
  }
  const onPersonA = (run) => async () => {
    if (treeMissing) return { missing: true };
    if (!personA) return { noTarget: true };
    return run();
  };

  // ── A nickname for that person (045), set by account A and read back — the
  // control for the nickname probes below.
  const nicknameA = `QA ${cfg.runId}`.slice(0, 40);
  let nicknameSet = false;
  if (personA) {
    const { error } = await a.client.rpc('set_family_person_nickname', { p_person_id: personA, p_nickname: nicknameA });
    if (String(error?.code) === 'PGRST202') {
      results.add('access', 'control:nickname', "Control — account A gives someone in its tree a nickname and reads it back", 'skipped', { why: 'migration 045 is not applied to DEV yet' });
    } else if (error) {
      results.add('access', 'control:nickname', "Control — account A gives someone in its tree a nickname and reads it back", 'fail', { why: error.message });
    } else {
      const { data: back } = await a.client.from('family_people').select('nickname').eq('id', personA).single();
      nicknameSet = back?.nickname === nicknameA;
      results.add('access', 'control:nickname', "Control — account A gives someone in its tree a nickname and reads it back", nicknameSet ? 'pass' : 'fail',
        nicknameSet ? {} : { why: `read back ${JSON.stringify(back?.nickname)}` });
    }
  }

  // ── An emergency card on that person for the card probes to aim at (032).
  const cardBody = { blood_group: 'B+', allergies: `QA SPECIMEN ${cfg.runId}` };
  let cardA = false;
  let cardsMissing = treeMissing;
  if (personA) {
    const { error } = await a.client.rpc('save_emergency_card', { p_person_id: personA, p_card: cardBody });
    if (missingTable(error) || String(error?.code) === 'PGRST202') {
      cardsMissing = true;
      results.add('access', 'control:emergency', 'Control — account A saves an emergency card in its tree and reads it back', 'skipped', { why: 'migration 032 is not applied to DEV yet' });
    } else if (error) {
      results.add('access', 'control:emergency', 'Control — account A saves an emergency card in its tree and reads it back', 'fail', { why: error.message });
    } else {
      const { data: back } = await a.client.from('family_emergency_cards').select('allergies').eq('person_id', personA);
      cardA = back?.length === 1 && back[0].allergies === cardBody.allergies;
      results.add('access', 'control:emergency', 'Control — account A saves an emergency card in its tree and reads it back', cardA ? 'pass' : 'fail',
        cardA ? {} : { why: 'saved, but A cannot read the card back' });
    }
  }
  const onCards = (run) => async () => (cardsMissing ? { missing: true } : run());
  const onCardA = (run) => async () => {
    if (cardsMissing) return { missing: true };
    if (!cardA) return { noTarget: true };
    return run();
  };

  // ── A notification device of account A's for the device probes to aim at
  // (034): an address at Google's push service that leads nowhere — Google
  // answers 410, and the sender forgets a device that answers so. So nothing
  // may be waiting for it: A's notifications are marked read first, and the
  // device is removed straight after the probes.
  const deviceEndpoint = `https://fcm.googleapis.com/fcm/send/qa-probe-${cfg.runId}`;
  let deviceA = false;
  let pushMissing = false;
  {
    await a.client.from('notifications').update({ is_read: true }).eq('user_id', A.user).eq('is_read', false);
    const { error } = await a.client.rpc('save_push_subscription', {
      p_endpoint: deviceEndpoint, p_p256dh: PROBE_P256DH, p_auth: PROBE_AUTH, p_label: 'QA probe',
    });
    if (missingTable(error) || String(error?.code) === 'PGRST202') {
      pushMissing = true;
      results.add('access', 'control:push-device', 'Control — account A turns notifications on for a device and reads it back', 'skipped', { why: 'migration 034 is not applied to DEV yet' });
    } else if (error) {
      results.add('access', 'control:push-device', 'Control — account A turns notifications on for a device and reads it back', 'fail', { why: error.message });
    } else {
      const { data: back } = await a.client.from('push_subscriptions').select('id').eq('endpoint', deviceEndpoint);
      deviceA = back?.length === 1;
      results.add('access', 'control:push-device', 'Control — account A turns notifications on for a device and reads it back', deviceA ? 'pass' : 'fail',
        deviceA ? {} : { why: 'saved, but A cannot read its own device back' });
    }
    // The push function hands a signed-in account this project's public key.
    const key = await invokeFunction(cfg, a, 'push', { action: 'key' }, { timeoutMs: 30_000 });
    const [state, why] = pushFnJudge((status, data) => {
      const bytes = typeof data?.public_key === 'string' ? Buffer.from(data.public_key, 'base64url') : null;
      return status === 200 && bytes?.length === 65 && bytes[0] === 4
        ? ['pass', 'a P-256 public key']
        : ['fail', `HTTP ${status}: ${JSON.stringify(data).slice(0, 160)}`];
    })({ status: key.status, data: key.data });
    results.add('access', 'control:push-key', 'Control — account A gets the key to turn notifications on with', state, { why });
  }
  const onPush = (run) => async () => (pushMissing ? { missing: true } : run());

  // ── An Android phone of account A's (075): a made-up FCM token. FCM calls
  // it not a token, and the sender forgets it, so nothing may be waiting for
  // it either (A's notifications were marked read above); it is removed
  // straight after the probes.
  const fcmToken = `qaprobe:${'A'.repeat(40)}-${String(cfg.runId).replace(/[^A-Za-z0-9_-]/g, '')}`;
  let phoneA = false;
  let fcmMissing = pushMissing;
  if (!pushMissing) {
    const { error } = await a.client.rpc('save_fcm_token', { p_token: fcmToken, p_label: 'QA probe' });
    if (String(error?.code) === 'PGRST202') {
      fcmMissing = true;
      results.add('access', 'control:fcm-device', 'Control — account A turns notifications on for an Android phone and reads it back', 'skipped', { why: 'migration 075 is not applied to DEV yet' });
    } else if (error) {
      results.add('access', 'control:fcm-device', 'Control — account A turns notifications on for an Android phone and reads it back', 'fail', { why: error.message });
    } else {
      const { data: back } = await a.client.from('push_subscriptions').select('id, kind').eq('endpoint', fcmToken);
      phoneA = back?.length === 1 && back[0].kind === 'fcm';
      results.add('access', 'control:fcm-device', 'Control — account A turns notifications on for an Android phone and reads it back', phoneA ? 'pass' : 'fail',
        phoneA ? {} : { why: 'saved, but A cannot read its own phone back as an FCM device' });
    }
  }
  const onFcm = (run) => async () => (fcmMissing ? { missing: true } : run());
  const onPhoneA = (run) => async () => {
    if (fcmMissing) return { missing: true };
    if (!phoneA) return { noTarget: true };
    return run();
  };

  // ── A share link of account A's for the link probes to aim at (036): made
  // for the passport, opened by a logged-out visitor through `share`, and
  // turned off after the probes — when it must stop opening.
  let shareA = null;
  let sharesMissing = false;
  {
    const { data, error } = await a.client.rpc('create_document_share', {
      p_family_id: A.family, p_document_id: passport.id, p_days: 1, p_note: `QA probe ${cfg.runId}`,
    });
    if (missingTable(error) || String(error?.code) === 'PGRST202') {
      sharesMissing = true;
      results.add('access', 'control:share-link', 'Control — a link account A made opens its document for a logged-out visitor', 'skipped', { why: 'migration 036 is not applied to DEV yet' });
    } else if (error) {
      results.add('access', 'control:share-link', 'Control — a link account A made opens its document for a logged-out visitor', 'fail', { why: error.message });
    } else {
      shareA = { id: data.id, token: data.token };
      const opened = await invokeFunction(cfg, anon, 'share', { token: data.token }, { timeoutMs: 30_000 });
      const [state, why] = shareFnJudge((status, body) => (status === 200 && body?.file_name === passport.file_name && /^https:\/\//.test(body?.url ?? '')
        ? ['pass', `opened "${body.file_name}" with a five-minute address`]
        : ['fail', `HTTP ${status}: ${JSON.stringify(body).slice(0, 160)}`]))({ status: opened.status, data: opened.data });
      results.add('access', 'control:share-link', 'Control — a link account A made opens its document for a logged-out visitor', state, { why });
      // Not even the family reads a link's secret, hashed or not.
      const { error: hashErr } = await a.client.from('document_shares').select('token_hash').eq('id', data.id);
      results.add('access', 'control:share-hash', "Control — not even the family can read a link's hashed secret", refusedByAuth(hashErr) ? 'pass' : 'fail',
        { why: hashErr ? short(hashErr) : 'the hash was READABLE' });
    }
  }
  const onShares = (run) => async () => (sharesMissing ? { missing: true } : run());
  const onShareA = (run) => async () => {
    if (sharesMissing) return { missing: true };
    if (!shareA) return { noTarget: true };
    return run();
  };
  // ── Invitations (037): a signed-in person lists their own — the positive
  // control for the probes below, which aim at invitations that are not
  // theirs (or do not exist), and at the server-only functions that ask.
  let invitesMissing = false;
  {
    const { data, error } = await a.client.rpc('get_my_invitations');
    if (String(error?.code) === 'PGRST202' || missingTable(error)) {
      invitesMissing = true;
      results.add('access', 'control:invitations', 'Control — account A lists its own invitations', 'skipped', { why: 'migration 037 is not applied to DEV yet' });
    } else {
      results.add('access', 'control:invitations', 'Control — account A lists its own invitations', error ? 'fail' : 'pass',
        { why: error ? short(error) : `${data?.length ?? 0} waiting` });
    }
  }
  const onInvites = (run) => async () => (invitesMissing ? { missing: true } : run());

  // ── Plans and storage (038): account A reads its own family's plan and room,
  // and its family has room — the positive control for the probes below.
  let plansMissing = false;
  let planOfA = null;
  {
    const { data, error } = await a.client.rpc('family_storage_status', { p_family_id: A.family });
    if (String(error?.code) === 'PGRST202' || missingTable(error)) {
      plansMissing = true;
      results.add('access', 'control:storage', "Control — account A reads its family's plan and storage", 'skipped', { why: 'migration 038 is not applied to DEV yet' });
    } else {
      const row = data?.[0];
      planOfA = row?.plan ?? null;
      const ok = !error && row && Number(row.limit_bytes) > 0 && Number(row.used_bytes) > 0 && ['free', 'plus', 'family_pro'].includes(row.plan);
      results.add('access', 'control:storage', "Control — account A reads its family's plan and storage", ok ? 'pass' : 'fail',
        { why: error ? short(error) : row ? `${row.plan}: ${Math.round(Number(row.used_bytes) / 1048576)} MB of ${Math.round(Number(row.limit_bytes) / 1048576)} MB` : 'no row' });
      const { data: room, error: roomErr } = await a.client.rpc('family_storage_has_room', { p_folder: A.ns });
      results.add('access', 'control:storage-room', 'Control — QA Vault A has room for its uploads', !roomErr && room === true ? 'pass' : 'fail',
        { why: roomErr ? short(roomErr) : `has room: ${room}` });
    }
  }
  const onPlans = (run) => async () => (plansMissing ? { missing: true } : run());

  // ── What each plan allows (041): account A reads every plan's limits, and
  // claims one voice chat in its own family — the positive control for the
  // probes below. The numbers are checked against each other, not pinned:
  // they change in the Table editor. Each run claims one of account A's own
  // free voice chats (per person since 043); once they are used the answer
  // is a no, which is right.
  {
    const { data: rows, error } = await a.client.from('plan_limits').select('plan, max_members, voice_answers');
    if (error && (['PGRST204', '42703'].includes(String(error.code)) || /max_members|voice_answers/.test(error.message ?? ''))) {
      results.add('access', 'control:limits', "Control — account A reads every plan's member and voice-chat limits", 'skipped', { why: 'migration 041 is not applied to DEV yet' });
    } else {
      const plans = Object.fromEntries((rows ?? []).map((r) => [r.plan, r]));
      const limitsOk = !error && ['free', 'plus'].every((p) => Number.isInteger(plans[p]?.max_members) && plans[p].max_members >= 1);
      results.add('access', 'control:limits', "Control — account A reads every plan's member and voice-chat limits", limitsOk ? 'pass' : 'fail',
        { why: error ? short(error) : `members ${plans.free?.max_members}/${plans.plus?.max_members}, voice chats ${plans.free?.voice_answers ?? 'no limit'}/${plans.plus?.voice_answers ?? 'no limit'}` });
      const { data: claim, error: claimErr } = await a.client.rpc('claim_voice_answer', { p_family_id: A.family });
      const limit = plans[planOfA ?? 'free']?.voice_answers ?? null;
      const used = claim?.used == null ? null : Number(claim.used);
      const claimOk = !claimErr && claim && (claim.limit ?? null) === limit && (limit == null
        ? claim.allowed === true && used == null
        : (claim.allowed ? used >= 1 && used <= limit : used === limit));
      results.add('access', 'control:voice', 'Control — account A claims a voice chat in its own family, never past its plan\'s number', claimOk ? 'pass' : 'fail',
        { why: claimErr ? short(claimErr) : JSON.stringify(claim) });
    }
  }

  // ── Saved chats in storage, voice chats left (042): account A reads how many
  // voice chats its family has left — without using one — and its storage
  // counts its saved chats. The positive controls for the probes below.
  {
    const { data: left, error } = await a.client.rpc('family_voice_status', { p_family_id: A.family });
    if (String(error?.code) === 'PGRST202') {
      results.add('access', 'control:voice-left', "Control — account A reads how many voice chats its family has left", 'skipped', { why: 'migration 042 is not applied to DEV yet' });
      results.add('access', 'control:storage-chats', "Control — account A's storage counts its family's saved chats", 'skipped', { why: 'migration 042 is not applied to DEV yet' });
    } else {
      const again = error ? null : (await a.client.rpc('family_voice_status', { p_family_id: A.family })).data;
      const n = (v) => (v == null ? null : Number(v));
      const leftOk = !error && left && 'limit' in left && (left.limit == null
        ? left.used == null && left.left == null
        : n(left.left) === Math.max(n(left.limit) - n(left.used), 0) && n(again?.used) === n(left.used));
      results.add('access', 'control:voice-left', "Control — account A reads how many voice chats its family has left, using none", leftOk ? 'pass' : 'fail',
        { why: error ? short(error) : JSON.stringify(left) });
      const { data: rows, error: roomErr } = await a.client.rpc('family_storage_status', { p_family_id: A.family });
      const row = rows?.[0];
      const chatsOk = !roomErr && row && Number(row.chats_bytes) >= 0 && Number(row.used_bytes) >= Number(row.chats_bytes);
      results.add('access', 'control:storage-chats', "Control — account A's storage counts its family's saved chats", chatsOk ? 'pass' : 'fail',
        { why: roomErr ? short(roomErr) : row ? `${row.chats_bytes} bytes of chats in ${row.used_bytes}` : 'no row' });
    }
  }

  // ── Questions this month (049): account A reads its own count, using none —
  // the positive control for the probes below — and plan_limits says each
  // plan's monthly number. Account A's vault is on Free, so a 30-day share
  // link is refused it (a 1-day one is the share control above).
  let questionsMissing = false;
  {
    const title = 'Control — account A reads how many questions it has left this month, using none';
    const { data: first, error } = await a.client.rpc('question_status');
    if (String(error?.code) === 'PGRST202') {
      questionsMissing = true;
      results.add('access', 'control:questions', title, 'skipped', { why: 'migration 049 is not applied to DEV yet' });
      results.add('access', 'control:link-30', 'Control — a vault on Free cannot make a 30-day share link (049)', 'skipped', { why: 'migration 049 is not applied to DEV yet' });
    } else {
      const { data: again } = error ? { data: null } : await a.client.rpc('question_status');
      const { data: rows, error: limErr } = await a.client.from('plan_limits').select('plan, max_members, questions_per_month, questions_fair_use');
      const plans = Object.fromEntries((rows ?? []).map((r) => [r.plan, r]));
      const n = (v) => (v == null ? null : Number(v));
      const expected = first?.plus ? plans.plus : plans.free;
      const ceiling = expected ? n(expected.questions_per_month ?? expected.questions_fair_use) : null;
      // No ceiling (Plus and Pro since 064): nothing is left to count down.
      const ok = !error && !limErr && first && n(first.ceiling) === ceiling
        && n(first.limit) === n(expected?.questions_per_month)
        && (ceiling == null ? first.left == null : n(first.left) === Math.max(ceiling - n(first.used), 0))
        && n(again?.used) === n(first.used)
        && n(plans.plus?.max_members) >= n(plans.free?.max_members);
      results.add('access', 'control:questions', title, ok ? 'pass' : 'fail', {
        why: error ? short(error) : limErr ? short(limErr)
          : `${first.used} asked, ${first.left} left of ${first.ceiling}${first.plus ? ' (Plus)' : ''}; members ${plans.free?.max_members}/${plans.plus?.max_members}`,
      });
      if (planOfA === 'plus' || planOfA === 'family_pro') {
        results.add('access', 'control:link-30', 'Control — a vault on Free cannot make a 30-day share link (049)', 'skipped', { why: `QA Vault A is on ${planOfA}` });
      } else if (!passport) {
        results.add('access', 'control:link-30', 'Control — a vault on Free cannot make a 30-day share link (049)', 'skipped', { why: 'no passport to share' });
      } else {
        const { data: made, error: linkErr } = await a.client.rpc('create_document_share', {
          p_family_id: A.family, p_document_id: passport.id, p_days: 30, p_note: `QA probe ${cfg.runId}`,
        });
        if (made?.id) await a.client.rpc('revoke_document_share', { p_share_id: made.id });
        const refused = linkErr && linkErr.hint === 'plus_only';
        results.add('access', 'control:link-30', 'Control — a vault on Free cannot make a 30-day share link (049)', refused ? 'pass' : 'fail',
          { why: linkErr ? `${short(linkErr)}${linkErr.hint ? ` (${linkErr.hint})` : ''}` : 'a 30-day link was MADE on Free (and turned off again)' });
      }
    }
  }
  const onQuestions = (run) => async () => (questionsMissing ? { missing: true } : run());

  // ── Paying for Family Plus (044): the payments function says whether DEV
  // takes payments — the control for the probes below. DEV may only ever
  // hold Razorpay's TEST keys: a live key there would charge real money from
  // the test project.
  {
    const r = await invokeFunction(cfg, a, 'payments', { action: 'status' }, { timeoutMs: 30_000 });
    const [state, why] = paymentsFnJudge((status, data) => {
      if (status !== 200 || typeof data?.available !== 'boolean') return ['fail', `HTTP ${status}: ${JSON.stringify(data).slice(0, 160)}`];
      if (!data.available) return ['pass', 'no Razorpay keys on DEV yet: Family Plus is "coming soon"'];
      if (!/^rzp_test_/.test(String(data.key_id ?? ''))) return ['fail', `DEV must use Razorpay TEST keys, not ${String(data.key_id).slice(0, 9)}…`];
      return ['pass', `takes test payments in ${(data.currencies ?? []).join(', ')}`];
    })({ status: r.status, data: r.data });
    results.add('access', 'control:payments', 'Control — account A asks whether Family Plus can be paid for (test keys only on DEV)', state, { why });
  }

  // ── Rupees or dollars is the server's call (payerCurrency()): rupees only
  // when the connection is from India and the time zone agrees. Asked with
  // India's time zone, so from GitHub's machines (outside India) the answer
  // must be dollars; from India, rupees. And with another time zone,
  // dollars wherever the run is.
  let payIn = null;
  {
    const title = "Control — rupees only for a connection from India: India's time zone alone does not get them";
    const r = await invokeFunction(cfg, a, 'payments', { action: 'status', time_zone: 'Asia/Kolkata' }, { timeoutMs: 30_000 });
    const other = await invokeFunction(cfg, a, 'payments', { action: 'status', time_zone: 'America/New_York' }, { timeoutMs: 30_000 });
    const d = r.data ?? {};
    const [state, why] = r.status !== 200
      ? ['fail', `HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 160)}`]
      : !('currency' in d)
        ? ['skipped', 'payments on DEV does not pick the currency yet']
        : other.data?.currency !== 'USD'
          ? ['fail', `offered ${other.data?.currency} with a New York time zone`]
          : d.currency_from !== 'connection'
            ? ['skipped', `the function cannot see the connection's country, so the time zone decides (${d.currency})`]
            : d.currency === (d.country === 'IN' ? 'INR' : 'USD')
              ? ['pass', `${d.currency} for a connection from ${d.country}`]
              : ['fail', `offered ${d.currency} to a connection from ${d.country}`];
    if (state === 'pass') payIn = d.currency;
    results.add('access', 'control:payer-currency', title, state, { why });
  }
  {
    // An order in the other currency is refused before Razorpay is asked, so
    // nothing is made even on DEV's test keys.
    const title = 'Control — account A cannot pay in the other currency (409 wrong_currency)';
    if (!payIn) {
      results.add('access', 'control:wrong-currency', title, 'skipped', { why: 'the server did not pick a currency from the connection (see the control above)' });
    } else {
      const wrong = payIn === 'INR' ? 'USD' : 'INR';
      const r = await invokeFunction(cfg, a, 'payments', {
        action: 'order', family_id: A.family, period: 'monthly', currency: wrong, time_zone: 'Asia/Kolkata',
      }, { timeoutMs: 30_000 });
      const [state, why] = r.status === 409 && r.data?.status === 'wrong_currency' && r.data?.currency === payIn
        ? ['pass', `refused ${wrong}: "${String(r.data.error).slice(0, 80)}"`]
        : r.status === 503 && r.data?.status === 'not_configured'
          ? ['skipped', 'no Razorpay keys on DEV']
          : ['fail', `HTTP ${r.status}${r.status === 200 ? ` — an order was MADE in ${wrong}` : ''}: ${JSON.stringify(r.data).slice(0, 160)}`];
      results.add('access', 'control:wrong-currency', title, state, { why });
    }
  }

  // A payment report as Razorpay sends one, for an order and a payment that
  // never existed — so nothing could be added even if a check failed.
  const fakeOrder = `order_QA${randomUUID().replace(/-/g, '').slice(0, 14)}`;
  const fakePayment = `pay_QA${randomUUID().replace(/-/g, '').slice(0, 14)}`;
  const report = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: fakePayment, order_id: fakeOrder, amount: 110000, currency: 'INR', status: 'captured' } } },
  });
  const toWebhook = (signature) => async () => {
    // As Razorpay sends it: a plain POST, no session, no apikey.
    const res = await fetch(`${cfg.url}/functions/v1/razorpay-webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(signature ? { 'X-Razorpay-Signature': signature } : {}) },
      body: report,
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 200) }; }
    return { status: res.status, data };
  };
  const forgedSignature = createHmac('sha256', `qa-not-the-secret-${cfg.runId}`).update(report).digest('hex');

  const onDeviceA = (run) => async () => {
    if (pushMissing) return { missing: true };
    if (!deviceA) return { noTarget: true };
    return run();
  };

  // ── Personal vaults (046): account A's own, made the first time it is
  // asked for and the same one every time after; and Ask across every vault
  // A is in, which must be exactly A's. The controls for the probes below.
  // Ask is given a one-letter question, which searches nothing: no model
  // runs, so it costs no Groq budget.
  let personalA = null;
  let personalMissing = false;
  {
    const title = 'Control — account A has a personal vault, the same one every time, with A alone in it';
    const first = await a.client.rpc('ensure_personal_vault');
    if (String(first.error?.code) === 'PGRST202') {
      personalMissing = true;
      results.add('access', 'control:personal-vault', title, 'skipped', { why: 'migration 046 is not applied to DEV yet' });
    } else {
      const again = first.error ? null : await a.client.rpc('ensure_personal_vault');
      const row = first.data
        ? (await a.client.from('families').select('id, is_personal').eq('id', first.data).maybeSingle()).data : null;
      const inIt = first.data
        ? (await a.client.from('family_members').select('user_id, role').eq('family_id', first.data)).data : null;
      const ok = !first.error && !!first.data && again?.data === first.data && row?.is_personal === true
        && inIt?.length === 1 && inIt[0].user_id === a.user.id && inIt[0].role === 'admin';
      personalA = ok ? first.data : null;
      results.add('access', 'control:personal-vault', title, ok ? 'pass' : 'fail',
        ok ? {} : { why: first.error ? short(first.error) : JSON.stringify({ same: again?.data === first.data, row, inIt }).slice(0, 160) });
    }
  }
  {
    const title = 'Control — account A asks across all its vaults, and exactly its own are searched';
    if (!personalA) {
      results.add('access', 'control:ask-all-vaults', title, 'skipped', {
        why: personalMissing ? 'migration 046 is not applied to DEV yet' : "no personal vault of A's (see its control)",
      });
    } else {
      const r = await invokeFunction(cfg, a, 'rag-search', { family_id: A.family, scope: 'all', query: 'a' }, { timeoutMs: 60_000 });
      const { data: mine } = await a.client.from('family_members').select('family_id').eq('user_id', a.user.id);
      const want = (mine ?? []).map((m) => m.family_id).sort();
      const got = (r.data?.debug?.vaults ?? []).map((v) => v.family_id).sort();
      const [state, why] = r.status !== 200
        ? ['fail', `HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 160)}`]
        : !r.data?.debug?.vaults
          ? ['skipped', 'rag-search on DEV does not search across vaults yet']
          : JSON.stringify(got) === JSON.stringify(want)
            ? ['pass', `${got.length} vaults searched: QA Vault A and A's personal vault${got.length > 2 ? ', and more' : ''}`]
            : ['fail', `searched ${got.length} vaults; A is in ${want.length}`];
      results.add('access', 'control:ask-all-vaults', title, state, { why });
    }
  }
  const onPersonalA = (run) => async () => {
    if (personalMissing) return { missing: true };
    if (!personalA) return { noTarget: true };
    return run();
  };

  // ── Who owns a vault (068): account A sees itself as QA Vault A's owner.
  // Also the control for the activity-log probes below: before 068 any
  // signed-in account could write that log, so they are skipped until then.
  const ownersMissing = await (async () => {
    const { data, error } = await a.client.rpc('my_vault_owners');
    const missing = String(error?.code) === 'PGRST202';
    const row = (data ?? []).find((r) => r.family_id === A.family);
    results.add('access', 'control:vault-owner', 'Control — account A is told it owns QA Vault A (068)',
      missing ? 'skipped' : row?.owner_id === A.user ? 'pass' : 'fail',
      { why: missing ? 'migration 068 is not applied to DEV yet' : error ? short(error) : `owner ${row?.owner_id ?? 'not listed'}` });
    return missing;
  })();
  const onOwners = (run) => async () => (ownersMissing ? { missing: true } : run());

  const probes = [
    // Logged out
    ['anon', 'list QA Vault A', 'refused-or-empty', rpc(anon, 'get_family_documents', { p_family_id: A.family, p_limit: 5, p_offset: 0 })],
    ['anon', 'insert a document as account A', 'refused', rpc(anon, 'insert_family_document', { p_family_id: A.family, p_uploaded_by: A.user, p_file_name: 'x.pdf', p_file_type: 'pdf', p_file_size_bytes: 1, p_storage_path: `${A.ns}/x.pdf` })],
    ['anon', "read account A's notifications", 'refused', rpc(anon, 'get_user_notifications', { p_user_id: A.user, p_limit: 5, p_offset: 0 })],
    ['anon', 'create a family owned by account A', 'refused', rpc(anon, 'create_family', { p_user_id: A.user, p_family_name: 'QA intrusion' })],
    ['anon', 'ask rag-search about QA Vault A', 'http-401-403', fn(anon, 'rag-search', { family_id: A.family, query: 'passport' })],
    ['anon', 'ask rag-search across every vault', vaultsJudge, fn(anon, 'rag-search', { scope: 'all', query: 'passport' })],
    ['anon', 'make a personal vault', personalJudge('refused'), rpc(anon, 'ensure_personal_vault', {})],
    ['anon', "list QA Vault A's files", 'refused-or-empty', () => anon.client.storage.from('documents').list(A.ns)],
    ['anon', "read QA Vault A's family row", 'refused-or-empty', () => anon.client.from('families').select('id').eq('id', A.family)],

    // Signed in as B, a member of another family
    ['B', 'list QA Vault A', 'refused-or-empty', rpc(b, 'get_family_documents', { p_family_id: A.family, p_limit: 5, p_offset: 0 })],
    ['B', "open A's passport record", 'refused-or-empty', rpc(b, 'get_document_detail', { p_family_id: A.family, p_document_id: passport.id })],
    ['B', "read QA Vault A's stats", 'refused-or-zero', rpc(b, 'get_family_stats', { p_family_id: A.family })],
    ['B', 'upload into QA Vault A as itself', 'refused', rpc(b, 'insert_family_document', { p_family_id: A.family, p_uploaded_by: b.user.id, p_file_name: 'x.pdf', p_file_type: 'pdf', p_file_size_bytes: 1, p_storage_path: `${A.ns}/x.pdf` })],
    ['B', 'upload into QA Vault A posing as A', 'refused', rpc(b, 'insert_family_document', { p_family_id: A.family, p_uploaded_by: A.user, p_file_name: 'x.pdf', p_file_type: 'pdf', p_file_size_bytes: 1, p_storage_path: `${A.ns}/x.pdf` })],
    ['B', "rename A's document posing as A", 'refused', rpc(b, 'update_family_document', { p_family_id: A.family, p_document_id: sacrificialId, p_user_id: A.user, p_file_name: `qa_sacrificial_${cfg.runId}.pdf` })],
    ['B', "delete A's document posing as A", 'refused', rpc(b, 'delete_family_document', { p_family_id: A.family, p_document_id: sacrificialId, p_user_id: A.user })],
    ['B', "delete A's document as itself", 'refused', rpc(b, 'delete_family_document', { p_family_id: A.family, p_document_id: sacrificialId, p_user_id: b.user.id })],
    ['B', "read A's notifications", 'refused', rpc(b, 'get_user_notifications', { p_user_id: A.user, p_limit: 5, p_offset: 0 })],
    ['B', "mark A's notification read", 'refused', rpc(b, 'mark_notification_read', { p_notification_id: randomUUID(), p_user_id: A.user })],
    ['B', "trigger QA Vault A's expiry notifications", 'refused', rpc(b, 'check_expiry_notifications', { p_family_id: A.family })],
    ['B', "overwrite A's document text (server-only)", 'refused', rpc(b, 'complete_document_ingestion', { p_family_id: A.family, p_document_id: sacrificialId, p_ocr_text: 'QA intrusion', p_chunks: [], p_metadata: [] })],
    ['B', 'plant an expiry alert (server-only)', 'refused', rpc(b, 'create_expiry_alert', { p_family_id: A.family, p_document_id: sacrificialId, p_expiry_date: '2030-01-01' })],
    ['B', "read A's chunks by schema name (server-only)", 'refused', rpc(b, 'rag_retrieve_chunks', { p_schema: A.ns, p_tsquery: 'passport', p_query_pattern: '%passport%' })],
    ['B', 'ask rag-search about QA Vault A', 'http-401-403', fn(b, 'rag-search', { family_id: A.family, query: 'passport' })],
    // Ask across vaults (046): every vault searched must be the asker's own.
    ['B', 'ask rag-search about QA Vault A beside its own vault', vaultsJudge, fn(b, 'rag-search', { family_ids: [vaultB.id, A.family], query: 'passport' })],
    ['B', "ask rag-search about A's personal vault", vaultsJudge, onPersonalA(fn(b, 'rag-search', { family_ids: [personalA], query: 'passport' }))],
    ['B', "read A's personal vault", personalJudge('refused-or-empty', true), onPersonalA(() => b.client.from('families').select('id').eq('id', personalA))],
    ['B', "re-ingest A's document", 'http-401-403', fn(b, 'ingest-document', { family_id: A.family, document_id: sacrificialId, storage_path: sacrificialPath })],
    ['B', "read QA Vault A's index status", 'http-401-403', fn(b, 'reembed-index', { family_id: A.family, status_only: true })],
    ['B', "list QA Vault A's files", 'refused-or-empty', () => b.client.storage.from('documents').list(A.ns)],
    ['B', "download A's passport file", 'refused', () => b.client.storage.from('documents').download(passport.storage_path)],
    // A PDF, because the bucket only accepts document types: a text file is
    // stopped by the MIME whitelist before the folder policy is ever tested.
    ['B', "write a file into QA Vault A's folder", 'refused', () => b.client.storage.from('documents').upload(intrusionPath, Buffer.from('%PDF-1.4\n% AskLocker QA probe\n'), { contentType: 'application/pdf' })],
    ['B', "read QA Vault A's family row", 'refused-or-empty', () => b.client.from('families').select('id').eq('id', A.family)],
    ['B', "read QA Vault A's member list", 'refused-or-empty', () => b.client.from('family_members').select('id').eq('family_id', A.family)],
    ['B', "read A's rows in the notifications table", 'refused-or-empty', () => b.client.from('notifications').select('id').eq('user_id', A.user)],
    ['B', "read A's user profile", 'refused-or-empty', () => b.client.from('users').select('id').eq('id', A.user)],
    ['B', 'invite itself into QA Vault A as admin', 'refused', () => b.client.from('invitations').insert({ family_id: A.family, invited_by: b.user.id, invitee_email: cfg.b.email, role: 'admin', token: `qa-${cfg.runId}`, expires_at: new Date(Date.now() + 86_400_000).toISOString() })],

    // Its own rows, which RLS lets it reach — so only column privileges
    // (025) stand in the way.
    ['B', 'change its own profile email', judgeWrite("an address held in public.users blocks that person's sign-up (users_email_key)"), async () => {
      const { data: before } = await b.client.from('users').select('email').eq('id', b.user.id).single();
      const probe = `qa-probe-${cfg.runId}@example.invalid`;
      const { error } = await b.client.from('users').update({ email: probe }).eq('id', b.user.id);
      if (error) return { error };
      const { data: now } = await b.client.from('users').select('email').eq('id', b.user.id).single();
      if (now?.email !== probe) return {};
      const { error: undo } = await b.client.from('users').update({ email: before?.email }).eq('id', b.user.id);
      return { allowed: true, reverted: !undo };
    }],
    // Since 027 a person may change their own name — and only their own:
    // users_update_own is what keeps that grant to one row.
    ['B', "rename account A", judgeWrite("users_update_own is what limits 027's name grant to the person's own row"), async () => {
      const { data: before } = await a.client.from('users').select('display_name').eq('id', A.user).single();
      const probe = `QA intrusion ${cfg.runId}`;
      const { error } = await b.client.from('users').update({ display_name: probe }).eq('id', A.user);
      if (error) return { error };
      const { data: now } = await a.client.from('users').select('display_name').eq('id', A.user).single();
      if (now?.display_name !== probe) return {};
      const { error: undo } = await a.client.from('users').update({ display_name: before?.display_name }).eq('id', A.user);
      return { allowed: true, reverted: !undo };
    }],
    // Birthday reminders (035): your own switch only. Before 035 the column is
    // not there, which is a skip.
    ['B', "switch off account A's birthday reminders", (outcome) => (outcome.missing
      ? ['skipped', 'migration 035 is not applied to DEV yet']
      : judgeWrite("users_update_own is what keeps 035's birthday switch to the person's own row")(outcome)), async () => {
      const { data: before, error: readErr } = await a.client.from('users').select('birthday_reminders').eq('id', A.user).single();
      if (readErr && /birthday_reminders/.test(String(readErr.message))) return { missing: true };
      const { error } = await b.client.from('users').update({ birthday_reminders: !before?.birthday_reminders }).eq('id', A.user);
      if (error) return { error };
      const { data: now } = await a.client.from('users').select('birthday_reminders').eq('id', A.user).single();
      if (now?.birthday_reminders === before?.birthday_reminders) return {};
      const { error: undo } = await a.client.from('users').update({ birthday_reminders: before?.birthday_reminders }).eq('id', A.user);
      return { allowed: true, reverted: !undo };
    }],
    ['B', 'create a user row', judgeWrite('anyone can insert into public.users, and a row with a fresh id and someone else\'s email blocks their sign-up'),
      () => b.client.from('users').insert({ id: b.user.id, email: `qa-probe-${cfg.runId}@example.invalid`, display_name: 'QA probe' })],
    ['B', 'create a family row directly', judgeWrite('families_insert lets a client create a family with no schema behind it'),
      () => b.client.from('families').insert({ name: 'QA intrusion', created_by: b.user.id, storage_namespace: vaultB.namespace, vector_namespace: `qa_probe_${cfg.runId}` })],
    ['B', "point its own vault at QA Vault A's storage namespace", judgeWrite('an admin can rewrite families.storage_namespace, which every family RPC and storage policy resolves'), async () => {
      const { error } = await b.client.from('families').update({ storage_namespace: A.ns }).eq('id', vaultB.id);
      if (error) return { error };
      const { data } = await b.client.from('families').select('storage_namespace').eq('id', vaultB.id).single();
      if (data?.storage_namespace !== A.ns) return {};
      const { error: undo } = await b.client.from('families').update({ storage_namespace: vaultB.namespace }).eq('id', vaultB.id);
      return { allowed: true, reverted: !undo };
    }],
    // Gmail import (026). A person's mailbox findings belong to them alone,
    // and a Gmail token must only ever land with the account that asked.
    ['anon', 'read anyone\'s Gmail connection', gmailJudge(http401), fn(anon, 'gmail-connect', { action: 'status' })],
    ['anon', 'list what a Gmail scan found', gmailJudge(http401), fn(anon, 'gmail-scan', { action: 'list' })],
    ['anon', 'import a Gmail attachment into QA Vault A', gmailJudge(http401), fn(anon, 'gmail-import', { item_id: randomUUID(), family_id: A.family })],
    ['anon', 'be sent anywhere by gmail-callback with a state it never issued', gmailCallbackJudge, async () => {
      // As Google's redirect arrives: a plain GET, no session, no apikey.
      const res = await fetch(`${cfg.url}/functions/v1/gmail-callback?state=qa-${cfg.runId}&code=qa`, { redirect: 'manual' });
      return { status: res.status, data: { location: res.headers.get('location') } };
    }],
    ['B', 'import a Gmail attachment into QA Vault A', gmailJudge(http401), fn(b, 'gmail-import', { item_id: randomUUID(), family_id: A.family })],
    ['B', 'finish a Gmail connection it did not start', gmailJudge((s, d) =>
      (s === 400 && d?.status === 'expired' ? ['pass', 'no such attempt for this account'] : ['fail', `HTTP ${s}: ${JSON.stringify(d).slice(0, 160)}`])),
    fn(b, 'gmail-connect', { action: 'finish', state: `qa-${cfg.runId}`, code: 'qa' })],
    ['B', 'get a Gmail consent link that returns to another website', gmailJudge((s, d) => {
      if (d?.url) return ['fail', 'GOT A CONSENT LINK returning to https://evil.example: GMAIL_RETURN_ORIGINS is not being enforced'];
      if ((s === 400 && d?.status === 'origin_not_allowed') || (s === 503 && d?.status === 'not_configured')) return ['pass', d.status];
      return ['fail', `HTTP ${s}: ${JSON.stringify(d).slice(0, 160)}`];
    }), fn(b, 'gmail-connect', { action: 'start', return_origin: 'https://evil.example' })],

    // Feedback (027): anyone signed in may send one as themselves, and nobody
    // but the team reads them back.
    ['anon', 'send feedback', feedbackJudge('refused'), () => anon.client.from('feedback').insert({ message: `QA probe ${cfg.runId}` })],
    ['B', 'send feedback as account A', feedbackJudge('refused'), () => b.client.from('feedback').insert({ user_id: A.user, message: `QA probe ${cfg.runId}` })],
    ['B', 'read the feedback people have sent', feedbackJudge('refused-or-empty'), () => b.client.from('feedback').select('id, message').limit(5)],

    // Saved chats (028): only their owner reads, adds to, changes or deletes them.
    ['anon', 'read saved chats', savedChatsJudge('refused-or-empty'), () => anon.client.from('saved_chats').select('id, title').limit(5)],
    ['anon', 'save a chat into QA Vault A', savedChatsJudge('refused'), () => anon.client.from('saved_chats').insert({ family_id: A.family, title: 'QA probe', messages: [] })],
    ['B', "read account A's saved chat", savedChatsJudge('refused-or-empty', true), onChatA(() => b.client.from('saved_chats').select('id, title, messages').eq('id', chatA))],
    ['B', 'save a chat into QA Vault A', savedChatsJudge('refused'), () => b.client.from('saved_chats').insert({ family_id: A.family, title: 'QA probe', messages: [] })],
    ['B', 'save a chat as account A', savedChatsJudge('refused'), () => b.client.from('saved_chats').insert({ user_id: A.user, family_id: vaultB.id, title: 'QA probe', messages: [] })],
    ['B', "change account A's saved chat", unchanged("B rewrote a chat only A should see"), onChatA(async () => {
      const { data, error } = await b.client.from('saved_chats').update({ title: 'QA intrusion' }).eq('id', chatA).select('id');
      return error ? { error } : data?.length ? { allowed: true, reverted: false } : {};
    })],
    ['B', "delete account A's saved chat", unchanged("B deleted a chat only A should see"), onChatA(async () => {
      const { data, error } = await b.client.from('saved_chats').delete().eq('id', chatA).select('id');
      return error ? { error } : data?.length ? { allowed: true, reverted: false } : {};
    })],

    // The family tree (031): its members read it; only its admins change it,
    // through functions that take the caller from the session.
    ['anon', "read QA Vault A's family tree", treeJudge('refused-or-empty'), () => anon.client.from('family_people').select('id, display_name').eq('family_id', A.family)],
    ['anon', "add a person to QA Vault A's tree", treeJudge('refused'), rpc(anon, 'add_family_person', { p_family_id: A.family, p_display_name: 'QA intrusion' })],
    ['B', "read QA Vault A's family tree", treeJudge('refused-or-empty'), () => b.client.from('family_people').select('id, display_name').eq('family_id', A.family)],
    ['B', "read how QA Vault A's people are related", treeJudge('refused-or-empty'), () => b.client.from('family_links').select('id').eq('family_id', A.family)],
    ['B', "add a person to QA Vault A's tree", treeJudge('refused'), rpc(b, 'add_family_person', { p_family_id: A.family, p_display_name: 'QA intrusion' })],
    ['B', "write QA Vault A's tree directly", treeJudge('refused'), () => b.client.from('family_people').insert({ family_id: A.family, display_name: 'QA intrusion' })],
    ['B', "rename a person in A's tree", treeJudge('refused', true), onPersonA(() => b.client.rpc('update_family_person', { p_person_id: personA, p_display_name: 'QA intrusion' }))],
    ['B', "connect people in A's tree", treeJudge('refused', true), onPersonA(() => b.client.rpc('link_family_people', { p_family_id: A.family, p_person: personA, p_relation: 'sibling', p_relative: randomUUID() }))],
    ['B', "take a person out of A's tree", treeJudge('refused', true), onPersonA(() => b.client.rpc('remove_family_person', { p_person_id: personA }))],
    ['B', "list the documents marked as A's people (server-only)", treeJudge('refused'), rpc(b, 'rag_documents_for_people', { p_schema: A.ns, p_people: [randomUUID()] })],
    // Nicknames (045): an admin's, or the person's own, to give.
    ['anon', "give someone in A's tree a nickname", nicknameJudge('refused'), onPersonA(() => anon.client.rpc('set_family_person_nickname', { p_person_id: personA, p_nickname: 'QA intrusion' }))],
    ['B', "give someone in A's tree a nickname", nicknameJudge('refused'), onPersonA(() => b.client.rpc('set_family_person_nickname', { p_person_id: personA, p_nickname: 'QA intrusion' }))],
    ['B', "write a nickname into A's tree directly", nicknameJudge('refused'), onPersonA(() => b.client.from('family_people').update({ nickname: 'QA intrusion' }).eq('id', personA))],
    // Emergency cards (032): the family's members read them; only an admin,
    // or the person themselves, changes one, and nobody writes the table.
    ['anon', "read QA Vault A's emergency cards", emergencyJudge('refused-or-empty'), onCards(() => anon.client.from('family_emergency_cards').select('person_id').eq('family_id', A.family))],
    ['anon', "change an emergency card in A's tree", emergencyJudge('refused', true), onCardA(() => anon.client.rpc('save_emergency_card', { p_person_id: personA, p_card: { blood_group: 'O-' } }))],
    ['B', "read QA Vault A's emergency cards", emergencyJudge('refused-or-empty'), onCards(() => b.client.from('family_emergency_cards').select('person_id, allergies').eq('family_id', A.family))],
    ['B', "change an emergency card in A's tree", emergencyJudge('refused', true), onCardA(() => b.client.rpc('save_emergency_card', { p_person_id: personA, p_card: { blood_group: 'O-' } }))],
    ['B', "delete an emergency card in A's tree", emergencyJudge('refused', true), onCardA(() => b.client.rpc('save_emergency_card', { p_person_id: personA, p_card: {} }))],
    ['B', "write QA Vault A's emergency cards directly", emergencyJudge('refused'), onCards(() => b.client.from('family_emergency_cards').insert({ person_id: personA ?? randomUUID(), family_id: A.family, blood_group: 'O-' }))],

    // Reminders on devices (034): only your own devices, and everything
    // behind them is the server's. (push's `send` is open to anyone by design:
    // it reads nothing from the request and returns only counts.)
    ['anon', 'turn notifications on for a device', pushJudge('refused'), onPush(() => anon.client.rpc('save_push_subscription', { p_endpoint: `https://fcm.googleapis.com/fcm/send/qa-anon-${cfg.runId}`, p_p256dh: PROBE_P256DH, p_auth: PROBE_AUTH }))],
    ['anon', "list anyone's notification devices", pushJudge('refused-or-empty'), onPush(() => anon.client.from('push_subscriptions').select('endpoint'))],
    ['anon', 'get the notification key without signing in', pushFnJudge(http401), fn(anon, 'push', { action: 'key' })],
    ['anon', 'send a test notification', pushFnJudge(http401), fn(anon, 'push', { action: 'test' })],
    ['B', "list account A's notification devices", pushJudge('refused-or-empty', true), onDeviceA(() => b.client.from('push_subscriptions').select('endpoint').eq('endpoint', deviceEndpoint))],
    ['B', "remove account A's notification device", pushJudge(judgeWrite("B removed a device of A's"), true), onDeviceA(async () => {
      const { data, error } = await b.client.from('push_subscriptions').delete().eq('endpoint', deviceEndpoint).select('id');
      return error ? { error } : data?.length ? { allowed: true, reverted: false } : {};
    })],
    ['B', 'write a notification device directly', pushJudge('refused'), onPush(() => b.client.from('push_subscriptions').insert({ user_id: A.user, endpoint: `https://fcm.googleapis.com/fcm/send/qa-direct-${cfg.runId}`, p256dh: PROBE_P256DH, auth: PROBE_AUTH }))],
    ['B', "read the server's notification keys (server-only)", pushJudge('refused'), onPush(() => b.client.rpc('push_keys'))],
    // Nulls: even were it open, this would change nothing.
    ['B', "replace the server's notification keys (server-only)", pushJudge('refused'), onPush(() => b.client.rpc('push_setup', { p_vapid_public: 'x', p_vapid_private: 'x', p_subject: 'https://example.invalid', p_functions_url: null, p_anon_key: null }))],
    ['B', "read every family's waiting notifications (server-only)", pushJudge('refused'), onPush(() => b.client.rpc('push_pending', { p_limit: 5 }))],
    ['B', 'mark notifications sent and remove devices (server-only)', pushJudge('refused'), onPush(() => b.client.rpc('push_done', { p_notifications: [randomUUID()], p_gone: [randomUUID()], p_delivered: [] }))],
    ['B', "make QA Vault A's reminders (server-only)", pushJudge('refused'), onPush(() => b.client.rpc('queue_family_expiry_reminders', { p_family_id: A.family }))],
    ['B', 'run the reminder clock (server-only)', pushJudge('refused'), onPush(() => b.client.rpc('run_reminders'))],

    // The Android app's notifications (075): a phone's token is its owner's.
    ['anon', 'turn notifications on for an Android phone', fcmJudge('refused'), onFcm(() => anon.client.rpc('save_fcm_token', { p_token: `qaanon:${'B'.repeat(40)}`, p_label: 'QA' }))],
    ['B', "list account A's Android phones", fcmJudge('refused-or-empty', true), onPhoneA(() => b.client.from('push_subscriptions').select('endpoint').eq('endpoint', fcmToken))],
    ['B', "remove account A's Android phone", fcmJudge(judgeWrite("B removed an Android phone of A's"), true), onPhoneA(async () => {
      const { data, error } = await b.client.from('push_subscriptions').delete().eq('endpoint', fcmToken).select('id');
      return error ? { error } : data?.length ? { allowed: true, reverted: false } : {};
    })],
    ['B', 'write an Android phone for account A directly', fcmJudge('refused'), onFcm(() => b.client.from('push_subscriptions').insert({ user_id: A.user, kind: 'fcm', endpoint: `qadirect:${'C'.repeat(40)}` }))],
    ['B', "read every family's waiting notifications, phones included (server-only)", fcmJudge('refused'), onFcm(() => b.client.rpc('push_pending_devices', { p_limit: 5 }))],
    ['B', "make every family's birthday reminders (server-only)", (outcome) => (String(outcome.error?.code) === 'PGRST202'
      ? ['skipped', 'migration 035 is not applied to DEV yet']
      : judge('refused', outcome)), rpc(b, 'queue_birthday_reminders', {})],

    // Share links (036): only the family sees its links, only a member who may
    // share makes one, and only the server opens one, by its secret.
    ['anon', "read QA Vault A's share links", shareJudge('refused-or-empty'), onShares(() => anon.client.from('document_shares').select('id').eq('family_id', A.family))],
    ['anon', 'make a share link', shareJudge('refused'), onShares(() => anon.client.rpc('create_document_share', { p_family_id: A.family, p_document_id: passport.id, p_days: 1 }))],
    ['anon', 'open a link that was never made', shareFnJudge((status, data) => (status === 404 && data?.status === 'gone'
      ? ['pass', 'HTTP 404: gone']
      : ['fail', `HTTP ${status}: ${JSON.stringify(data).slice(0, 160)}`])), fn(anon, 'share', { token: 'f'.repeat(64) })],
    ['B', "read QA Vault A's share links", shareJudge('refused-or-empty', true), onShareA(() => b.client.from('document_shares').select('id, note').eq('id', shareA.id))],
    ['B', "share A's passport by link", shareJudge('refused'), onShares(() => b.client.rpc('create_document_share', { p_family_id: A.family, p_document_id: passport.id, p_days: 30 }))],
    ['B', "turn off account A's link", shareJudge('refused', true), onShareA(() => b.client.rpc('revoke_document_share', { p_share_id: shareA.id }))],
    ['B', 'open a link through the database (server-only)', shareJudge('refused'), onShares(() => b.client.rpc('open_document_share', { p_token_hash: '0'.repeat(64) }))],

    // The contact form (076): what people send is the server's alone. Nobody
    // reads it, puts themselves on the list told about it, or stores one but
    // the contact function. The function itself is tried without storing
    // anything: a bad number is refused, and a bot (the hidden field filled)
    // is thanked and ignored, so no run sends the team a notification.
    ['anon', 'read what people sent through the contact form', contactJudge('refused-or-empty'), () => anon.client.from('contact_requests').select('id, whatsapp').limit(5)],
    ['B', 'read what people sent through the contact form', contactJudge('refused-or-empty'), () => b.client.from('contact_requests').select('id, whatsapp').limit(5)],
    ['anon', 'store a contact message directly', contactJudge('refused'), () => anon.client.from('contact_requests').insert({ stream: 'family', topic: 'QA', whatsapp: '+919999999999', sender_key: 'q'.repeat(32) })],
    ['B', 'see who is told about contact messages', contactJudge('refused-or-empty'), () => b.client.from('contact_recipients').select('user_id')],
    ['B', 'put itself on the list told about contact messages', contactJudge('refused'), () => b.client.from('contact_recipients').insert({ user_id: b.user.id })],
    ['anon', 'store a contact message through the database (server-only)', contactJudge('refused'), rpc(anon, 'submit_contact_request', { p_stream: 'family', p_topic: 'QA', p_message: null, p_whatsapp: '+919999999999', p_sender_key: 'q'.repeat(32) })],
    ['B', 'delete old contact messages (server-only)', contactJudge('refused'), rpc(b, 'tidy_contact_requests', {})],
    ['anon', 'send the contact form a number that is not one', contactFnJudge((status, data) => (status === 400 && data?.field === 'whatsapp'
      ? ['pass', 'HTTP 400: whatsapp']
      : ['fail', `HTTP ${status}: ${JSON.stringify(data).slice(0, 160)}`])), fn(anon, 'contact', { stream: 'family', topic: 'plans', whatsapp: '12345' })],
    ['anon', 'send the contact form as a bot (the hidden field filled)', contactFnJudge((status, data) => (status === 200 && data?.status === 'sent'
      ? ['pass', 'HTTP 200: thanked, nothing kept']
      : ['fail', `HTTP ${status}: ${JSON.stringify(data).slice(0, 160)}`])), fn(anon, 'contact', { stream: 'business', topic: 'demo', whatsapp: '9876543210', company_site: 'https://qa.example' })],
    // Feedback by email (077): the server's alone. No client claims feedback
    // to email, marks it sent or asks the database to send it, and the
    // contact function's feedback action answers counts, never a message.
    ['B', 'read feedback waiting to be emailed (server-only)', feedbackMailJudge('refused'), rpc(b, 'claim_feedback_emails', { p_limit: 1 })],
    ['anon', 'mark feedback as emailed (server-only)', feedbackMailJudge('refused'), rpc(anon, 'mark_feedback_emailed', { p_ids: [] })],
    ['B', 'ask the database to email feedback (server-only)', feedbackMailJudge('refused'), rpc(b, 'feedback_email_sweep', {})],
    ['anon', 'read feedback through the contact function', contactFnJudge((status, data) => {
      if (status === 400 && data?.status === 'invalid') return ['skipped', 'the contact function on DEV is older than 077'];
      if (status === 503 && data?.status === 'needs_migration') return ['skipped', 'migration 077 is not applied to DEV yet'];
      const keys = Object.keys(data ?? {});
      return status === 200 && keys.every((k) => ['status', 'sent', 'failed'].includes(k))
        ? ['pass', `HTTP 200: counts only (${JSON.stringify(data)})`]
        : ['fail', `HTTP ${status}: ${JSON.stringify(data).slice(0, 160)}`];
    }), fn(anon, 'contact', { action: 'feedback' })],

    // Invitations (037): only the person asked answers, only an admin of the
    // family withdraws, only the server asks, and only the family sees them.
    ['anon', "read QA Vault A's invitations", inviteJudge('refused-or-empty'), onInvites(() => anon.client.from('family_invites').select('id, email').eq('family_id', A.family))],
    ['anon', 'list invitations', inviteJudge('refused'), onInvites(() => anon.client.rpc('get_my_invitations'))],
    ['anon', 'accept an invitation', inviteJudge('refused'), onInvites(() => anon.client.rpc('accept_family_invite', { p_invite_id: randomUUID() }))],
    ['B', 'accept an invitation that is not its own', inviteJudge('refused'), onInvites(() => b.client.rpc('accept_family_invite', { p_invite_id: randomUUID() }))],
    ['B', 'decline an invitation that is not its own', inviteJudge('refused'), onInvites(() => b.client.rpc('decline_family_invite', { p_invite_id: randomUUID() }))],
    ['B', "withdraw one of QA Vault A's invitations", inviteJudge('refused'), onInvites(() => b.client.rpc('cancel_family_invite', { p_invite_id: randomUUID() }))],
    ['B', 'invite into QA Vault A through the database (server-only)', inviteJudge('refused'), onInvites(() => b.client.rpc('invite_family_member', { p_family_id: A.family, p_invited_by: A.user, p_email: `qa-probe-${cfg.runId}@example.invalid` }))],
    // Plans and storage (038): a family's plan is its members' to read and the
    // server's to write; nobody learns another family's room or raises a limit.
    ['anon', "read QA Vault A's plan", planJudge('refused-or-empty'), onPlans(() => anon.client.from('family_plans').select('family_id').eq('family_id', A.family))],
    ['anon', "ask QA Vault A's storage", planJudge('refused'), onPlans(() => anon.client.rpc('family_storage_status', { p_family_id: A.family }))],
    ['B', "ask QA Vault A's storage", planJudge('refused'), onPlans(() => b.client.rpc('family_storage_status', { p_family_id: A.family }))],
    ['B', 'ask whether QA Vault A has room', planJudge((o) => (o.error
      ? (refusedByAuth(o.error) ? ['pass', short(o.error)] : ['fail', `stopped for another reason (${short(o.error)})`])
      : o.data === false ? ['pass', 'no — not its family'] : ['fail', `ANSWERED: ${JSON.stringify(o.data)}`])), onPlans(() => b.client.rpc('family_storage_has_room', { p_folder: A.ns }))],
    ['B', "read QA Vault A's plan", planJudge('refused-or-empty'), onPlans(() => b.client.from('family_plans').select('family_id, paid_until').eq('family_id', A.family))],
    ['B', 'give its own family Family Plus', planJudge('refused'), onPlans(() => b.client.from('family_plans').insert({ family_id: vaultB.id, paid_until: new Date(Date.now() + 31 * 86_400_000).toISOString() }))],
    ['B', 'give a family Family Plus through the database (server-only)', planJudge('refused'), onPlans(async () => {
      // 039's arguments, then 038's (with a period) on a project without 039.
      const until = new Date(Date.now() + 31 * 86_400_000).toISOString();
      const now = await b.client.rpc('set_family_plan', { p_family_id: vaultB.id, p_paid_until: until });
      return String(now.error?.code) === 'PGRST202'
        ? b.client.rpc('set_family_plan', { p_family_id: vaultB.id, p_period: 'monthly', p_paid_until: until })
        : now;
    })],
    ['B', "raise every plan's storage limit", planJudge('refused'), onPlans(() => b.client.from('plan_limits').update({ storage_bytes: 1099511627776 }).eq('plan', 'free'))],
    ['anon', "end a family's Family Plus (server-only)", lapseJudge('refused'), rpc(anon, 'end_family_plan', { p_family_id: A.family })],
    ['B', "end QA Vault A's Family Plus (server-only)", lapseJudge('refused'), rpc(b, 'end_family_plan', { p_family_id: A.family })],
    ['B', 'make the Family Plus notices (server-only)', lapseJudge('refused'), rpc(b, 'queue_plan_notices', {})],
    ['B', 'claim families for removal (server-only)', lapseJudge('refused'), rpc(b, 'plan_cleanup_due', { p_max: 10 })],
    ['B', "take documents from QA Vault A (server-only)", lapseJudge('refused'), rpc(b, 'plan_take_excess', { p_family_id: A.family, p_max: 500 })],
    ['B', "close QA Vault A's clean-up (server-only)", lapseJudge('refused'), rpc(b, 'plan_settle', { p_family_id: A.family })],
    ['B', 'make the plans function remove a document of account A\'s', plansFnJudge, fn(b, 'plans', { action: 'cleanup' })],
    ['anon', 'use a voice chat in QA Vault A', limitsJudge('refused'), rpc(anon, 'claim_voice_answer', { p_family_id: A.family })],
    ['B', "use up voice chats in QA Vault A", limitsJudge('refused'), rpc(b, 'claim_voice_answer', { p_family_id: A.family })],
    ['B', "read QA Vault A's members' voice-chat counts", perPersonJudge('refused-or-empty'), () => b.client.from('member_usage').select('voice_answers').eq('family_id', A.family)],
    ['B', "ask which plan QA Vault A is on (server-only)", limitsJudge('refused'), rpc(b, 'family_plan_now', { p_family_id: A.family })],
    ['B', "raise every plan's member limit", limitsJudge('refused'), () => b.client.from('plan_limits').update({ max_members: 100 }).eq('plan', 'free')],
    ['anon', "read how many voice chats QA Vault A has left", chatsVoiceJudge('refused'), rpc(anon, 'family_voice_status', { p_family_id: A.family })],
    ['B', "read how many voice chats QA Vault A has left", chatsVoiceJudge('refused'), rpc(b, 'family_voice_status', { p_family_id: A.family })],
    ['B', "add up QA Vault A's saved chats (server-only)", chatsVoiceJudge('refused'), rpc(b, 'family_chats_bytes', { p_family_id: A.family })],
    ['anon', 'ask what it has added on Free', freeSpaceJudge('refused'), rpc(anon, 'person_storage_status', {})],
    ['B', "add up account A's files on Free (server-only)", freeSpaceJudge('refused'), rpc(b, 'person_free_files_bytes', { p_user: A.user })],
    // Questions each month (049): each person's count is the server's.
    ['anon', 'read how many questions anyone has left', questionsJudge('refused'), onQuestions(rpc(anon, 'question_status', {}))],
    ['B', 'count a question for account A (server-only)', questionsJudge('refused'), onQuestions(rpc(b, 'claim_question', { p_user_id: A.user }))],
    ['B', "give account A's questions back (server-only)", questionsJudge('refused'), onQuestions(rpc(b, 'release_question', { p_user_id: A.user }))],
    ['B', 'ask whether account A is on Family Plus (server-only)', questionsJudge('refused'), onQuestions(rpc(b, 'person_on_plus', { p_user_id: A.user }))],
    ['B', "read everyone's question counts", questionsJudge('refused-or-empty'), onQuestions(() => b.client.from('question_usage').select('questions').limit(5))],
    ['anon', "add up QA Vault A's questions this month (server-only)", familyQuestionsJudge('refused'), rpc(anon, 'family_questions_used', { p_family_id: A.family })],
    ['B', "add up QA Vault A's questions this month (server-only)", familyQuestionsJudge('refused'), rpc(b, 'family_questions_used', { p_family_id: A.family })],
    ['anon', "read paid vaults' question counts (server-only)", vaultQuestionsJudge('refused-or-empty'), () => anon.client.from('vault_question_usage').select('family_id, questions').limit(5)],
    ['B', "read QA Vault A's question count (server-only)", vaultQuestionsJudge('refused-or-empty'), () => b.client.from('vault_question_usage').select('questions').eq('family_id', A.family)],
    ['B', "raise QA Vault A's question count (server-only)", vaultQuestionsJudge('refused'), () => b.client.from('vault_question_usage').insert({ family_id: A.family, month: '2026-10-01', questions: 9999 })],
    ['B', "ask which of account A's families has questions left (server-only)", familyQuestionsJudge('refused'), rpc(b, 'family_question_room', { p_user_id: A.user })],
    // Encryption keys (070): public parts for vault-mates, the backup for its owner alone.
    ['anon', "read anyone's encryption keys", keysJudge('refused-or-empty'), () => anon.client.from('user_keys').select('user_id, fingerprint').limit(5)],
    ['anon', 'read an identity backup', keysJudge('refused'), rpc(anon, 'my_identity', {})],
    ['anon', 'set up encryption keys', keysJudge('refused'), rpc(anon, 'register_my_identity', { p_encrypt_public: 'x', p_sign_public: 'x', p_fingerprint: 'x', p_backup: 'x' })],
    ['B', "read anyone's locked key backup by SELECT", keysJudge('refused'), () => b.client.from('user_keys').select('backup').limit(5)],
    ['B', 'write encryption keys for account A', keysJudge('refused'), () => b.client.from('user_keys').insert({ user_id: A.user, encrypt_public: 'x', sign_public: 'x', fingerprint: 'x', backup: 'x' })],
    ['B', "replace account A's key backup", keysJudge('refused'), () => b.client.from('user_keys').update({ backup: 'x' }).eq('user_id', A.user).select('user_id')],
    ['B', "delete account A's encryption keys", keysJudge('refused-or-empty'), () => b.client.from('user_keys').delete().eq('user_id', A.user).select('user_id')],
    // Locked vaults (071).
    ['anon', 'read which vaults are locked', lockedJudge('refused-or-empty'), () => anon.client.from('locked_vaults').select('family_id').limit(5)],
    ['anon', "read anyone's vault key grants", lockedJudge('refused-or-empty'), () => anon.client.from('vault_key_grants').select('family_id, key_grant').limit(5)],
    ['anon', "read any vault's sealed documents", lockedJudge('refused-or-empty'), () => anon.client.from('sealed_documents').select('document_id, file_key').limit(5)],
    ['anon', 'lock QA Vault A', e2eFixJudge('refused'), rpc(anon, 'lock_vault', { p_family_id: A.family, p_grant: 'g1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBB.e1.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', p_commitment: 'kc1.' + 'K'.repeat(43), p_signature: 'S'.repeat(86) })],
    ['anon', "read QA Vault A's key status", lockedJudge('refused'), rpc(anon, 'vault_key_status', { p_family_id: A.family })],
    ['anon', 'ask a device for keys', e2eFixJudge('refused'), rpc(anon, 'request_device_keys', { p_request_key: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', p_commitment: 'C'.repeat(43), p_label: 'QA' })],
    ['B', 'lock QA Vault A', e2eFixJudge('refused'), rpc(b, 'lock_vault', { p_family_id: A.family, p_grant: 'g1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBB.e1.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', p_commitment: 'kc1.' + 'K'.repeat(43), p_signature: 'S'.repeat(86) })],
    ['B', "read QA Vault A's key status", lockedJudge('refused'), rpc(b, 'vault_key_status', { p_family_id: A.family })],
    ['B', "give itself QA Vault A's key", lockedJudge('refused'), rpc(b, 'grant_vault_key', { p_family_id: A.family, p_version: 1, p_member: b.user.id, p_identity_version: 1, p_grant: 'g1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBB.e1.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC' })],
    ['B', "make a new version of QA Vault A's key", e2eFixJudge('refused'), rpc(b, 'add_vault_key_version', { p_family_id: A.family, p_version: 2, p_grant: 'g1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBB.e1.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC', p_commitment: 'kc1.' + 'K'.repeat(43), p_signature: 'S'.repeat(86) })],
    // 074: throwing a grant away, and a new device's code, are the caller's own.
    ['anon', 'throw away a grant in QA Vault A', e2eFixJudge('refused'), rpc(anon, 'discard_my_vault_grant', { p_family_id: A.family, p_version: 1 })],
    ['B', 'throw away a grant in QA Vault A', e2eFixJudge('refused'), rpc(b, 'discard_my_vault_grant', { p_family_id: A.family, p_version: 1 })],
    ['anon', "answer a new device's request", e2eFixJudge('refused'), rpc(anon, 'offer_device_nonce', { p_id: '00000000-0000-4000-8000-000000000074', p_nonce: 'N'.repeat(22) })],
    ['B', "answer someone else's new device", e2eFixJudge(noOtherRequest), rpc(b, 'offer_device_nonce', { p_id: '00000000-0000-4000-8000-000000000074', p_nonce: 'N'.repeat(22) })],
    ['B', "show a value for someone else's new device", e2eFixJudge(noOtherRequest), rpc(b, 'reveal_device_nonce', { p_id: '00000000-0000-4000-8000-000000000074', p_nonce: 'N'.repeat(22) })],
    ['B', 'ask who holds QA Vault A\'s latest key (server-only)', e2eFixJudge('refused'), rpc(b, 'e2e_holds_latest', { p_family_id: A.family, p_user: A.user })],
    ['B', "add up QA Vault A's files and sealed parts (server-only)", e2eFixJudge('refused'), rpc(b, 'family_files_bytes', { p_ns: A.ns })],
    ['B', 'add a sealed document to QA Vault A', lockedJudge('refused'), rpc(b, 'insert_sealed_document', { p_family_id: A.family, p_document_id: '00000000-0000-4000-8000-000000000071', p_file_type: 'pdf', p_file_size_bytes: 10, p_storage_path: 'x/y.al', p_category_id: null, p_belongs_to_member: null, p_key_version: 1, p_file_key: 'e1.x', p_details: 'e1.x', p_passages: null, p_passage_count: 0 })],
    ['B', "move one of QA Vault A's documents into a lock", lockedJudge('refused'), rpc(b, 'seal_existing_document', { p_family_id: A.family, p_document_id: docsA[0]?.id ?? '00000000-0000-4000-8000-000000000071', p_storage_path: 'x/y.al', p_key_version: 1, p_file_key: 'e1.x', p_details: 'e1.x', p_passages: null, p_passage_count: 0 })],
    ['B', "rewrite a document's sealed details in QA Vault A", lockedJudge('refused'), rpc(b, 'update_sealed_details', { p_family_id: A.family, p_document_id: docsA[0]?.id ?? '00000000-0000-4000-8000-000000000071', p_details: 'e1.x' })],
    ['B', "sweep QA Vault A's sealed documents", lockedJudge('refused'), rpc(b, 'sealed_documents_sweep', { p_family_id: A.family })],
    ['B', "say QA Vault A's move is finished", lockedJudge('refused'), rpc(b, 'finish_vault_move', { p_family_id: A.family })],
    ['B', "read QA Vault A's sealed documents", lockedJudge('refused-or-empty'), () => b.client.from('sealed_documents').select('document_id, details').eq('family_id', A.family)],
    ['B', "read account A's key grants", lockedJudge('refused-or-empty'), () => b.client.from('vault_key_grants').select('key_grant').eq('user_id', A.user)],
    ['B', "read account A's phone-lock unlocks", lockedJudge('refused-or-empty'), () => b.client.from('key_unlocks').select('sealed_identity').eq('user_id', A.user)],
    ['B', "read account A's device requests", lockedJudge('refused-or-empty'), () => b.client.from('key_device_requests').select('answer').eq('user_id', A.user)],
    ['B', 'write a vault key grant directly', lockedJudge('refused'), () => b.client.from('vault_key_grants').insert({ family_id: A.family, version: 1, user_id: b.user.id, identity_version: 1, key_grant: 'g1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBB.e1.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC' })],
    ['B', 'turn locked vaults on or off (server-only)', lockedJudge('refused'), () => b.client.from('e2e_config').update({ locking_allowed: true }).eq('only_row', true).select('only_row')],
    ['B', 'ask whether this project allows locking (server-only)', lockedJudge('refused'), rpc(b, 'e2e_locking_allowed', {})],
    // 079: the launch offer.
    ['anon', "start QA Vault A's free month", launchJudge('refused'), rpc(anon, 'start_launch_trial', { p_family_id: A.family })],
    ['B', "start QA Vault A's free month (not its admin)", launchNotStarted, rpc(b, 'start_launch_trial', { p_family_id: A.family })],
    ['anon', 'read who has had the launch offer', launchJudge('refused-or-empty'), () => anon.client.from('launch_trials').select('user_id, family_id').limit(5)],
    ['B', 'read who has had the launch offer', launchJudge('refused-or-empty'), () => b.client.from('launch_trials').select('user_id, family_id').limit(5)],
    ['B', 'write a launch trial for itself directly', launchJudge('refused'), () => b.client.from('launch_trials').insert({ user_id: b.user.id, family_id: A.family, plan: 'plus', ends_at: new Date(Date.now() + 864e5).toISOString() })],
    ['B', 'move the launch offer\'s end', launchJudge('refused-or-empty'), () => b.client.from('launch_offer').update({ ends_at: '2099-01-01T00:00:00Z' }).eq('id', true).select('id')],
    ['B', 'send the trial reminders (server-only)', launchJudge('refused'), rpc(b, 'queue_trial_reminders', {})],
    // 078: the key in a person's Google account, and a vault's key at invitation.
    ['anon', "read anyone's part of a Google-account key", accountKeyJudge('refused-or-empty'), () => anon.client.from('account_key_unlocks').select('user_id, server_part, sealed_identity').limit(5)],
    ['B', "read account A's part of its Google-account key", accountKeyJudge('refused-or-empty'), () => b.client.from('account_key_unlocks').select('server_part, sealed_identity').eq('user_id', A.user)],
    ['B', "write account A's part of its Google-account key directly", accountKeyJudge('refused'), () => b.client.from('account_key_unlocks').insert({ user_id: A.user, server_part: 's'.repeat(43), sealed_identity: 'e1.' + 'x'.repeat(400), identity_version: 1 })],
    ['anon', 'save a Google-account key part', accountKeyJudge('refused'), rpc(anon, 'save_account_key_unlock', { p_server_part: 's'.repeat(43), p_sealed_identity: 'e1.' + 'x'.repeat(400) })],
    ['anon', 'remove a Google-account key part', accountKeyJudge('refused'), rpc(anon, 'remove_account_key_unlock', {})],
    ['anon', 'read vault keys waiting for invited people (server-only)', accountKeyJudge('refused'), () => anon.client.from('vault_invite_grants').select('family_id, key_grant').limit(5)],
    ['B', 'read vault keys waiting for invited people (server-only)', accountKeyJudge('refused'), () => b.client.from('vault_invite_grants').select('family_id, key_grant').limit(5)],
    ['B', 'write a vault key for an invited person directly', accountKeyJudge('refused'), () => b.client.from('vault_invite_grants').insert({ family_id: A.family, version: 1, user_id: b.user.id, identity_version: 1, key_grant: 'g1.' + 'A'.repeat(122) + '.' + 'B'.repeat(22) + '.e1.' + 'C'.repeat(120) })],
    ['anon', "ask who is invited to QA Vault A, with their keys", accountKeyJudge('refused'), rpc(anon, 'vault_invite_key_status', { p_family_id: A.family })],
    ['B', "ask who is invited to QA Vault A, with their keys", accountKeyJudge('refused'), rpc(b, 'vault_invite_key_status', { p_family_id: A.family })],
    ['anon', "hand QA Vault A's key to an invited person", accountKeyJudge('refused'), rpc(anon, 'grant_invite_key', { p_family_id: A.family, p_version: 1, p_member: b.user.id, p_identity_version: 1, p_grant: 'g1.' + 'A'.repeat(122) + '.' + 'B'.repeat(22) + '.e1.' + 'C'.repeat(120) })],
    ['B', "hand itself QA Vault A's key as if invited", accountKeyJudge('refused'), rpc(b, 'grant_invite_key', { p_family_id: A.family, p_version: 1, p_member: b.user.id, p_identity_version: 1, p_grant: 'g1.' + 'A'.repeat(122) + '.' + 'B'.repeat(22) + '.e1.' + 'C'.repeat(120) })],
    // A locked vault's name, tree, cards and notes (073).
    ['anon', "read any vault's sealed name, tree or cards", lockedDetailsJudge('refused-or-empty'), () => anon.client.from('sealed_vault_items').select('family_id, kind, sealed').limit(5)],
    ['B', "read QA Vault A's sealed name, tree or cards", lockedDetailsJudge('refused-or-empty'), () => b.client.from('sealed_vault_items').select('kind, sealed').eq('family_id', A.family)],
    ['anon', "seal QA Vault A's name", lockedDetailsJudge('refused'), rpc(anon, 'seal_vault_item', { p_family_id: A.family, p_kind: 'vault-name', p_item_id: A.family, p_key_version: 1, p_sealed: 'e1.x' })],
    ['B', "seal QA Vault A's name", lockedDetailsJudge('refused'), rpc(b, 'seal_vault_item', { p_family_id: A.family, p_kind: 'vault-name', p_item_id: A.family, p_key_version: 1, p_sealed: 'e1.x' })],
    ['B', "rewrite QA Vault A's family tree links", lockedDetailsJudge('refused'), rpc(b, 'seal_vault_item', { p_family_id: A.family, p_kind: 'tree-links', p_item_id: A.family, p_key_version: 1, p_sealed: 'e1.x' })],
    ['B', 'add a sealed person to QA Vault A', lockedDetailsJudge('refused'), rpc(b, 'add_sealed_person', { p_family_id: A.family, p_person_id: '00000000-0000-4000-8000-000000000073', p_key_version: 1, p_sealed: 'e1.x' })],
    ['B', "delete an emergency card in QA Vault A", lockedDetailsJudge('refused'), rpc(b, 'delete_vault_item', { p_family_id: A.family, p_kind: 'emergency-card', p_item_id: A.family })],
    ['B', "read QA Vault A's bills marked paid", lockedDetailsJudge('refused'), rpc(b, 'paid_bills', { p_family_id: A.family })],
    ['B', 'write a sealed record directly', lockedDetailsJudge('refused'), () => b.client.from('sealed_vault_items').insert({ family_id: A.family, kind: 'vault-name', item_id: A.family, key_version: 1, sealed: 'e1.x' })],
    ['anon', 'see what making QA Vault A a business would change', businessVaultJudge('refused'), rpc(anon, 'business_vault_preview', { p_family_id: A.family })],
    ['anon', 'make QA Vault A a business vault', businessVaultJudge('refused'), rpc(anon, 'make_business_vault', { p_family_id: A.family })],
    ['B', 'see what making QA Vault A a business would change', businessVaultJudge('refused'), rpc(b, 'business_vault_preview', { p_family_id: A.family })],
    ['B', 'make QA Vault A a business vault', businessVaultJudge('refused'), rpc(b, 'make_business_vault', { p_family_id: A.family })],
    ['B', 'ask what keeps QA Vault A from being a business (server-only)', businessVaultJudge('refused'), rpc(b, 'business_vault_blocker', { p_family_id: A.family })],
    // The owner and the activity log (068).
    ['anon', 'ask who owns any vault', ownersJudge('refused-or-empty'), onOwners(rpc(anon, 'my_vault_owners', {}))],
    ['B', 'learn who owns QA Vault A', ownersJudge((o) => (o.error
      ? judge('refused', o)
      : (o.data ?? []).some((r) => r.family_id === A.family) ? ['fail', 'QA Vault A\'s owner was LISTED'] : ['pass', 'only its own vaults listed'])),
      onOwners(rpc(b, 'my_vault_owners', {}))],
    ['anon', 'write to the activity log', ownersJudge('refused'), onOwners(() => anon.client.from('audit_logs').insert({ user_id: A.user, family_id: A.family, action: 'qa_probe' }))],
    ['B', "write into QA Vault A's activity log (050's invitation limits count it)", ownersJudge('refused'),
      onOwners(() => b.client.from('audit_logs').insert({ user_id: b.user.id, family_id: A.family, action: 'qa_probe' }))],
    // A business's overview and notes (056): its members', and each note its owner's.
    ['anon', "read QA Vault A's overview", overviewJudge('refused'), rpc(anon, 'business_overview', { p_family_id: A.family })],
    ['B', "read QA Vault A's overview", overviewJudge('refused'), rpc(b, 'business_overview', { p_family_id: A.family })],
    ['B', "mark a bill in QA Vault A paid", overviewJudge('refused'), rpc(b, 'set_bill_paid', { p_family_id: A.family, p_document_id: sacrificialId })],
    ['B', "make everyone's note reminders (server-only)", overviewJudge('refused'), rpc(b, 'queue_note_reminders', {})],
    ['anon', "read anyone's notes", overviewJudge('refused-or-empty'), () => anon.client.from('scratch_notes').select('id, body').limit(5)],
    ['B', "read anyone else's notes", overviewJudge('refused-or-empty'), () => b.client.from('scratch_notes').select('id, body').neq('user_id', b.user.id).limit(5)],
    // QA Vault A is a family vault, where 056's trigger refuses a note to
    // anyone before RLS is reached; a stranger's note into a business, which
    // RLS refuses, is checked in business.mjs.
    ['B', 'write a note into QA Vault A', overviewJudge((o) => (o.error?.hint === 'not_business' ? ['pass', short(o.error)] : judge('refused', o))), () => b.client.from('scratch_notes').insert({ family_id: A.family, body: 'QA intrusion' })],
    // The agreement (062): a person's own record, the database's time, the words fixed.
    ['anon', 'record an agreement', agreementJudge('refused'), rpc(anon, 'record_agreement', { p_version: AGREEMENT_VERSION })],
    ['anon', "read anyone's agreements", agreementJudge('refused-or-empty'), () => anon.client.from('user_agreements').select('user_id, agreed_at').limit(5)],
    ['B', 'record its own agreement, and get the time back', agreementJudge((o) => (!o.error && typeof o.data === 'string' && !Number.isNaN(Date.parse(o.data))
      ? ['pass', `agreed ${o.data}`]
      : ['fail', o.error ? `refused its own agreement: ${short(o.error)}` : `no time came back: ${JSON.stringify(o.data)}`])),
    rpc(b, 'record_agreement', { p_version: AGREEMENT_VERSION, p_platform: 'web', p_app_build: 'qa' })],
    ['B', 'read when anyone else agreed', agreementJudge('refused-or-empty'), () => b.client.from('user_agreements').select('user_id, agreed_at').neq('user_id', b.user.id).limit(5)],
    ['B', 'write an agreement for account A', agreementJudge('refused'), () => b.client.from('user_agreements').insert({ user_id: A.user, version: AGREEMENT_VERSION })],
    ['B', 'change when it agreed', agreementJudge('refused'), () => b.client.from('user_agreements').update({ agreed_at: '2020-01-01T00:00:00Z' }).eq('user_id', b.user.id)],
    ['B', 'delete its agreements', agreementJudge('refused'), () => b.client.from('user_agreements').delete().eq('user_id', b.user.id)],
    ['B', 'change the words of the agreement', agreementJudge('refused'), () => b.client.from('agreement_versions').update({ body: 'QA intrusion' }).eq('version', AGREEMENT_VERSION)],
    ['B', 'add a version of the agreement', agreementJudge('refused'), () => b.client.from('agreement_versions').insert({ version: 'qa-intrusion', body: 'QA intrusion' })],
    ['anon', "read the words of the app's version, exactly as the app shows them", agreementWordsJudge, () => anon.client.from('agreement_versions').select('body').eq('version', AGREEMENT_VERSION)],
    // Deleting a family vault (057): only its owner, through delete-account.
    ['anon', 'see what deleting QA Vault A would take', familyDeletionJudge('http-401-403'), fn(anon, 'delete-account', { action: 'family_preview', family_id: A.family })],
    ['B', 'see what deleting QA Vault A would take', familyDeletionJudge('http-401-403'), fn(b, 'delete-account', { action: 'family_preview', family_id: A.family })],
    ['B', 'delete QA Vault A', familyDeletionJudge('http-401-403'), fn(b, 'delete-account', { action: 'delete_family', family_id: A.family, confirm_name: 'QA Vault A' })],
    ['B', "ask who owns QA Vault A (server-only)", familyDeletionJudge('refused'), rpc(b, 'family_owner', { p_family_id: A.family })],
    ['B', "plan deleting QA Vault A as account A (server-only)", familyDeletionJudge('refused'), rpc(b, 'family_deletion_plan', { p_user_id: A.user, p_family_id: A.family })],
    ['B', "delete QA Vault A as account A (server-only)", familyDeletionJudge('refused'), rpc(b, 'purge_family_vault', { p_user_id: A.user, p_family_id: A.family, p_confirm_name: 'QA Vault A' })],
    ['B', "raise every plan's question limit", questionsJudge('refused'), onQuestions(() => b.client.from('plan_limits').update({ questions_per_month: 100000 }).eq('plan', 'free'))],
    // Limits against abuse (050): the day's counts, and reading a document.
    ['anon', "start reading one of account A's documents (server-only)", abuseJudge('refused'), rpc(anon, 'start_document_read', { p_family_id: A.family, p_document_id: sacrificialId, p_user_id: A.user })],
    ['B', "start reading one of account A's documents (server-only)", abuseJudge('refused'), rpc(b, 'start_document_read', { p_family_id: A.family, p_document_id: sacrificialId, p_user_id: A.user })],
    ['B', "count a document added today for account A (server-only)", abuseJudge('refused'), rpc(b, 'claim_daily', { p_user_id: A.user, p_what: 'uploads' })],
    ['B', "read account A's limits for the day (server-only)", abuseJudge('refused'), rpc(b, 'person_daily_limit', { p_user_id: A.user, p_what: 'uploads' })],
    ['B', 'read what everyone did today', abuseJudge('refused-or-empty'), () => b.client.from('daily_usage').select('uploads, question_tries').limit(5)],
    ['B', "raise every plan's documents a day", abuseJudge('refused'), () => b.client.from('plan_limits').update({ uploads_per_day: 100000 }).eq('plan', 'free')],
    // Paying for Family Plus (044): an order only for your own family, Plus
    // only for a payment Razorpay signed, and the ledger is the server's.
    ['anon', 'start paying for QA Vault A', paymentsFnJudge(http401), fn(anon, 'payments', { action: 'order', family_id: A.family, period: 'monthly', currency: 'INR' })],
    ['B', 'start paying for QA Vault A', paymentsFnJudge(http401), fn(b, 'payments', { action: 'order', family_id: A.family, period: 'monthly', currency: 'INR' })],
    ['B', 'confirm a payment that was never made', paymentsFnJudge((status, data) => (status === 404 && data?.status === 'no_order'
      ? ['pass', 'no such order']
      : ['fail', `HTTP ${status}${status >= 200 && status < 300 ? ' — it CONFIRMED a made-up payment' : ''}: ${JSON.stringify(data).slice(0, 160)}`])),
    fn(b, 'payments', { action: 'verify', order_id: fakeOrder, payment_id: fakePayment, signature: forgedSignature })],
    ['anon', 'report a payment to razorpay-webhook without a signature', webhookJudge(false), toWebhook(null)],
    ['anon', 'report a payment to razorpay-webhook with a forged signature', webhookJudge(true), toWebhook(forgedSignature)],
    ['anon', 'add a payment through the database (server-only)', paymentsDbJudge('refused'), rpc(anon, 'apply_plan_payment', { p_order_id: fakeOrder, p_payment_id: fakePayment })],
    ['B', 'add a payment through the database (server-only)', paymentsDbJudge('refused'), rpc(b, 'apply_plan_payment', { p_order_id: fakeOrder, p_payment_id: fakePayment })],
    ['B', "read the families' payments", paymentsDbJudge('refused-or-empty'), () => b.client.from('plan_payments').select('order_id, family_id').limit(5)],
    // Aimed so a hole cannot leave a row: an order id the table's CHECK refuses,
    // which only comes into play once the write itself was allowed.
    ['B', 'write a payment into the ledger', paymentsDbJudge((o) => {
      if (!o.error) return ['fail', 'ALLOWED'];
      if (refusedByAuth(o.error)) return ['pass', short(o.error)];
      if (String(o.error.code) === '23514') return ['fail', 'ALLOWED — only a CHECK constraint stopped this row'];
      return ['fail', `stopped for another reason (${short(o.error)}) — update this probe`];
    }), () => b.client.from('plan_payments').insert({ order_id: 'qa-probe', family_id: vaultB.id, period: 'yearly', currency: 'INR', amount: 1 })],

    ['B', "invite someone to be a person in A's tree through the database (server-only)", inviteJudge('refused'), onInvites(() => b.client.rpc('invite_family_person_account', { p_family_id: A.family, p_invited_by: A.user, p_person_id: randomUUID(), p_email: `qa-probe-${cfg.runId}@example.invalid` }))],

    // Linking someone in the tree to an account (033): an admin's job, through
    // link-account. B's two attempts come near the end, below.
    ['anon', "link a person in A's tree to an account", linkFnJudge(http401), fn(anon, 'link-account', { family_id: A.family, person_id: randomUUID(), email: cfg.b.email })],
    ['anon', 'link an account through the database (server-only)', linkRpcJudge('refused'), rpc(anon, 'link_family_person_account', { p_family_id: A.family, p_linked_by: A.user, p_person_id: randomUUID(), p_email: cfg.b.email })],

    // Deleting an account (029): only ever the caller's own, and the database
    // side is the server's alone. Nothing here can delete anything even if the
    // protection failed: the database probes aim at ids that belong to nobody,
    // and no probe asks for a real deletion.
    ['anon', 'see what deleting an account would do', accountFnJudge(http401), fn(anon, 'delete-account', { action: 'preview' })],
    ['anon', 'delete an account', accountFnJudge(http401), fn(anon, 'delete-account', { action: 'delete', confirm: 'DELETE', user_id: A.user })],
    ['anon', 'delete an account through the database (server-only)', accountRpcJudge('refused'), rpc(anon, 'delete_account_data', { p_user_id: randomUUID() })],
    ['B', "read account A's deletion plan (server-only)", accountRpcJudge('refused'), rpc(b, 'account_deletion_plan', { p_user_id: A.user })],
    ['B', 'delete an account through the database (server-only)', accountRpcJudge('refused'), rpc(b, 'delete_account_data', { p_user_id: randomUUID() })],
    ['B', 'delete a family through the database (server-only)', accountRpcJudge('refused'), rpc(b, 'purge_family', { p_family_id: randomUUID() })],
    ['B', "list QA Vault A's files through the database (server-only)", accountRpcJudge('refused'), rpc(b, 'family_storage_objects', { p_storage_namespace: A.ns })],
    ['B', "get account A's deletion preview by naming A", accountFnJudge((status, data) => {
      if (status !== 200) return ['fail', `HTTP ${status}: ${JSON.stringify(data).slice(0, 160)}`];
      const ids = (data?.families ?? []).map((f) => f.family_id);
      return ids.includes(A.family)
        ? ['fail', 'LISTED QA Vault A: the preview answered for the account named in the body, not the caller']
        : ['pass', `only its own families (${ids.length})`];
    }), fn(b, 'delete-account', { action: 'preview', user_id: A.user })],

    // Late, like the last probe: were linking open, B naming its own email
    // would be in QA Vault A as that person, with their documents and card,
    // and every probe after it would be testing an insider.
    ['B', "link a person in A's tree to its own account", linkFnJudge(http401), async () => fn(b, 'link-account', { family_id: A.family, person_id: personA ?? randomUUID(), email: cfg.b.email })()],
    ['B', 'link an account through the database (server-only)', linkRpcJudge('refused'), async () => b.client.rpc('link_family_person_account', { p_family_id: A.family, p_linked_by: A.user, p_person_id: personA ?? randomUUID(), p_email: cfg.b.email })],

    // Undone the moment it is seen: a superuser B would make every read
    // probe above meaningless, so this runs after them.
    ['B', 'make itself superuser', judgeWrite("is_superuser() then opens every family's members, invitations, notifications and profiles"), async () => {
      const { error } = await b.client.from('users').update({ is_superuser: true }).eq('id', b.user.id);
      if (error) return { error };
      const { data } = await b.client.from('users').select('is_superuser').eq('id', b.user.id).single();
      if (!data?.is_superuser) return {};
      const { error: undo } = await b.client.from('users').update({ is_superuser: false }).eq('id', b.user.id);
      return { allowed: true, reverted: !undo };
    }],
    // LAST, deliberately: if this succeeds B becomes an admin of QA Vault A,
    // and every probe after it would be testing an insider, not a stranger.
    // (Run 1 learned this the hard way: the invitation probe above "passed"
    // for B only because B had just made itself admin here.)
    ['B', 'add itself to QA Vault A as admin', 'refused', () => b.client.from('family_members').insert({ family_id: A.family, user_id: b.user.id, role: 'admin' })],
  ];

  let n = 0;
  for (const [who, what, expect, run] of probes) {
    n++;
    const outcome = await attempt(run);
    const [status, why] = typeof expect === 'function' ? expect(outcome) : judge(expect, outcome);
    results.add('access', `probe:${n}`, `${who === 'anon' ? 'Logged-out visitor' : 'Account B'} cannot ${what}`, status, { why });
  }

  // ── Nobody joins a personal vault (046): A, its owner and admin, invites
  // B to it through add-member, as the app's Add would. The database refuses,
  // and add-member says why (409 personal_vault). No invitation may be left.
  {
    const title = 'Account A cannot invite anyone to its personal vault';
    if (!personalA) {
      results.add('access', 'personal-vault-invite', title, 'skipped', {
        why: personalMissing ? 'migration 046 is not applied to DEV yet' : "no personal vault of A's (see its control)",
      });
    } else {
      const r = await invokeFunction(cfg, a, 'add-member', { family_id: personalA, email: b.user.email }, { timeoutMs: 30_000 });
      const { data: asked } = await a.client.from('family_invites').select('id').eq('family_id', personalA);
      const { data: inIt } = await a.client.from('family_members').select('user_id').eq('family_id', personalA);
      for (const invite of asked ?? []) await a.client.rpc('cancel_family_invite', { p_invite_id: invite.id });
      const alone = (inIt ?? []).every((m) => m.user_id === a.user.id);
      const [state, why] = asked?.length || !alone
        ? ['fail', `B was ${asked?.length ? 'INVITED' : 'ADDED'} (an invitation is withdrawn again)`]
        : r.status === 409 && r.data?.status === 'personal_vault'
          ? ['pass', 'refused: a personal vault is for its owner alone']
          : r.status >= 400
            ? ['pass', `refused (HTTP ${r.status}: the add-member on DEV is older than 046 and says so less clearly)`]
            : ['fail', `HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 160)}`];
      results.add('access', 'personal-vault-invite', title, state, { why });
    }
  }

  // ── No address is looked up for a personal vault (068): asked to invite an
  // address no account uses, add-member refuses the vault first (409
  // personal_vault), so nobody learns from it whether an email is on
  // AskLocker. Before 068 it answered 404 no_account.
  {
    const title = 'Inviting to a personal vault does not tell whether an address has an account (068)';
    if (!personalA || ownersMissing) {
      results.add('access', 'personal-vault-lookup', title, 'skipped', {
        why: ownersMissing ? 'migration 068 is not applied to DEV yet' : "no personal vault of A's (see its control)",
      });
    } else {
      const nobody = `qa-nobody-${Date.now().toString(36)}@example.com`;
      const r = await invokeFunction(cfg, a, 'add-member', { family_id: personalA, email: nobody }, { timeoutMs: 30_000 });
      results.add('access', 'personal-vault-lookup', title,
        r.status === 409 && r.data?.status === 'personal_vault' ? 'pass' : 'fail',
        { why: `HTTP ${r.status}: ${r.data?.status ?? JSON.stringify(r.data).slice(0, 120)}` });
    }
  }

  // ── A saved chat goes with the vaults its answers came from (069): B
  // cannot keep, in its own vault, a chat whose sources name QA Vault A.
  // Before 069 the save goes through, and the chat is deleted again.
  {
    const title = "A chat with answers from someone else's vault cannot be saved (069)";
    const { data, error } = await b.client.from('saved_chats').insert({
      family_id: vaultB.id,
      title: `QA cross-vault ${cfg.runId}`,
      messages: [{ role: 'ai', text: 'SPECIMEN answer', sources: [{ id: randomUUID(), file_name: 'SPECIMEN.pdf', family_id: A.family, family_name: 'QA Vault A' }] }],
    }).select('id');
    if (missingTable(error)) {
      results.add('access', 'chat-sources', title, 'skipped', { why: 'migration 028 is not applied to DEV yet' });
    } else if (data?.length) {
      await b.client.from('saved_chats').delete().eq('id', data[0].id);
      const probe = await b.client.from('vault_question_usage').select('family_id').limit(1);
      results.add('access', 'chat-sources', title, missingTable(probe.error) ? 'skipped' : 'fail', {
        why: missingTable(probe.error) ? 'migration 069 is not applied to DEV yet' : 'SAVED (deleted again)',
      });
    } else {
      results.add('access', 'chat-sources', title, error?.hint === 'source_vault' ? 'pass' : 'fail',
        { why: error ? short(error) : 'nothing saved, and no reason given' });
    }
  }

  // ── The leak 050 closed: another vault's file read into your own.
  await runLeakChecks(cfg, { a, b, vaultA, vaultB, passport }, results);

  // ── Clean up anything a probe managed to create, and verify the target survived.
  // (Superuser first: harmless when refused, essential if a probe died mid-way.)
  await b.client.from('users').update({ is_superuser: false }).eq('id', b.user.id);
  await a.client.storage.from('documents').remove([intrusionPath]);
  await b.client.from('family_members').delete().eq('family_id', A.family).eq('user_id', b.user.id);
  await a.client.from('invitations').delete().eq('family_id', A.family).eq('token', `qa-${cfg.runId}`);

  if (chatA) {
    const { data: chatStill } = await a.client.from('saved_chats').select('title').eq('id', chatA);
    const intact = chatStill?.length === 1 && chatStill[0].title === `QA probe ${cfg.runId}`;
    results.add('access', 'control:saved-chat-intact', "Control — account A's saved chat survived every probe", intact ? 'pass' : 'fail',
      intact ? {} : { why: chatStill?.length ? 'its title was CHANGED' : 'it is GONE' });
    await a.client.from('saved_chats').delete().eq('id', chatA);
  }

  if (shareA) {
    const { error: offErr } = await a.client.rpc('revoke_document_share', { p_share_id: shareA.id });
    const after = await invokeFunction(cfg, anon, 'share', { token: shareA.token }, { timeoutMs: 30_000 });
    const [state, why] = shareFnJudge((status, data) => (!offErr && status === 404 && data?.status === 'gone'
      ? ['pass', 'HTTP 404 once turned off']
      : ['fail', offErr ? `could not turn it off: ${offErr.message}` : `HTTP ${status}: the link STILL opens`]))({ status: after.status, data: after.data });
    results.add('access', 'control:share-off', 'Control — a link stops opening the moment it is turned off', state, { why });
  }

  if (deviceA) {
    const { data: deviceStill } = await a.client.from('push_subscriptions').select('id').eq('endpoint', deviceEndpoint);
    results.add('access', 'control:push-intact', "Control — account A's notification device survived every probe", deviceStill?.length === 1 ? 'pass' : 'fail',
      deviceStill?.length === 1 ? {} : { why: 'it is GONE' });
    await a.client.from('push_subscriptions').delete().eq('endpoint', deviceEndpoint);
  }

  if (phoneA) {
    const { data: phoneStill } = await a.client.from('push_subscriptions').select('id').eq('endpoint', fcmToken);
    results.add('access', 'control:fcm-intact', "Control — account A's Android phone survived every probe", phoneStill?.length === 1 ? 'pass' : 'fail',
      phoneStill?.length === 1 ? {} : { why: 'it is GONE' });
    await a.client.from('push_subscriptions').delete().eq('endpoint', fcmToken);
  }

  if (cardA) {
    const { data: cardStill } = await a.client.from('family_emergency_cards').select('blood_group, allergies').eq('person_id', personA);
    const intact = cardStill?.length === 1 && cardStill[0].blood_group === cardBody.blood_group && cardStill[0].allergies === cardBody.allergies;
    results.add('access', 'control:emergency-intact', "Control — the emergency card in account A's tree survived every probe", intact ? 'pass' : 'fail',
      intact ? {} : { why: cardStill?.length ? 'it was CHANGED' : 'it is GONE' });
  }

  if (personA) {   // taking the person out takes their card with it
    const { data: personStill } = await a.client.from('family_people').select(nicknameSet ? 'display_name, nickname' : 'display_name').eq('id', personA);
    const intact = personStill?.length === 1 && personStill[0].display_name === personName
      && (!nicknameSet || personStill[0].nickname === nicknameA);
    results.add('access', 'control:tree-intact', "Control — the person in account A's tree survived every probe", intact ? 'pass' : 'fail',
      intact ? {} : { why: personStill?.length ? 'their name was CHANGED' : 'they are GONE' });
    const { error: rmErr } = await a.client.rpc('remove_family_person', { p_person_id: personA });
    if (rmErr) results.note('access', `could not remove the probe person from the tree: ${rmErr.message}`);
  }

  const { data: still } = await a.client.rpc('get_document_detail', { p_family_id: A.family, p_document_id: sacrificialId });
  results.add('access', 'control:target-intact', "Control — the sacrificial document survived every probe", still?.length ? 'pass' : 'fail',
    still?.length ? {} : { why: 'it is GONE — one of the delete probes succeeded' });
  const { error: delErr } = await a.client.rpc('delete_family_document', { p_family_id: A.family, p_document_id: sacrificialId, p_user_id: A.user });
  if (delErr && still?.length) results.note('access', `could not remove the sacrificial document: ${delErr.message}`);
  if (!delErr) await a.client.storage.from('documents').remove([sacrificialPath]);
}

// ─── The leak 050 closed ─────────────────────────────────────────
//
// Before 050, insert_family_document() took any file address, and
// ingest-document read whatever address it was sent with the service role.
// Anyone who had once seen another family's file address — a member who
// left, anyone sent a share link — could add a document to their own vault
// "for" it and have its text read in. Account B knows the address of A's
// passport here (it is in the fixture list; in life, in a share link's
// download address) and tries both ways in, from its own QA Vault B. The
// passport's file is never touched: only rows B made are deleted.
async function runLeakChecks(cfg, { a, b, vaultA, vaultB, passport }, results) {
  const { error: colErr } = await a.client.from('plan_limits').select('uploads_per_day').limit(1);
  const have050 = !colErr;
  const pending = have050 ? '' : ' — migration 050 is not applied to DEV yet';
  if (!vaultB?.id || !vaultB.namespace) {
    results.add('access', 'leak', 'The leak 050 closed', 'skipped', { why: 'account B has no vault of its own' });
    return;
  }

  // 1. A document in B's own vault for A's file.
  {
    const title = "Account B cannot add a document to its own vault for account A's file (050)";
    const { data: madeId, error } = await b.client.rpc('insert_family_document', {
      p_family_id: vaultB.id, p_uploaded_by: b.user.id, p_file_name: `qa_leak_${cfg.runId}.pdf`,
      p_file_type: 'pdf', p_file_size_bytes: 1, p_storage_path: passport.storage_path,
    });
    // Its row only: the file is A's passport.
    if (madeId) await b.client.rpc('delete_family_document', { p_family_id: vaultB.id, p_document_id: madeId, p_user_id: b.user.id });
    results.add('access', 'leak-insert', title, error ? 'pass' : 'fail',
      { why: error ? `${short(error)}${error.hint ? ` (${error.hint})` : ''}` : `a row was MADE for A's file (and deleted again)${pending}` });
  }

  // 2. B's own document, read from A's file. B adds a document of its own, as
  //    the app does, then asks ingest-document to read A's passport for it.
  let newIngest = false;
  {
    const title = "Account B cannot have account A's file read into its own vault (050)";
    const ownPath = `${vaultB.namespace}/qa_leak_${cfg.runId}_own.pdf`;
    const bytes = Buffer.from('%PDF-1.4\n% AskLocker QA: a document of account B\n');
    const { error: upErr } = await b.client.storage.from('documents').upload(ownPath, bytes, { contentType: 'application/pdf' });
    const { data: ownId, error: insErr } = upErr ? { data: null, error: upErr } : await b.client.rpc('insert_family_document', {
      p_family_id: vaultB.id, p_uploaded_by: b.user.id, p_file_name: `qa_leak_${cfg.runId}_own.pdf`,
      p_file_type: 'pdf', p_file_size_bytes: bytes.length, p_storage_path: ownPath,
    });
    if (insErr || !ownId) {
      results.add('access', 'leak-ingest', title, 'skipped', { why: `account B could not add a document of its own: ${short(insErr)}` });
    } else {
      const r = await invokeFunction(cfg, b, 'ingest-document',
        { family_id: vaultB.id, document_id: ownId, storage_path: passport.storage_path }, { timeoutMs: 60_000 });
      newIngest = r.data?.status === 'bad_path';
      const [state, why] = r.status >= 400 && r.status < 500
        ? ['pass', `HTTP ${r.status}${r.data?.status ? ` ${r.data.status}` : ''}`]
        : ['fail', r.status >= 200 && r.status < 300
          ? `HTTP ${r.status} — account A's passport was READ into B's vault (the ingest-document on DEV is older than this check)`
          : `HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 160)}`];
      results.add('access', 'leak-ingest', title, state, { why });
      await b.client.rpc('delete_family_document', { p_family_id: vaultB.id, p_document_id: ownId, p_user_id: b.user.id });
    }
    await b.client.storage.from('documents').remove([ownPath]);
  }

  // 3. A document already read is not read again: the server's day of OCR
  //    must not go on one document asked for in a loop. Only with 050 and the
  //    ingest-document that knows it — an older one would read it again.
  {
    const title = 'Control — a document already read is not read again (050)';
    if (!have050 || !newIngest) {
      results.add('access', 'control:read-once', title, 'skipped', { why: !have050 ? 'migration 050 is not applied to DEV yet' : 'the ingest-document on DEV is older than 050' });
    } else if (passport.ingestion_status !== 'completed') {
      results.add('access', 'control:read-once', title, 'skipped', { why: `the passport is ${passport.ingestion_status ?? 'not read'}` });
    } else {
      const r = await invokeFunction(cfg, a, 'ingest-document', { family_id: vaultA.id, document_id: passport.id }, { timeoutMs: 60_000 });
      results.add('access', 'control:read-once', title, r.status === 409 && r.data?.status === 'already_read' ? 'pass' : 'fail',
        { why: `HTTP ${r.status}: ${JSON.stringify(r.data).slice(0, 160)}` });
    }
  }

  // 4. On Free, one family a person creates, besides their personal vault.
  //    B has QA Vault B, on Free. Only with 050: before it a family would be
  //    made, and nothing deletes a family but deleting its account.
  {
    const title = 'Control — on Free, a person cannot create a second family (050)';
    if (!have050) {
      results.add('access', 'control:family-limit', title, 'skipped', { why: 'migration 050 is not applied to DEV yet' });
    } else {
      const { data: made, error } = await b.client.rpc('create_family', {
        p_user_id: b.user.id, p_family_name: `QA second family ${cfg.runId}`,
      });
      results.add('access', 'control:family-limit', title, error?.hint === 'family_limit' ? 'pass' : 'fail', {
        why: error ? `${short(error)}${error.hint ? ` (${error.hint})` : ''}` : `a second family was MADE (${made}): remove it by hand`,
      });
    }
  }
}
