// ─── contact: a message from asklocker.com/contact (migration 076) ───
//
// The contact page's form sends what the person chose (Family or Business,
// a topic), an optional message and a WhatsApp number to reply on. Nobody
// needs an account, so the page calls this with the project's public key,
// like the share page does. Everything is checked here (_shared/contact.ts,
// the same rules the page shows), then submit_contact_request() — service
// role only — stores it, keeps the limits and tells the team.
//
// The sender's internet address is never stored: only an HMAC of it under
// this function's own service-role key (`sender_key`), so the database can
// count a sender's messages for the day without anyone being able to work
// the address back out.
//
// Each message is also emailed to the team through Cloudflare Email
// Service's REST API, after the answer has gone back, once
// CLOUDFLARE_EMAIL_TOKEN (a token that may send email) and
// CLOUDFLARE_ACCOUNT_ID are set. On Cloudflare's free plan it sends only to
// a verified destination address, so CONTACT_EMAIL_TO names the inbox
// support@ forwards to (support@asklocker.com when unset). Without the
// token nothing is emailed; a failed email is logged and the message stays
// stored either way.
//
// `{ action: "feedback" }` (migration 077) emails the app's Feedback
// messages the same way, Reply-To the sender. The database calls it when a
// row is added, and every 15 minutes while one waits; it reads nothing else
// from the request and sends only rows not yet emailed, to the team's own
// inbox, so anyone calling it sends nothing more. It answers counts only.
//
// Answers:
//   200 { status: 'sent' }
//   400 { status: 'invalid', field, error }   what to fix, in the page's words
//   429 { status: 'limit', error }            5 a sender, 200 in all, a day
//   503 { status: 'needs_migration' }         076 is not applied
// ────────────────────────────────────────────────────────────────

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.117.2";
import { corsHeaders } from "../_shared/cors.ts";
import { checkContact, contactEmail, feedbackEmail, CONTACT_EMAIL_FROM, CONTACT_EMAIL_TO } from "../_shared/contact.ts";

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const TRY_AGAIN = "Couldn't send that. Please try again, or write to support@asklocker.com.";

/** HMAC-SHA256 of the sender's address, as hex. */
async function senderKey(address: string): Promise<string> {
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(`contact:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(address));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const PROD_REF = "yrcmdixqgvmhqxejvlor";

/** Sends one email to the team through Cloudflare Email Service. True when sent; never throws. */
async function sendToTeam(mail: { subject: string; text: string; html: string; replyTo?: string | null }): Promise<boolean> {
  const token = Deno.env.get("CLOUDFLARE_EMAIL_TOKEN");
  const account = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  if (!token || !account) return false;
  try {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/email/sending/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: { address: Deno.env.get("CONTACT_EMAIL_FROM") || CONTACT_EMAIL_FROM, name: "AskLocker" },
        to: Deno.env.get("CONTACT_EMAIL_TO") || CONTACT_EMAIL_TO,
        ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return true;
    // Cloudflare's answer names the problem by code, never the message:
    // 10208 is the free plan refusing an address that is not a verified
    // destination (set CONTACT_EMAIL_TO), 10101-10105 the token, 10204 the
    // domain not onboarded for Email Sending.
    const body = await res.json().catch(() => null) as { errors?: { code?: number; message?: string }[] } | null;
    const errors = (body?.errors ?? []).map((e) => `${e.code} ${e.message}`).join("; ");
    console.error("[contact] email not sent:", res.status, errors);
  } catch (err) {
    console.error("[contact] email not sent:", err instanceof Error ? err.message : String(err));
  }
  return false;
}

const isTestProject = () => !(Deno.env.get("SUPABASE_URL") ?? "").includes(PROD_REF);

/** Emails one contact message to the team. */
async function emailTeam(c: Parameters<typeof contactEmail>[0]): Promise<void> {
  await sendToTeam(contactEmail(c, isTestProject()));
}

interface FeedbackRow {
  id: string;
  topic: string | null;
  message: string;
  app_version: string | null;
  platform: string | null;
  created_at: string;
  sender_email: string | null;
  sender_name: string | null;
}

/** Emails the app's feedback not yet emailed (077), and records what went. */
async function emailFeedback(): Promise<Response> {
  if (!Deno.env.get("CLOUDFLARE_EMAIL_TOKEN") || !Deno.env.get("CLOUDFLARE_ACCOUNT_ID")) {
    return json(200, { status: "not_configured", sent: 0 });
  }
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await supabase.rpc("claim_feedback_emails", { p_limit: 10 });
  if (error) {
    if (error.code === "PGRST202" || /could not find the function/i.test(error.message)) {
      return json(503, { status: "needs_migration" });
    }
    console.error("[contact] claim_feedback_emails failed:", error.code, error.message);
    return json(500, { status: "error" });
  }
  const rows = (data ?? []) as FeedbackRow[];
  const sent: string[] = [];
  for (const row of rows) {
    if (await sendToTeam(feedbackEmail(row, isTestProject()))) sent.push(row.id);
  }
  if (sent.length) {
    const { error: markError } = await supabase.rpc("mark_feedback_emailed", { p_ids: sent });
    if (markError) console.error("[contact] mark_feedback_emailed failed:", markError.code, markError.message);
  }
  return json(200, { status: "ok", sent: sent.length, failed: rows.length - sent.length });
}

/** Runs work after the answer has gone back, where the runtime allows it. */
function afterResponse(work: Promise<unknown>): void {
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(work);
  else void work.catch(() => {});
}

function senderAddress(req: Request): string {
  return req.headers.get("cf-connecting-ip")
    ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? req.headers.get("x-real-ip")
    ?? "unknown";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") return json(405, { error: "POST only." });

  try {
    const body = await req.json().catch(() => null);
    if (body && typeof body === "object" && (body as { action?: unknown }).action === "feedback") {
      return await emailFeedback();
    }
    const checked = checkContact(body);
    if (!checked.ok) return json(400, { status: "invalid", field: checked.field, error: checked.error });
    // The hidden field was filled: a bot. Thanked, and nothing is kept.
    if (checked.trap) return json(200, { status: "sent" });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { error } = await supabase.rpc("submit_contact_request", {
      p_stream: checked.stream,
      p_topic: checked.topic,
      p_message: checked.message,
      p_whatsapp: checked.whatsapp,
      p_sender_key: await senderKey(senderAddress(req)),
    });
    if (error) {
      if (error.code === "PGRST202" || /could not find the function/i.test(error.message)) {
        return json(503, { status: "needs_migration", error: "The form isn't switched on yet. Please write to support@asklocker.com." });
      }
      if (error.hint === "contact_limit" || error.hint === "contact_busy") {
        return json(429, { status: "limit", error: error.message });
      }
      console.error("[contact] submit_contact_request failed:", error.code, error.message);
      return json(500, { error: TRY_AGAIN });
    }
    afterResponse(emailTeam(checked));
    return json(200, { status: "sent" });
  } catch (err) {
    console.error("[contact] failed:", err instanceof Error ? err.message : String(err));
    return json(500, { error: TRY_AGAIN });
  }
});
