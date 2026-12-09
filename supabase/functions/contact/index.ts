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
// Each message is also emailed to support@asklocker.com (CONTACT_EMAIL_TO
// to send elsewhere) through Resend, once RESEND_API_KEY is set, after the
// answer has gone back. Without the key nothing is emailed; a failed email
// is logged and the message stays stored either way.
//
// Answers:
//   200 { status: 'sent' }
//   400 { status: 'invalid', field, error }   what to fix, in the page's words
//   429 { status: 'limit', error }            5 a sender, 200 in all, a day
//   503 { status: 'needs_migration' }         076 is not applied
// ────────────────────────────────────────────────────────────────

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.117.2";
import { corsHeaders } from "../_shared/cors.ts";
import { checkContact, contactEmail, CONTACT_EMAIL_FROM, CONTACT_EMAIL_TO } from "../_shared/contact.ts";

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

/** Emails the message to the team through Resend; never throws. */
async function emailTeam(id: string, c: Parameters<typeof contactEmail>[0]): Promise<void> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return;
  const test = !(Deno.env.get("SUPABASE_URL") ?? "").includes(PROD_REF);
  const { subject, text, html } = contactEmail(c, test);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `contact-${id}` },
      body: JSON.stringify({
        from: Deno.env.get("CONTACT_EMAIL_FROM") || CONTACT_EMAIL_FROM,
        to: [Deno.env.get("CONTACT_EMAIL_TO") || CONTACT_EMAIL_TO],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    // Resend's answer names the problem (an unverified domain, a bad key),
    // never the message itself.
    if (!res.ok) console.error("[contact] email not sent:", res.status, (await res.text()).slice(0, 300));
  } catch (err) {
    console.error("[contact] email not sent:", err instanceof Error ? err.message : String(err));
  }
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
    const checked = checkContact(body);
    if (!checked.ok) return json(400, { status: "invalid", field: checked.field, error: checked.error });
    // The hidden field was filled: a bot. Thanked, and nothing is kept.
    if (checked.trap) return json(200, { status: "sent" });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: id, error } = await supabase.rpc("submit_contact_request", {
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
    afterResponse(emailTeam(String(id), checked));
    return json(200, { status: "sent" });
  } catch (err) {
    console.error("[contact] failed:", err instanceof Error ? err.message : String(err));
    return json(500, { error: TRY_AGAIN });
  }
});
