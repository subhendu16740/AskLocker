// The contact page's form (migration 076): what it offers and how what it
// sends is checked. Pure, so the site (site/pages/legal.mjs draws the
// topics), the `contact` Edge Function (checks every message) and the QA
// self-test share one list and one set of rules.

export type ContactStream = 'family' | 'business';

export interface ContactTopic {
  id: string;
  label: string;
  /** One short line under the label. */
  hint: string;
  /** A Feather icon the site draws (site/lib/html.mjs). */
  icon: string;
}

export const CONTACT_STREAMS: { id: ContactStream; label: string; hint: string; icon: string }[] = [
  { id: 'family', label: 'Family', hint: "Your family's documents", icon: 'home' },
  { id: 'business', label: 'Business', hint: 'Your shop, clinic or office', icon: 'briefcase' },
];

export const CONTACT_TOPICS: Record<ContactStream, ContactTopic[]> = {
  family: [
    { id: 'start', label: 'Getting started', hint: 'Setting up your family', icon: 'users' },
    { id: 'documents', label: 'Adding documents', hint: 'Photos, PDFs and Excel', icon: 'file-text' },
    { id: 'answers', label: 'Answers', hint: 'An answer looks wrong', icon: 'message-circle' },
    { id: 'plans', label: 'Plans and payment', hint: 'Family Plus, Pro, refunds', icon: 'credit-card' },
    { id: 'app', label: 'The Android app', hint: 'Installing and signing in', icon: 'smartphone' },
    { id: 'privacy', label: 'Privacy or my account', hint: 'Who sees what, deleting', icon: 'lock' },
    { id: 'other', label: 'Other', hint: 'Anything else', icon: 'more-horizontal' },
  ],
  business: [
    { id: 'demo', label: 'A demo', hint: 'See it with your own papers', icon: 'monitor' },
    { id: 'plans', label: 'Business plans', hint: 'Prices and GST invoices', icon: 'credit-card' },
    { id: 'team', label: 'My team', hint: 'Adding people, who sees what', icon: 'users' },
    { id: 'records', label: 'Bills and records', hint: 'Invoices, Excel, renewals', icon: 'bar-chart-2' },
    { id: 'move', label: 'Moving from a family vault', hint: 'Making it a business', icon: 'refresh-cw' },
    { id: 'privacy', label: 'Privacy and data', hint: 'Where records are kept', icon: 'lock' },
    { id: 'other', label: 'Other', hint: 'Anything else', icon: 'more-horizontal' },
  ],
};

export const CONTACT_MESSAGE_MAX = 2000;

/**
 * A WhatsApp number as +<country><number>, or null. A 10-digit Indian
 * mobile (starting 6–9, with or without a leading 0 or 91) gets +91;
 * anything else needs its country code. Spaces, dashes, dots and brackets
 * are ignored, and 00 counts as +.
 */
export function normaliseWhatsApp(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/[\s\-.()]/g, '');
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  if (!s.startsWith('+')) {
    if (/^0?[6-9]\d{9}$/.test(s)) s = `+91${s.replace(/^0/, '')}`;
    else if (/^91[6-9]\d{9}$/.test(s)) s = `+${s}`;
    else return null;
  }
  if (/^\+91/.test(s) && !/^\+91[6-9]\d{9}$/.test(s)) return null;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

export type ContactCheck =
  | { ok: true; stream: ContactStream; topic: string; message: string | null; whatsapp: string; trap: boolean }
  | { ok: false; field: 'stream' | 'topic' | 'message' | 'whatsapp'; error: string };

/** What the form sent, checked; the words of each refusal are the page's. */
export function checkContact(body: unknown): ContactCheck {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const stream = b.stream === 'family' || b.stream === 'business' ? b.stream : null;
  if (!stream) return { ok: false, field: 'stream', error: 'Choose Family or Business.' };
  const topic = CONTACT_TOPICS[stream].find((t) => t.id === b.topic);
  if (!topic) return { ok: false, field: 'topic', error: 'Choose what it is about.' };
  const message = typeof b.message === 'string' ? b.message.trim() : '';
  if (message.length > CONTACT_MESSAGE_MAX) {
    return { ok: false, field: 'message', error: `Keep it under ${CONTACT_MESSAGE_MAX.toLocaleString('en-IN')} characters.` };
  }
  if (topic.id === 'other' && !message) return { ok: false, field: 'message', error: 'Tell us a little about it.' };
  const whatsapp = normaliseWhatsApp(b.whatsapp);
  if (!whatsapp) {
    return { ok: false, field: 'whatsapp', error: 'Enter your WhatsApp number, with the country code if it is not Indian.' };
  }
  // A field people never see: a bot that fills it is thanked and ignored.
  const trap = typeof b.company_site === 'string' && b.company_site.trim() !== '';
  return { ok: true, stream, topic: topic.label, message: message || null, whatsapp, trap };
}

/**
 * Where the contact function emails each message (Cloudflare Email Service),
 * unless CONTACT_EMAIL_TO says otherwise, and the address it sends from.
 */
export const CONTACT_EMAIL_TO = 'support@asklocker.com';
export const CONTACT_EMAIL_FROM = 'contact@asklocker.com';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The email the team gets for one message: the stream and topic as its
 * subject, the message, and the number with a wa.me link that opens a chat
 * with it. `test` marks a message sent from a test build (DEV).
 */
export function contactEmail(
  c: { stream: ContactStream; topic: string; message: string | null; whatsapp: string },
  test = false,
): { subject: string; text: string; html: string } {
  const stream = c.stream === 'business' ? 'Business' : 'Family';
  const subject = `${test ? '[DEV] ' : ''}Contact form: ${stream} · ${c.topic}`;
  const chat = `https://wa.me/${c.whatsapp.replace(/^\+/, '')}`;
  const message = c.message ?? '(No message)';
  const text = `${stream} · ${c.topic}\n\n${message}\n\nReply on WhatsApp: ${c.whatsapp}\n${chat}\n`;
  const html =
    `<p><b>${escapeHtml(stream)} · ${escapeHtml(c.topic)}</b></p>` +
    `<p style="white-space:pre-wrap">${escapeHtml(message)}</p>` +
    `<p>Reply on WhatsApp: <a href="${chat}">${escapeHtml(c.whatsapp)}</a></p>`;
  return { subject, text, html };
}

/** The app's feedback topics (src/app/settings/feedback.tsx), as the email names them. */
const FEEDBACK_TOPICS: Record<string, string> = {
  problem: "Something isn't working",
  idea: 'An idea',
  question: 'A question',
  other: 'Something else',
};

/**
 * The email the team gets for one message sent from the app's Feedback
 * screen (migration 077): the topic as its subject, the message, who sent
 * it and from which app. Replying goes to the sender (Reply-To).
 */
export function feedbackEmail(
  f: {
    topic: string | null;
    message: string;
    app_version: string | null;
    platform: string | null;
    created_at: string;
    sender_email: string | null;
    sender_name: string | null;
  },
  test = false,
): { subject: string; text: string; html: string; replyTo: string | null } {
  const topic = (f.topic && FEEDBACK_TOPICS[f.topic]) || 'Feedback';
  const subject = `${test ? '[DEV] ' : ''}App feedback: ${topic}`;
  const who = f.sender_name && f.sender_email
    ? `${f.sender_name} <${f.sender_email}>`
    : f.sender_email ?? f.sender_name ?? 'An account that has since been deleted';
  const app = [f.platform, f.app_version].filter(Boolean).join(', ');
  const when = new Date(f.created_at).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
  const lines = [`From: ${who}`, app ? `App: ${app}` : null, `Sent: ${when} India time`].filter(Boolean) as string[];
  const text = `${topic}\n\n${f.message}\n\n${lines.join('\n')}\n${f.sender_email ? '\nReply to this email to answer them.\n' : ''}`;
  const html =
    `<p><b>${escapeHtml(topic)}</b></p>` +
    `<p style="white-space:pre-wrap">${escapeHtml(f.message)}</p>` +
    `<p>${lines.map(escapeHtml).join('<br>')}</p>` +
    (f.sender_email ? '<p>Reply to this email to answer them.</p>' : '');
  return { subject, text, html, replyTo: f.sender_email };
}
