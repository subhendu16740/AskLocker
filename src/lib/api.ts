import { supabase } from './supabase';
import { sellsInApp } from './selling';
import {
  LOCKED_VAULT_NAME, addSealedPerson, documentDetails, documentFileKeyText, forgetLockedDocument, handKeysAfterInvite, isLockedVault, isSealedChat,
  knownLocked, lockedCards, lockedOverview, lockedVaultName, lockedVaults, openChat, openLockedTree, openNoteBody, openSharedFile,
  overlaySealed, overlayVaultNames, readOnDevice, updateLockedDocument, sealCard, sealChat, sealDocument, sealNoteBody, sealPerson,
  sealTreeLinks, searchLockedVaults, type LockProgress, type SealedCard,
} from './vault-lock';
import { forgetKeysAtSignOut } from './vault-keys';
import { insertSealedDocument } from './e2e-api';
import { connectInTree, linksAmong } from './tree-rules';
import { accountKey, storageGet, storageSet } from './storage';
import { longDate, parseDocumentDate } from './dates';
import { isSaveable, mimeTypeFor, unsupportedFileMessage } from './file-types';
import { parseAmount, readDate, type MoneyRow } from './overview';
import type { Gender, KinLink, KinPerson } from '../../supabase/functions/_shared/kinship';
import { parseAllowance, type QuestionAllowance } from '../../supabase/functions/_shared/questions';
import { isBloodGroup, type EmergencyCard, type EmergencyCardInput, type EmergencyContact } from './emergency';
import {
  DEFAULT_PLAN_LIMITS, MAX_FILE_BYTES, PLUS_FOR_SALE, chatStorageFullMessage, deviceTimeZone, familyPlanName, familyPrice,
  fileTooLargeMessage, fits, limitHint, localPlusPrices, personFits, personStorageFullMessage, setPayerCurrency, storageFullMessage,
  type BusinessPlan, type BusinessPlanLimits, type FamilyPlan, type PersonRoom, type PlanLimits, type PlanName, type StorageRoom,
} from './plans';
import type {
  FamilyWithMembership,
  FamilyMemberWithUser,
  FamilyDocumentRow,
  FamilyDocumentDetailRow,
  FamilySearchResultRow,
  Database,
  Json,
  Tables,
} from './database.types';

type DocumentCategory = Database['public']['Tables']['document_categories']['Row'];

// ─── Family Discovery ────────────────────────────────────────────

export async function fetchUserFamilies(userId: string): Promise<FamilyWithMembership[]> {
  // Step 1: get memberships
  // Oldest membership first, so the default family never changes by itself:
  // being added to another family must not swap the vault someone sees (and
  // uploads into) for one chosen by whoever added them.
  const { data: memberships, error: memErr } = await supabase
    .from('family_members')
    .select('id, family_id, user_id, role, joined_at')
    .eq('user_id', userId)
    .order('joined_at', { ascending: true });

  if (memErr) throw memErr;
  if (!memberships || memberships.length === 0) return [];

  // Step 2: get family details for those memberships
  const familyIds = memberships.map((m) => m.family_id);
  const { data: familyRows, error: famErr } = await supabase
    .from('families')
    .select('*')
    .in('id', familyIds);

  if (famErr) throw famErr;

  // A locked vault's name is opened on this device (073).
  const opened = await overlayVaultNames((familyRows ?? []) as Array<{ id: string; name: string }>);
  const familyMap = new Map(opened.map((f) => [f.id, f]));

  return memberships
    .filter((m) => familyMap.has(m.family_id))
    .map((m) => ({
      ...m,
      families: familyMap.get(m.family_id)!,
    })) as unknown as FamilyWithMembership[];
}

/**
 * A new family, or (051) a business. A family is made with the four
 * arguments that have always existed, so it works on any database; a
 * business names p_kind, which a database before 051 does not know — that
 * says so, rather than quietly making a family.
 */
export async function createNewFamily(
  userId: string,
  name: string,
  description?: string,
  icon?: string,
  kind: 'family' | 'business' = 'family',
): Promise<string> {
  const { data, error } = await supabase.rpc('create_family', {
    p_user_id: userId,
    p_family_name: name,
    p_description: description ?? undefined,
    p_family_icon: icon ?? undefined,
    ...(kind === 'business' ? { p_kind: 'business' } : {}),
  });

  if (error) {
    if (kind === 'business' && (error.code === 'PGRST202' || /could not find the function/i.test(error.message))) {
      throw new Error("Business vaults aren't switched on yet.");
    }
    throw error;
  }
  return data as string;
}

export type UseFor = 'family' | 'business' | 'both';

const USE_FOR = new Set<UseFor>(['family', 'business', 'both']);

/**
 * What this person said they would use AskLocker for (051): on their own
 * users row, so a new device knows; on the device before 051. Null: not
 * answered. 'skipped' on this device: they tapped Not now.
 */
export async function fetchUseFor(userId: string): Promise<UseFor | 'skipped' | null> {
  const { data, error } = await supabase.from('users').select('use_for').eq('id', userId).maybeSingle();
  const saved = !error ? (data as { use_for?: string | null } | null)?.use_for : null;
  if (saved && USE_FOR.has(saved as UseFor)) return saved as UseFor;
  const here = await storageGet(accountKey.useFor(userId));
  return here === 'skipped' || USE_FOR.has(here as UseFor) ? (here as UseFor | 'skipped') : null;
}

/** Keeps the answer: on the users row where 051 is applied, and on this device either way. */
export async function saveUseFor(userId: string, choice: UseFor | 'skipped'): Promise<void> {
  await storageSet(accountKey.useFor(userId), choice);
  if (choice === 'skipped') return;
  const { error } = await supabase.from('users').update({ use_for: choice }).eq('id', userId);
  if (error) console.warn('[use-for] kept on this device only (is 051 applied?):', error.message);
}

/**
 * Family or Business first, and whether the other one too (the welcome
 * questions, Settings › Your vaults): kept in the sign-in account's metadata,
 * which every device has the moment it signs in, so the app opens in the
 * first one with no query; and on users.use_for as 051 has it ('family',
 * 'business' or 'both'), which the vault lists still read. No migration.
 */
export async function saveUses(userId: string, primary: 'family' | 'business', both: boolean): Promise<void> {
  const { error } = await supabase.auth.updateUser({ data: { primary_mode: primary, both_modes: both } });
  if (error) throw error;
  await saveUseFor(userId, both ? 'both' : primary);
}

/**
 * The signed-in person's personal vault (046): a family of one, for them
 * alone, made the first time it is asked for. Null where 046 is not applied:
 * the app then works as before, with families only.
 */
export async function ensurePersonalVault(): Promise<string | null> {
  const { data, error } = await supabase.rpc('ensure_personal_vault');
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883' || /could not find the function/i.test(error.message)) return null;
    throw error;
  }
  return (data as string | null) ?? null;
}

// ─── Family Members ──────────────────────────────────────────────

export async function fetchFamilyMembers(familyId: string): Promise<FamilyMemberWithUser[]> {
  const { data, error } = await supabase
    .from('family_members')
    .select('id, family_id, user_id, role, alias, relationship, can_upload, can_delete, joined_at, users(display_name, email, avatar_url)')
    .eq('family_id', familyId);

  if (error) throw error;
  return (data ?? []) as unknown as FamilyMemberWithUser[];
}

// ─── Documents (via RPCs) ────────────────────────────────────────

export async function fetchRecentDocuments(
  familyId: string,
  limit = 10,
  offset = 0,
): Promise<FamilyDocumentRow[]> {
  const { data, error } = await supabase.rpc('get_family_documents', {
    p_family_id: familyId,
    p_limit: limit,
    p_offset: offset,
  });

  if (error) throw error;
  // A locked vault's names are opened on this device (071).
  return overlaySealed(familyId, (data ?? []) as FamilyDocumentRow[]);
}

export async function fetchDocumentById(
  familyId: string,
  documentId: string,
): Promise<FamilyDocumentDetailRow | null> {
  const { data, error } = await supabase.rpc('get_document_detail', {
    p_family_id: familyId,
    p_document_id: documentId,
  });

  if (error) throw error;
  const rows = data as FamilyDocumentDetailRow[] | null;
  const found = rows?.[0] ?? null;
  // In a locked vault, whose it is is opened here (073).
  const row = found ? (await overlaySealed(familyId, [found]))[0] : null;
  if (row?.ingestion_status !== 'sealed') return row;
  // A locked document (071): its name and details are opened here.
  const details = await documentDetails(familyId, documentId).catch(() => null);
  if (!details) return row;
  return {
    ...row,
    file_name: details.name,
    metadata: details.meta.map((m) => ({ key: m.key, value: m.value, auto_extracted: true, confidence: null })),
  };
}

// ─── Stats ───────────────────────────────────────────────────────

export async function fetchFamilyStats(
  familyId: string,
): Promise<{ doc_count: number; member_count: number; category_count: number }> {
  const { data, error } = await supabase.rpc('get_family_stats', {
    p_family_id: familyId,
  });

  if (error) throw error;
  const rows = data as { doc_count: number; member_count: number; category_count: number }[] | null;
  return rows?.[0] ?? { doc_count: 0, member_count: 0, category_count: 0 };
}

// ─── Search ──────────────────────────────────────────────────────

/**
 * Resolve family member aliases in a query.
 * E.g. "Dad's passport" → if "Dad" is an alias for "Ramesh Kumar",
 * returns the expanded query with the member's real name for better search.
 */
function resolveAliases(
  query: string,
  members: { alias: string | null; relationship: string | null; users: { display_name: string } }[],
): string {
  if (!members.length) return query;

  const lowerQuery = query.toLowerCase();
  let expanded = query;

  for (const m of members) {
    const aliases = [
      m.alias,
      m.relationship,
      m.users.display_name,
    ].filter(Boolean) as string[];

    for (const alias of aliases) {
      // Check if query contains this alias (case-insensitive, word boundary)
      const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:'s?)?\\b`, 'i');
      if (re.test(lowerQuery)) {
        // Append the real name to boost relevance
        const realName = m.users.display_name;
        if (!lowerQuery.includes(realName.toLowerCase())) {
          expanded = `${expanded} ${realName}`;
        }
        break; // Only match one alias per member
      }
    }
  }

  return expanded;
}

// ─── RAG Search (AI-powered answers) ─────────────────────────────

export interface RagSearchResult {
  answer: string;
  /** `family_id`: the vault each is in (046), so the app opens it there. Older servers send none. */
  sources: { id: string; file_name: string; file_type: string; category_name: string | null; family_id?: string; family_name?: string }[];
  /** BCP-47 tag the answer was written in — the client picks the matching voice. */
  answer_language?: string;
  /** true when `answer` did not come from the model (rate limit, outage). */
  degraded?: boolean;
  /** This month's questions are used up (049): `answer` says so, and nothing was searched. */
  question_limit?: boolean;
  /** Where the asker's questions stand this month (049), as question_status() says; read with parseAllowance(). */
  questions?: unknown;
  retry_after_seconds?: number;
  /** What the server actually did — shown under follow-up answers. */
  debug?: {
    searched_for: string;
    history_turns: number;
    client_sent_sources: boolean;
    pinned_docs: string[];
    retrieved_docs: string[];
    candidate_count: number;
    /** Passages that survived reranking — same unit as candidate_count. */
    kept_count?: number;
    kept_docs: string[];
    /** The documents the answer said it used, which the source chips show; null when it did not say. */
    used_docs?: string[] | null;
    /** The models (Claude's or Groq's) that actually ran each step. Missing = the step didn't run. `embed` is the project's search-vector model. */
    models?: { answer?: string; condense?: string; rerank?: string; translate?: string; embed?: string };
    /** Claude is set up but left alone for now (no credit, a bad key), so Groq answered. */
    claude_error?: string;
    /** false means the retriever was given the raw follow-up, not a rewrite. */
    condensed: boolean;
    condense_error?: string;
    pin_error?: string;
    rerank_error?: string;
    /** English form of a non-English question, used for retrieval. */
    translated?: string;
    translate_error?: string;
    /** The family's chunk vectors are still being rebuilt: keyword-only for now. */
    index_rebuilding?: boolean;
    /** Which vaults' indexes are being rebuilt, when there are any (046). */
    rebuilding_family_ids?: string[];
    /** Asked across several vaults (046): each vault, and what it gave. */
    vaults?: { family_id: string; name: string; retrieved_docs: string[]; index_rebuilding?: boolean }[];
    /** Vaults past the server's limit, not searched. */
    vaults_skipped?: string[];
    /** False means the question was searched by keywords alone. */
    embedded?: boolean;
    /** Why embedding failed, when it did. */
    embed_error?: string;
  };
}

/** One prior turn of the conversation, as the server expects it. */
export interface RagHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
  /** Documents cited in an assistant turn — the server pins them into context for follow-ups. */
  sources?: RagSearchResult['sources'];
  /** Kept for older servers; superseded by `sources`. */
  source_ids?: string[];
}

/** Progress of the one-time rebuild of a family's search index. */
export interface IndexStatus {
  /** No work left: every chunk is embedded with the current model. */
  up_to_date: boolean;
  /** This call finished the rebuild (or there was nothing to do). */
  done: boolean;
  /** Chunks embedded by this call. */
  processed: number;
  done_count: number;
  total_count: number;
  model: string;
  /** Whether the signed-in member is allowed to start a rebuild. */
  can_rebuild?: boolean;
  /** True while documents are still being re-split, before embedding starts. */
  rechunking?: boolean;
  /** True while PDFs are being read again with a new extractor. */
  reextracting?: boolean;
  /** Documents with no searchable text at all — an ingestion that never finished. */
  unindexed?: string[];
  error?: string;
}

/**
 * Read, or advance, the family's search index rebuild.
 *
 * Needed once after the move to a multilingual embedding model, so that
 * Indian-language documents can be found by meaning and not only by exact
 * words. Each call with `statusOnly: false` embeds as many chunks as it can
 * within its time budget and returns progress; call it again while `done` is
 * false. It is safe to stop and resume — the cursor lives in the database.
 */
export async function indexStatus(
  familyId: string,
  statusOnly = true,
): Promise<IndexStatus> {
  const { data, error } = await supabase.functions.invoke('reembed-index', {
    body: { family_id: familyId, status_only: statusOnly },
  });
  if (error) {
    // supabase-js reports any non-2xx as the same opaque sentence and puts the
    // response in `context`. The function answers with a real reason and
    // progress so far, so read it — "Edge Function returned a non-2xx status
    // code" tells a person nothing and sends us to the server logs.
    const body = await readFunctionError(error);
    if (body && typeof body === 'object' && 'error' in body) return body as IndexStatus;
    throw new Error((body as { error?: string })?.error ?? error.message);
  }
  return data as IndexStatus;
}

/** The JSON body behind a Supabase Functions error, when there is one. */
async function readFunctionError(error: unknown): Promise<unknown> {
  const response = (error as { context?: Response })?.context;
  if (!response || typeof response.text !== 'function') return null;
  try {
    return JSON.parse(await response.text());
  } catch {
    return null;
  }
}

export interface RagSearchOptions {
  /** BCP-47 tag of the question and the wanted answer, e.g. 'hi-IN'. Omit for English. */
  language?: string;
  /** The answer will be read aloud: ask for short plain sentences, no markdown. */
  voice?: boolean;
  /**
   * Which vaults to search (046): 'all' of the asker's — their personal vault
   * and every family — or these. Omitted, `familyId` alone. `familyId` is
   * always sent too, so a server without 046 still searches that one vault.
   */
  vaults?: 'all' | string[];
}

export async function ragSearch(
  familyId: string,
  query: string,
  history: RagHistoryTurn[] = [],
  options: RagSearchOptions = {},
): Promise<RagSearchResult> {
  // Locked vaults (071) are searched here, on the phone; the server judges
  // and answers from the passages sent, and keeps nothing.
  let clientPassages: Awaited<ReturnType<typeof searchLockedVaults>> = [];
  let lockedIds: string[] = [];
  try {
    const locked = await lockedVaults();
    const asked = options.vaults === 'all' ? [...locked] : options.vaults?.length ? options.vaults : [familyId];
    lockedIds = asked.filter((id) => locked.has(id));
    if (lockedIds.length) {
      const lastUser = [...history].reverse().find((t) => t.role === 'user')?.content ?? '';
      clientPassages = await searchLockedVaults(lockedIds, history.length ? `${lastUser} ${query}` : query);
    }
  } catch {
    clientPassages = [];
  }

  const { data, error } = await supabase.functions.invoke('rag-search', {
    body: {
      family_id: familyId,
      query,
      history,
      ...(lockedIds.length ? { client_passages: clientPassages, locked_family_ids: lockedIds } : {}),
      ...(options.vaults === 'all' ? { scope: 'all' } : options.vaults?.length ? { family_ids: options.vaults } : {}),
      ...(options.language ? { language: options.language } : {}),
      ...(options.voice ? { voice: true } : {}),
    },
  });

  if (error) throw error;
  return data as RagSearchResult;
}

export async function searchDocuments(
  familyId: string,
  query: string,
  limit = 20,
  members: { alias: string | null; relationship: string | null; users: { display_name: string } }[] = [],
): Promise<FamilySearchResultRow[]> {
  // Resolve aliases: "Dad's passport" → "Dad's passport Ramesh Kumar"
  const expandedQuery = resolveAliases(query, members);

  // Try hybrid search first (vector + full-text)
  try {
    const { data, error } = await supabase.rpc('hybrid_search_documents', {
      p_family_id: familyId,
      p_query: expandedQuery,
      p_query_embedding: undefined,  // Text-only until client-side embedding is added
      p_limit: limit,
    });

    if (!error && data) {
      // hybrid_search_documents returns rank/similarity/storage_path but NOT
      // category_id or belongs_to_member, so the two shapes genuinely differ.
      // The cast was invisible while every .rpc() typed as `never`; the
      // regenerated types make it visible. Nothing calls searchDocuments(),
      // so this is dead code kept for now rather than silently corrected.
      return (data ?? []) as unknown as FamilySearchResultRow[];
    }
  } catch {
    // Hybrid search RPC not yet deployed — fall through
  }

  // Fallback to original search RPC
  const { data, error } = await supabase.rpc('search_family_documents', {
    p_family_id: familyId,
    p_query: expandedQuery,
    p_limit: limit,
  });

  if (error) throw error;
  return (data ?? []) as FamilySearchResultRow[];
}

// ─── Categories ──────────────────────────────────────────────────

export async function fetchCategories(): Promise<DocumentCategory[]> {
  const { data, error } = await supabase
    .from('document_categories')
    .select('*')
    .order('is_system', { ascending: false })
    .order('name');

  if (error) throw error;
  return data ?? [];
}

// ─── Adding members (admin only) ─────────────────────────────────
//
// Nobody joins a family without saying yes (migration 037): a family admin
// invites a person who already has an account, by the email they sign in
// with. They are told by a notification and join only when they accept;
// until then the family sees them as Pending approval (fetchFamilyInvites).
// It goes through the add-member Edge Function because only the server may
// look an account up by email.

export type AddMemberOutcome =
  /** Invited: they join when they accept. */
  | { status: 'invited'; email: string }
  /** An add-member deployed before 037 adds at once. */
  | { status: 'added'; displayName: string }
  | { status: 'already_member'; displayName: string }
  | { status: 'already_invited' }
  | { status: 'no_account' }
  | { status: 'invalid_email' }
  /** No room: members and waiting invitations are at the plan's limit (041), in the server's words. */
  | { status: 'full'; message: string }
  /** The server is not ready for this yet (function or migration missing). */
  | { status: 'unavailable'; message: string };

export async function addFamilyMember(
  familyId: string,
  email: string,
  details: { alias?: string; relationship?: string } = {},
): Promise<AddMemberOutcome> {
  const { data, error } = await supabase.functions.invoke('add-member', {
    body: {
      family_id: familyId,
      email: email.trim(),
      ...(details.alias?.trim() ? { alias: details.alias.trim() } : {}),
      ...(details.relationship ? { relationship: details.relationship } : {}),
    },
  });
  if (!error) {
    if (data?.status === 'invited') {
      // A locked vault's key is handed over with the invitation (078), so it opens when they accept.
      await handKeysAfterInvite(familyId);
      return { status: 'invited', email: data.email || email.trim().toLowerCase() };
    }
    return { status: 'added', displayName: data?.display_name || email };
  }

  const httpStatus = (error as { context?: Response })?.context?.status;
  const body = (await readFunctionError(error)) as { status?: string; error?: string; display_name?: string } | null;
  switch (body?.status) {
    case 'already_member':
      return { status: 'already_member', displayName: body.display_name || email };
    case 'already_invited':
      return { status: 'already_invited' };
    case 'no_account':
      return { status: 'no_account' };
    case 'invalid_email':
      return { status: 'invalid_email' };
    case 'family_full':
      return { status: 'full', message: body.error ?? 'This family is full.' };
    case 'personal_vault':
      return { status: 'unavailable', message: body.error ?? "You can't invite anyone to a personal vault." };
    case 'invite_limit':   // 20 a day from a family, 3 to one person (050)
      return { status: 'unavailable', message: body.error ?? 'This family has sent all its invitations for today. Try again tomorrow.' };
    case 'needs_migration':
      return { status: 'unavailable', message: body.error ?? "Adding members isn't available yet." };
  }
  // The gateway's own 404: this project does not have the function yet.
  if (httpStatus === 404) {
    return { status: 'unavailable', message: "Adding members isn't available yet." };
  }
  throw new Error(body?.error ?? error.message);
}

// Someone added to the family tree by name who has since signed up: link the
// entry to their account rather than adding them again (migration 033). Not
// yet a member, they are invited (037), and join as a viewer AS that person
// when they accept, keeping their links, documents and emergency card;
// already a member, their two entries become one at once. Through
// link-account, which checks the caller is an admin.
export type LinkAccountOutcome =
  /** Invited to be this person: Pending approval until they accept. */
  | { status: 'invited'; displayName: string; email: string }
  /** `memberId` is who they are in the tree now: the same person when linked (before 037), their member person when merged. */
  | { status: 'linked' | 'merged'; displayName: string; memberId: string }
  | { status: 'no_account' }
  | { status: 'invalid_email' }
  /** Linking was refused, with the reason to show as it comes. */
  | { status: 'refused'; message: string }
  /** The server is not ready for this yet (migration 033 missing). */
  | { status: 'unavailable'; message: string };

export async function linkPersonToAccount(familyId: string, personId: string, email: string): Promise<LinkAccountOutcome> {
  const { data, error } = await supabase.functions.invoke('link-account', {
    body: { family_id: familyId, person_id: personId, email: email.trim() },
  });
  if (!error) {
    if (data?.status === 'invited') {
      await handKeysAfterInvite(familyId);
      return { status: 'invited', displayName: data.display_name || email, email: data.email || email.trim().toLowerCase() };
    }
    return {
      status: data?.status === 'merged' ? 'merged' : 'linked',
      displayName: data?.display_name || email,
      memberId: data?.member_id || personId,
    };
  }

  const httpStatus = (error as { context?: Response })?.context?.status;
  const body = (await readFunctionError(error)) as { status?: string; error?: string } | null;
  switch (body?.status) {
    case 'no_account':
      return { status: 'no_account' };
    case 'invalid_email':
      return { status: 'invalid_email' };
    case 'needs_migration':
      return { status: 'unavailable', message: "Linking accounts isn't available yet." };
    case 'tree_rule': {
      // The tree's own rule, as the database words it: "Someone can have at most two parents in the tree."
      const rule = body.error ?? "the family tree doesn't allow it.";
      return { status: 'refused', message: `These two can't be joined because ${rule.charAt(0).toLowerCase()}${rule.slice(1)}` };
    }
    case 'already_linked':
    case 'already_member':
    case 'already_invited':
    case 'no_person':
    case 'family_full':
    case 'personal_vault':
    case 'invite_limit':
      return { status: 'refused', message: body.error ?? "Couldn't link this person." };
  }
  // The gateway's own 404: this project does not have link-account yet.
  if (httpStatus === 404) {
    return { status: 'unavailable', message: "Linking accounts isn't available yet." };
  }
  throw new Error(body?.error ?? error.message);
}

// ─── Invitations (037) ───────────────────────────────────────────
//
// What add-member and link-account make now: the person answers, and only a
// yes makes them a member. They see which family asked and who; the family
// sees the address it asked, as Pending approval, until they answer. Before
// 037 there are none, and every read here comes back empty.

export interface Invitation {
  id: string;
  familyId: string;
  familyName: string;
  /** 'business' for a business (051); 'family' otherwise, and before 051. */
  familyKind: 'family' | 'business';
  invitedByName: string | null;
  /** The tree entry they would be, when the invitation came from a link. */
  personName: string | null;
  role: string;
  createdAt: string;
}

/** The invitations waiting for the signed-in person, oldest first. */
export async function fetchMyInvitations(): Promise<Invitation[]> {
  const { data, error } = await supabase.rpc('get_my_invitations');
  if (error) {
    if (isMissingMigration(error)) return [];
    throw error;
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    familyId: row.family_id,
    familyName: row.family_name,
    familyKind: (row as { family_kind?: string | null }).family_kind === 'business' ? 'business' : 'family',
    invitedByName: row.invited_by_name ?? null,
    personName: row.person_name ?? null,
    role: row.role,
    createdAt: row.created_at,
  }));
}

export type AcceptOutcome =
  | { status: 'joined'; familyId: string; familyName: string }
  /** Withdrawn, or someone else is that person now: nothing to accept. */
  | { status: 'gone' };

export async function acceptInvitation(inviteId: string): Promise<AcceptOutcome> {
  const { data, error } = await supabase.rpc('accept_family_invite', { p_invite_id: inviteId });
  if (error) {
    if (error.code === '42501') return { status: 'gone' };
    throw error;
  }
  const result = data as { status?: string; family_id?: string; family_name?: string } | null;
  if (result?.status !== 'joined' || !result.family_id) return { status: 'gone' };
  // The vault may be a locked one, its key handed over with the invitation
  // (078): look again now, so it opens, under its real name, at once.
  await lockedVaults(true).catch(() => undefined);
  return { status: 'joined', familyId: result.family_id, familyName: result.family_name ?? '' };
}

export async function declineInvitation(inviteId: string): Promise<void> {
  const { error } = await supabase.rpc('decline_family_invite', { p_invite_id: inviteId });
  // 42501: withdrawn already — there is nothing left to say no to.
  if (error && error.code !== '42501') throw error;
}

export interface PendingInvite {
  id: string;
  /** The address the admin asked: the family does not see the account behind it until they accept. */
  email: string;
  /** The tree entry they were asked to be, when the invitation came from a link, and its name. */
  personId: string | null;
  personName: string | null;
  role: string;
  invitedBy: string | null;
  createdAt: string;
}

/** Who this family has asked and not heard from yet: Pending approval. */
export async function fetchFamilyInvites(familyId: string): Promise<PendingInvite[]> {
  const columns = 'id, email, person_id, role, invited_by, created_at';
  const query = (select: string) => supabase
    .from('family_invites')
    .select(select)
    .eq('family_id', familyId)
    .order('created_at', { ascending: true });
  // With the tree entry's name; without it if the embed is refused, rather
  // than showing nobody as pending.
  let { data, error } = await query(`${columns}, family_people!family_invites_person(display_name)`);
  if (error && !isMissingMigration(error)) ({ data, error } = await query(columns));
  if (error) {
    if (isMissingMigration(error)) return [];
    throw error;
  }
  return ((data ?? []) as unknown as Array<{
    id: string; email: string; person_id: string | null; role: string; invited_by: string | null; created_at: string;
    family_people?: { display_name: string } | null;
  }>).map((row) => ({
    id: row.id,
    email: row.email,
    personId: row.person_id,
    personName: row.family_people?.display_name ?? null,
    role: row.role,
    invitedBy: row.invited_by,
    createdAt: row.created_at,
  }));
}

/** An admin withdraws an invitation; the notice of it goes too. */
export async function cancelInvitation(inviteId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_family_invite', { p_invite_id: inviteId });
  if (error) throw error;
}

// ─── Gmail import ────────────────────────────────────────────────
//
// A person connects their OWN Gmail account; the server lists attachments
// that look like documents and imports the ones they tick, through the
// normal ingestion. Everything goes through Edge Functions — gmail-connect,
// gmail-scan, gmail-import — because the tables behind it are service-role
// only (migration 026): nobody's mailbox findings are reachable from a
// client, not even their own, except through a function that checks.

export interface GmailStatus {
  /** False until the server has its Google client and key secrets. */
  configured: boolean;
  missing?: string[];
  connected: boolean;
  email: string | null;
  /** Google stopped honouring the token (revoked, or 7 days in testing). */
  expired: boolean;
  scan: { started_at: string | null; finished_at: string | null; messages_scanned: number } | null;
  found: number;
  imported: number;
}

export interface GmailItem {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sender: string | null;
  subject: string | null;
  sent_at: string | null;
  suggestion: 'suggested' | 'maybe' | 'unlikely';
  reason: string | null;
  category_guess: string | null;
  status: 'found' | 'importing' | 'imported' | 'duplicate' | 'failed';
  error: string | null;
  document_id: string | null;
  family_id: string | null;
}

export interface GmailScanProgress {
  done: boolean;
  messages_scanned: number;
  found: number;
  added: number;
}

export type GmailImportResult =
  | { status: 'imported'; documentId: string; unreadable?: string }
  | { status: 'duplicate'; documentId: string }
  | { status: 'failed'; error: string };

/**
 * A Gmail function said no, with a reason the screen can act on:
 * `unavailable` / `needs_migration` / `not_configured` (the server is not
 * set up), `origin_not_allowed` (this web address is not on the allowlist),
 * `expired` (connect again), `rate_limited` (wait `retryAfter` seconds),
 * `busy` (another tab is scanning).
 */
export class GmailApiError extends Error {
  status: string;
  retryAfter?: number;
  origin?: string | null;
  constructor(status: string, message: string, extra: { retryAfter?: number; origin?: string | null } = {}) {
    super(message);
    this.status = status;
    this.retryAfter = extra.retryAfter;
    this.origin = extra.origin;
  }
}

async function gmailInvoke<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (!error) return data as T;
  const httpStatus = (error as { context?: Response })?.context?.status;
  const payload = (await readFunctionError(error)) as
    | { status?: string; error?: string; retry_after?: number; origin?: string | null }
    | null;
  // The gateway's own 404: the function is not deployed to this project.
  if (httpStatus === 404 && !payload?.status) {
    throw new GmailApiError('unavailable', "Gmail import isn't available yet.");
  }
  throw new GmailApiError(payload?.status ?? 'error', payload?.error ?? error.message, {
    retryAfter: payload?.retry_after,
    origin: payload?.origin,
  });
}

export const gmailStatus = () => gmailInvoke<GmailStatus>('gmail-connect', { action: 'status' });

/** Google's consent page, for this browser to open. `returnOrigin` is where it comes back. */
export async function gmailStartConnect(returnOrigin: string): Promise<string> {
  const { url } = await gmailInvoke<{ url: string }>('gmail-connect', { action: 'start', return_origin: returnOrigin });
  return url;
}

/** Back from Google: trade the code for a lasting (encrypted) permission. */
export const gmailFinishConnect = (state: string, code: string) =>
  gmailInvoke<{ connected: boolean; email: string }>('gmail-connect', { action: 'finish', state, code });

export const gmailDisconnect = () => gmailInvoke<{ connected: boolean }>('gmail-connect', { action: 'disconnect' });

/** One batch of the mailbox scan; call again until `done`. */
export const gmailScanBatch = (restart = false) =>
  gmailInvoke<GmailScanProgress>('gmail-scan', { action: 'scan', restart });

export async function gmailListItems(): Promise<GmailItem[]> {
  const { items } = await gmailInvoke<{ items: GmailItem[] }>('gmail-scan', { action: 'list' });
  return items ?? [];
}

/** Import one found attachment into the family's vault. */
export async function gmailImportItem(
  itemId: string,
  familyId: string,
  options: { categoryId?: string; memberId?: string } = {},
): Promise<GmailImportResult> {
  try {
    const result = await gmailInvoke<{ status: string; document_id: string; unreadable?: string }>('gmail-import', {
      item_id: itemId,
      family_id: familyId,
      ...(options.categoryId ? { category_id: options.categoryId } : {}),
      ...(options.memberId ? { belongs_to_member: options.memberId } : {}),
    });
    return result.status === 'duplicate'
      ? { status: 'duplicate', documentId: result.document_id }
      : { status: 'imported', documentId: result.document_id, unreadable: result.unreadable };
  } catch (err) {
    // This file could not be imported; the next one still can.
    if (err instanceof GmailApiError && (err.status === 'failed' || err.status === 'not_available')) {
      return { status: 'failed', error: err.message };
    }
    throw err;
  }
}

// ─── Member Management (admin only) ─────────────────────────────

export async function removeFamilyMember(memberId: string): Promise<void> {
  const { error } = await supabase
    .from('family_members')
    .delete()
    .eq('id', memberId);

  if (error) throw error;
}

export async function updateMemberRole(memberId: string, role: string): Promise<void> {
  const { error } = await supabase
    .from('family_members')
    .update({ role })
    .eq('id', memberId);

  if (error) throw error;
}

/**
 * Leave a family. Anyone may leave any family they are in, at any time, with
 * nobody's permission (family_members_delete_self).
 */
export async function leaveFamily(familyId: string, userId: string): Promise<void> {
  const { data, error } = await supabase
    .from('family_members')
    .delete()
    .eq('family_id', familyId)
    .eq('user_id', userId)
    .select('id');

  if (error) throw error;
  if (!data?.length) throw new Error("You're not in this family.");
}

// ─── Document Upload ────────────────────────────────────────────

export interface UploadDocumentParams {
  familyId: string;
  storageNamespace: string;
  userId: string;
  fileName: string;
  fileType: string;
  /** A Blob on the web; the file's bytes in the phone app (picked-file.ts). */
  fileBody: Blob | ArrayBuffer;
  fileSizeBytes: number;
  categoryId?: string;
  belongsToMemberId?: string;
  ocrText?: string; // Pre-extracted OCR text from client-side processing
  /** A locked vault (071): the document languages, for reading on this device. */
  languages?: string[];
  /** A locked vault (071): reading, search vectors and sealing, as they go. */
  onLockProgress?: LockProgress;
}

export async function uploadDocument(params: UploadDocumentParams): Promise<string> {
  const {
    familyId, storageNamespace, userId, fileName,
    fileType, fileBody, fileSizeBytes, categoryId, belongsToMemberId, ocrText,
  } = params;

  // Refused before anything is stored. The bucket takes only these types, and
  // a type the database cannot hold used to fail AFTER the file was uploaded.
  if (!isSaveable(fileType)) throw new Error(unsupportedFileMessage(fileType));
  // And only files up to 10 MB (050): said in words, before the upload.
  if (fileSizeBytes > MAX_FILE_BYTES) throw new Error(fileTooLargeMessage(fileSizeBytes));

  // Every plan has a storage limit (038). Asked first, with this file's size,
  // so the person hears why; the bucket refuses a full family either way.
  const room = await fetchStorageStatus(familyId).catch(() => null);
  if (room && !fits(room, fileSizeBytes)) {
    await fetchPaymentsStatus();   // so the words say whether Family Plus can be bought
    throw new StorageFullError(room, fileSizeBytes);
  }
  // And on Free, what this person may add across their free vaults (060).
  const person = room?.plan === 'free' ? await fetchPersonStorage().catch(() => null) : null;
  if (room && person && !personFits(person, fileSizeBytes)) {
    await fetchPaymentsStatus();
    throw new StorageFullError(room, fileSizeBytes, person);
  }

  // A locked vault (071): read, split, given search vectors and sealed here;
  // the server keeps only what it cannot open.
  if (await isLockedVault(familyId)) {
    const bytes = new Uint8Array(fileBody instanceof ArrayBuffer ? fileBody : await fileBody.arrayBuffer());
    const text = ocrText ?? (await readOnDevice({ bytes, fileType, name: fileName }, params.languages, params.onLockProgress));
    // Whose it is and what it is filed under go inside the seal (074); the row
    // keeps a built-in category only.
    const categoryName = categoryId
      ? ((await (supabase as any).from('document_categories').select('name').eq('id', categoryId).maybeSingle()).data?.name ?? null)
      : null;
    const sealed = await sealDocument({
      familyId, storageNamespace, fileName, fileType, mime: mimeTypeFor(fileType), bytes, text,
      belongsTo: belongsToMemberId ?? null, categoryId: categoryId ?? null, categoryName,
      onProgress: params.onLockProgress,
    });
    const { error: sErr } = await supabase.storage
      .from('documents')
      .upload(sealed.storagePath, new Blob([sealed.sealedFile.slice()]), { contentType: mimeTypeFor(fileType), upsert: false });
    if (sErr) throw new Error(`Couldn't upload the file. ${sErr.message}`);
    try {
      return await insertSealedDocument({
        familyId, documentId: sealed.documentId, fileType, fileSizeBytes: sealed.sealedFile.length,
        storagePath: sealed.storagePath, categoryId: categoryId ?? null, belongsToMember: null,
        keyVersion: sealed.keyVersion, fileKey: sealed.fileKey, details: sealed.details,
        passages: sealed.passages, passageCount: sealed.passageCount,
      });
    } catch (err) {
      await supabase.storage.from('documents').remove([sealed.storagePath]).catch(() => undefined);
      if (limitHint(err)) throw new Error((err as Error).message);
      throw new Error(`Couldn't save the document. ${(err as Error).message}`);
    }
  }

  // 1. Upload to Supabase Storage
  const storagePath = `${storageNamespace}/${Date.now()}_${fileName}`;
  const mimeType = mimeTypeFor(fileType);

  const { error: storageErr } = await supabase.storage
    .from('documents')
    // The phone app sends bytes (picked-file.ts): a React Native Blob can arrive empty.
    .upload(storagePath, fileBody, { contentType: mimeType, upsert: false });

  if (storageErr) {
    // The bucket's policy refuses a family at its limit (038), and on Free a
    // person at theirs (060): say so in words.
    if (/row-level security|policy/i.test(storageErr.message)) {
      const now = await fetchStorageStatus(familyId).catch(() => null);
      if (now && (now.closed || now.usedBytes >= now.limitBytes)) {
        await fetchPaymentsStatus();
        throw new StorageFullError(now, fileSizeBytes);
      }
      const mine = now?.plan === 'free' ? await fetchPersonStorage().catch(() => null) : null;
      if (now && mine && mine.usedBytes >= mine.limitBytes) {
        await fetchPaymentsStatus();
        throw new StorageFullError(now, fileSizeBytes, mine);
      }
    }
    throw new Error(`Couldn't upload the file. ${storageErr.message}`);
  }

  // 2. Insert document record via RPC (into family schema)
  const { data, error: insertErr } = await supabase.rpc('insert_family_document', {
    p_family_id: familyId,
    p_uploaded_by: userId,
    p_file_name: fileName,
    p_file_type: fileType,
    p_file_size_bytes: fileSizeBytes,
    p_storage_path: storagePath,
    p_category_id: categoryId ?? undefined,
    p_belongs_to_member: belongsToMemberId ?? undefined,
  });

  if (insertErr) {
    // The file is in Storage already. With no document pointing at it, nobody
    // would ever see it, count it or delete it, so take it back out.
    await supabase.storage.from('documents').remove([storagePath]).catch(() => undefined);
    // A limit (050: the day's documents, say) is written for the person.
    if (limitHint(insertErr)) throw new Error(insertErr.message);
    throw new Error(`Couldn't save the document. ${insertErr.message}`);
  }

  const docId = data as string;

  // 3. Trigger ingestion (async — Edge Function)
  try {
    await supabase.functions.invoke('ingest-document', {
      body: {
        family_id: familyId,
        document_id: docId,
        storage_path: storagePath,
        ...(ocrText ? { ocr_text: ocrText } : {}),
      },
    });
  } catch {
    // Ingestion runs async — failure here is non-blocking
    console.warn('Ingestion trigger failed — document saved, will process later.');
  }

  return docId;
}

// ─── Document Actions ──────────────────────────────────────────

export async function deleteDocument(
  familyId: string,
  documentId: string,
  userId: string,
  storagePath: string,
): Promise<void> {
  // 1. Delete DB record via RPC (validates permissions)
  const { error } = await supabase.rpc('delete_family_document', {
    p_family_id: familyId,
    p_document_id: documentId,
    p_user_id: userId,
  });
  if (error) throw new Error(`Couldn't delete it. ${error.message}`);

  // 2. Remove file from storage (best-effort)
  await supabase.storage.from('documents').remove([storagePath]);
  // A locked vault's sealed parts go too (071).
  if (knownLocked(familyId)) await forgetLockedDocument(familyId, documentId);
}

export async function updateDocument(
  familyId: string,
  documentId: string,
  userId: string,
  updates: { fileName?: string; categoryId?: string; belongsToMember?: string },
): Promise<void> {
  // A locked document's name, whose it is and its category are sealed (071,
  // 074): never sent in the clear. The row takes a built-in category only.
  if ((updates.fileName || updates.categoryId || updates.belongsToMember) && (await isLockedVault(familyId))) {
    try {
      const categoryName = updates.categoryId
        ? ((await (supabase as any).from('document_categories').select('name').eq('id', updates.categoryId).maybeSingle()).data?.name ?? null)
        : undefined;
      await updateLockedDocument(familyId, documentId, {
        ...(updates.fileName ? { name: updates.fileName } : {}),
        ...(updates.belongsToMember ? { belongsTo: updates.belongsToMember } : {}),
        ...(updates.categoryId ? { categoryId: updates.categoryId, categoryName } : {}),
      });
      if (updates.categoryId) {
        await supabase.rpc('update_family_document', {
          p_family_id: familyId, p_document_id: documentId, p_user_id: userId, p_category_id: updates.categoryId,
        }); // refused for a family's own category, which stays sealed only
      }
      return;
    } catch (err) {
      if ((err as { code?: string })?.code !== 'not_sealed') throw err;
    }
  }
  const { error } = await supabase.rpc('update_family_document', {
    p_family_id: familyId,
    p_document_id: documentId,
    p_user_id: userId,
    p_file_name: updates.fileName ?? undefined,
    p_category_id: updates.categoryId ?? undefined,
    p_belongs_to_member: updates.belongsToMember ?? undefined,
  });
  if (error) throw new Error(`Couldn't save your changes. ${error.message}`);
}

// ─── Document Signed URLs ──────────────────────────────────────

export async function getDocumentSignedUrl(
  storagePath: string,
  expiresIn = 3600,
): Promise<string> {
  const { data, error } = await supabase.storage
    .from('documents')
    .createSignedUrl(storagePath, expiresIn);

  if (error) throw new Error(`Couldn't open the file. ${error.message}`);
  return data.signedUrl;
}

// ─── Share links (036) ───────────────────────────────────────────
//
// One document, by a link that lasts 1, 7 or 30 days, for someone outside
// the family. The link's secret is returned once, when it is made, and is
// never stored: only its hash. The family sees every live link on the
// document's page; whoever made it, or an admin, can turn it off.

export type ShareDays = 1 | 7 | 30;

export interface ShareLink {
  id: string;
  note: string | null;
  expiresAt: string;
  createdBy: string;
  openCount: number;
  lastOpenedAt: string | null;
  createdAt: string;
}

export type MakeShareOutcome =
  | { status: 'made'; link: ShareLink; token: string }
  /** Not theirs to share, or the document is gone, in the database's own words. */
  | { status: 'refused'; message: string }
  /** A 30-day link from a vault on Free (049), in the database's own words. */
  | { status: 'plus_only'; message: string }
  /** Migration 036 is not applied here. */
  | { status: 'unavailable' };

/** The address a link opens: the web app's /s page, the secret after '#', which browsers never send to a server. */
export function shareLinkUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/s#${token}`;
}

export async function createShareLink(
  familyId: string,
  documentId: string,
  days: ShareDays,
  note?: string,
): Promise<MakeShareOutcome> {
  const { data, error } = await supabase.rpc('create_document_share', {
    p_family_id: familyId,
    p_document_id: documentId,
    p_days: days,
    p_note: note?.trim() || undefined,
  });
  if (error) {
    if (isMissingMigration(error)) return { status: 'unavailable' };
    if ((error as { hint?: string }).hint === 'plus_only') return { status: 'plus_only', message: error.message };
    // 20 links that still work, for one document (050).
    if ((error as { hint?: string }).hint === 'share_limit') return { status: 'refused', message: error.message };
    if (error.code === '42501' || error.code === '22023') return { status: 'refused', message: error.message };
    throw error;
  }
  const made = data as { id: string; token: string; expires_at: string };
  const { data: auth } = await supabase.auth.getSession();
  // A locked document (071): the link also carries what opens its file,
  // after "#", which browsers never send to a server.
  let token = made.token;
  if (knownLocked(familyId) || (await isLockedVault(familyId))) {
    const key = await documentFileKeyText(familyId, documentId).catch(() => null);
    if (key) token = `${made.token}~${familyId}~${documentId}~${key}`;
  }
  return {
    status: 'made',
    token,
    link: {
      id: made.id,
      note: note?.trim() || null,
      expiresAt: made.expires_at,
      createdBy: auth.session?.user.id ?? '',
      openCount: 0,
      lastOpenedAt: null,
      createdAt: new Date().toISOString(),
    },
  };
}

/** The document's links still working, newest first; 'unavailable' before 036. */
export async function fetchShareLinks(familyId: string, documentId: string): Promise<ShareLink[] | 'unavailable'> {
  // Named columns: clients may not read the secret's hash, so '*' is refused.
  const { data, error } = await supabase
    .from('document_shares')
    .select('id, note, expires_at, created_by, open_count, last_opened_at, created_at')
    .eq('family_id', familyId)
    .eq('document_id', documentId)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  if (error) {
    if (isMissingMigration(error)) return 'unavailable';
    throw error;
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    note: row.note,
    expiresAt: row.expires_at,
    createdBy: row.created_by,
    openCount: row.open_count,
    lastOpenedAt: row.last_opened_at,
    createdAt: row.created_at,
  }));
}

export async function revokeShareLink(shareId: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_document_share', { p_share_id: shareId });
  if (error) throw error;
}

export interface SharedDocument {
  fileName: string;
  fileType: string;
  expiresAt: string;
  /** First name of whoever shared it. */
  sharedBy: string | null;
  /** Both work for five minutes; opening the page again asks again. */
  url: string;
  downloadUrl: string;
}

/** The public page's call: no account, only the link's secret. */
export async function openSharedDocument(link: string): Promise<SharedDocument | 'gone' | 'unavailable'> {
  // A locked document's link (071) also carries its vault, its id and the
  // key that opens its file: "<secret>~<vault>~<document>~<key>". Only the
  // secret goes to the server.
  const [token, vaultId, documentId, fileKey] = link.split('~');
  if (!/^[0-9a-f]{64}$/.test(token)) return 'gone';
  const { data, error } = await supabase.functions.invoke('share', { body: { token } });
  if (error) {
    const httpStatus = (error as { context?: Response })?.context?.status;
    const body = (await readFunctionError(error)) as { status?: string } | null;
    if (body?.status === 'gone') return 'gone';
    // 503: 036 not applied; a bare 404: the function is not deployed here yet.
    if (body?.status === 'needs_migration' || (httpStatus === 404 && !body?.status)) return 'unavailable';
    throw new Error("Couldn't open this link. Try again.");
  }
  if (vaultId && documentId && fileKey) {
    try {
      const file = await openSharedFile(data.url, vaultId, documentId, fileKey);
      const url = URL.createObjectURL(file.blob);
      return {
        fileName: file.name, fileType: file.fileType, expiresAt: data.expires_at, sharedBy: data.shared_by ?? null,
        url, downloadUrl: url,
      };
    } catch {
      throw new Error("Couldn't open this document. Check the whole link was copied.");
    }
  }
  return {
    fileName: data.file_name,
    fileType: data.file_type,
    expiresAt: data.expires_at,
    sharedBy: data.shared_by ?? null,
    url: data.url,
    downloadUrl: data.download_url,
  };
}

// ─── Notifications ───────────────────────────────────────────────

/**
 * Unread notifications, leaving out those of `exceptVaults`: the vaults of
 * the other mode, Family or Business, whose news is not shown in this one.
 */
export async function fetchUnreadNotificationCount(userId: string, exceptVaults: string[] = []): Promise<number> {
  let query = supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);
  if (exceptVaults.length) query = query.not('family_id', 'in', `(${exceptVaults.join(',')})`);
  const { count, error } = await query;

  if (error) throw error;
  return count ?? 0;
}

export interface NotificationRow {
  id: string;
  family_id: string;
  type: string;
  title: string;
  message: string;
  document_ref: string | null;
  is_read: boolean;
  created_at: string;
}

export async function fetchNotifications(
  userId: string,
  limit = 20,
  offset = 0,
): Promise<NotificationRow[]> {
  const { data, error } = await supabase.rpc('get_user_notifications', {
    p_user_id: userId,
    p_limit: limit,
    p_offset: offset,
  });

  if (error) throw error;
  const rows = (data ?? []) as NotificationRow[];
  // The server names a locked vault "Locked vault" (073): its members read its name.
  if (!rows.some((r) => `${r.title} ${r.message ?? ''}`.includes(LOCKED_VAULT_NAME))) return rows;
  const names = new Map<string, string | null>();
  for (const r of rows) {
    if (!names.has(r.family_id) && (await isLockedVault(r.family_id).catch(() => false))) {
      names.set(r.family_id, await lockedVaultName(r.family_id).catch(() => null));
    }
  }
  return rows.map((r) => {
    const name = names.get(r.family_id);
    return name
      ? { ...r, title: r.title.split(LOCKED_VAULT_NAME).join(name), message: (r.message ?? '').split(LOCKED_VAULT_NAME).join(name) }
      : r;
  });
}

export async function markNotificationRead(notificationId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_notification_read', {
    p_notification_id: notificationId,
    p_user_id: userId,
  });

  if (error) throw error;
}

export async function checkExpiryNotifications(familyId: string): Promise<number> {
  const { data, error } = await supabase.rpc('check_expiry_notifications', {
    p_family_id: familyId,
  });

  if (error) throw error;
  return (data ?? 0) as number;
}

// ─── Settings: profile, security, storage, reminders, feedback ───

export interface Profile {
  displayName: string;
  phone: string;
}

/**
 * Your name and phone. public.users is what the family sees (member lists,
 * "uploaded by"), and clients may write those two columns since 027; the
 * sign-in account's metadata keeps a copy, which is what this app reads for
 * your own name — so the change shows everywhere for you even where 027 is
 * not applied yet.
 */
export async function fetchProfile(userId: string, fallback: Partial<Profile> = {}): Promise<Profile> {
  const { data } = await supabase
    .from('users')
    .select('display_name, phone')
    .eq('id', userId)
    .maybeSingle();
  return {
    displayName: data?.display_name || fallback.displayName || '',
    phone: data?.phone || fallback.phone || '',
  };
}

export async function updateProfile(userId: string, profile: Profile): Promise<{ familySees: boolean }> {
  const displayName = profile.displayName.trim();
  const phone = profile.phone.trim();
  const { error: authError } = await supabase.auth.updateUser({ data: { display_name: displayName, phone } });
  if (authError) throw authError;

  const { error } = await supabase.from('users')
    .update({ display_name: displayName, phone: phone || null })
    .eq('id', userId);
  if (error) {
    console.warn('[profile] not saved where the family sees it (is 027 applied?):', error.message);
    return { familySees: false };
  }
  return { familySees: true };
}

/**
 * Ends every session this account has, on every device, this one included —
 * and their notifications with them (034): a lost phone must not go on
 * showing the family's reminders. Before 034 there are none to remove.
 */
export async function signOutEverywhere(): Promise<void> {
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    const { error: pushErr } = await supabase.from('push_subscriptions').delete().eq('user_id', data.user.id);
    if (pushErr && !isMissingMigration(pushErr)) throw pushErr;
    // As at an ordinary sign-out (auth.tsx): keys kept in Google go from this device too.
    await forgetKeysAtSignOut(data.user.id).catch(() => undefined);
  }
  const { error } = await supabase.auth.signOut({ scope: 'global' });
  if (error) throw error;
}

/** Every document in a family, newest first, a page at a time (also All documents' list). */
export async function fetchAllDocuments(familyId: string): Promise<FamilyDocumentRow[]> {
  const PAGE = 200;
  const all: FamilyDocumentRow[] = [];
  for (let offset = 0; offset < PAGE * 50; offset += PAGE) {
    const page = await fetchRecentDocuments(familyId, PAGE, offset);
    all.push(...page);
    if (page.length < PAGE) break;
  }
  return all;
}

/** Run `fn` over `items`, at most `limit` at once, keeping order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export interface FamilyStorage {
  familyId: string;
  name: string;
  bytes: number;
  documents: number;
  /** The part of it this person added. */
  yourBytes: number;
  yourDocuments: number;
}

/**
 * How many documents each of your families keeps, and how much of that you
 * added: the sizes of the files as uploaded. A family's limit, and its use as
 * the server counts it, come from fetchStorageStatus (038).
 */
export async function fetchStorageUsage(
  families: { id: string; name: string }[],
  userId: string,
): Promise<FamilyStorage[]> {
  return Promise.all(families.map(async (family) => {
    const docs = await fetchAllDocuments(family.id);
    const size = (d: FamilyDocumentRow) => d.file_size_bytes ?? 0;
    const yours = docs.filter((d) => d.uploaded_by === userId);
    return {
      familyId: family.id,
      name: family.name,
      bytes: docs.reduce((sum, d) => sum + size(d), 0),
      documents: docs.length,
      yourBytes: yours.reduce((sum, d) => sum + size(d), 0),
      yourDocuments: yours.length,
    };
  }));
}

// ─── Plans and storage limits (038) ──────────────────────────────
//
// Every plan has a storage limit: on Free 50 MB a vault and a business
// 100 MB, on Family Plus 500 MB and Pro 2 GB (039, 048, 066; public.plan_limits). The
// server keeps it — the documents bucket refuses a new file once a vault is at
// its limit — and these say where a vault stands, so the app can tell people
// before it refuses them. They read 038's shape too (a period beside each
// plan), so the app works either side of 039.

export interface FamilyPlanStatus extends StorageRoom {
  /** When a Plus plan's paid time ends; null on Free. */
  paidUntil: string | null;
  /**
   * For a family whose Plus has ended and that holds more than the free limit:
   * when the newest documents above it are removed (040). Null otherwise.
   */
  removalAt: string | null;
  /** How much of usedBytes is saved chats (042); 0 before. */
  chatsBytes: number;
  /** The plan running now was switched on for a demo (051). */
  trial: boolean;
}

/**
 * How a family on Family Plus last paid: for a month or for a year. Since 039
 * family_plans keeps no period, but each payment (set_family_plan) sets
 * updated_at, so paid_until less updated_at is the time it added, plus any
 * left over: a month, or a year. Null when the vault has no paid-up row.
 */
export async function fetchPlusPeriod(familyId: string): Promise<'monthly' | 'yearly' | null> {
  const { data, error } = await supabase
    .from('family_plans')
    .select('paid_until, updated_at')
    .eq('family_id', familyId)
    .maybeSingle();
  if (error || !data) return null;
  const until = Date.parse(data.paid_until);
  if (!(until > Date.now())) return null;
  // Six months: a month paid with another left is two; a year is twelve.
  return until - Date.parse(data.updated_at) > 183 * 86_400_000 ? 'yearly' : 'monthly';
}

/**
 * What the signed-in person has added to the vaults they are in on Free, and
 * the most each person may (060). Null before 060, and where there is no
 * number per person.
 */
export async function fetchPersonStorage(): Promise<PersonRoom | null> {
  const { data, error } = await supabase.rpc('person_storage_status');
  if (error) {
    if (isMissingMigration(error)) return null;
    throw error;
  }
  const row = (data ?? [])[0];
  if (!row || row.limit_bytes == null) return null;
  return { usedBytes: Number(row.used_bytes), limitBytes: Number(row.limit_bytes) };
}

/**
 * Who owns each vault the signed-in person is in (068): its creator while an
 * admin, else its longest-standing admin. Only the owner may be removed or
 * step down by their own hand, make a family a business, or delete the
 * vault. Null before 068, when the screens fall back to the admin rule.
 */
export async function fetchVaultOwners(): Promise<Record<string, string> | null> {
  const { data, error } = await supabase.rpc('my_vault_owners');
  if (error) {
    if (isMissingMigration(error)) return null;
    throw error;
  }
  const owners: Record<string, string> = {};
  for (const row of data ?? []) if (row.owner_id) owners[row.family_id] = row.owner_id;
  return owners;
}

/** A family's plan, its limit and what its files (and, since 042, saved chats) add up to; null before 038. */
export async function fetchStorageStatus(familyId: string): Promise<FamilyPlanStatus | null> {
  const { data, error } = await supabase.rpc('family_storage_status', { p_family_id: familyId });
  if (error) {
    if (isMissingMigration(error)) return null;
    throw error;
  }
  const row = (data ?? [])[0];
  if (!row) return null;
  return {
    plan: row.plan as PlanName,
    paidUntil: row.paid_until ?? null,
    limitBytes: Number(row.limit_bytes),
    usedBytes: Number(row.used_bytes),
    // Before 040 the row has no removal_at, before 042 no chats_bytes, and
    // before 048 no personal (the words then say "your family", as they did).
    removalAt: (row as { removal_at?: string | null }).removal_at ?? null,
    chatsBytes: Number((row as { chats_bytes?: number | null }).chats_bytes ?? 0),
    personal: (row as { personal?: boolean | null }).personal === true,
    // 051: a business, whether its adding is closed, whether this is a trial.
    business: (row as { business?: boolean | null }).business === true,
    closed: (row as { closed?: boolean | null }).closed === true,
    trial: (row as { trial?: boolean | null }).trial === true,
  };
}

// Each set of columns arrived with a migration (040: grace_days; 041:
// max_members and voice_answers; 048: personal_storage_bytes; 049:
// questions_per_month and questions_fair_use; 050: question_tries_per_day,
// uploads_per_day and families_per_person; 051: invites_per_day and
// businesses_per_person, and the business plans' rows; 053:
// family_questions_per_month; 054: vaults_per_person; 056: notes_per_person; 060: business_storage_bytes and
// person_storage_bytes; 064: business_max_members). A column that is not there yet
// fails the whole select, so each one missing asks again with the set before it.
const PLAN_LIMIT_COLUMNS = [
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes, questions_per_month, questions_fair_use, question_tries_per_day, uploads_per_day, families_per_person, invites_per_day, businesses_per_person, family_questions_per_month, vaults_per_person, notes_per_person, business_storage_bytes, person_storage_bytes, business_max_members',
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes, questions_per_month, questions_fair_use, question_tries_per_day, uploads_per_day, families_per_person, invites_per_day, businesses_per_person, family_questions_per_month, vaults_per_person, notes_per_person, business_storage_bytes, person_storage_bytes',
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes, questions_per_month, questions_fair_use, question_tries_per_day, uploads_per_day, families_per_person, invites_per_day, businesses_per_person, family_questions_per_month, vaults_per_person, notes_per_person',
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes, questions_per_month, questions_fair_use, question_tries_per_day, uploads_per_day, families_per_person, invites_per_day, businesses_per_person, family_questions_per_month, vaults_per_person',
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes, questions_per_month, questions_fair_use, question_tries_per_day, uploads_per_day, families_per_person, invites_per_day, businesses_per_person, family_questions_per_month',
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes, questions_per_month, questions_fair_use, question_tries_per_day, uploads_per_day, families_per_person, invites_per_day, businesses_per_person',
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes, questions_per_month, questions_fair_use, question_tries_per_day, uploads_per_day, families_per_person',
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes, questions_per_month, questions_fair_use',
  'plan, storage_bytes, grace_days, max_members, voice_answers, personal_storage_bytes',
  'plan, storage_bytes, grace_days, max_members, voice_answers',
  'plan, storage_bytes, grace_days',
  'plan, storage_bytes',
] as const;

/** What each plan allows, as the database says; 039–048's numbers before 038. */
export async function fetchPlanLimits(): Promise<PlanLimits> {
  type Row = {
    plan: string; storage_bytes: number; grace_days?: number | null;
    max_members?: number | null; voice_answers?: number | null;
    personal_storage_bytes?: number | null;
    questions_per_month?: number | null; questions_fair_use?: number | null;
    question_tries_per_day?: number | null; uploads_per_day?: number | null; families_per_person?: number | null;
    invites_per_day?: number | null; businesses_per_person?: number | null;
    family_questions_per_month?: number | null; vaults_per_person?: number | null; notes_per_person?: number | null;
    business_storage_bytes?: number | null; person_storage_bytes?: number | null;
    business_max_members?: number | null;
  };
  let answer: { data: unknown; error: { message?: string } | null } = { data: null, error: null };
  for (const columns of PLAN_LIMIT_COLUMNS) {
    answer = await supabase.from('plan_limits').select(columns);
    if (!answer.error || !/business_max_members|grace_days|max_members|voice_answers|personal_storage_bytes|questions_per_month|questions_fair_use|question_tries_per_day|uploads_per_day|families_per_person|invites_per_day|businesses_per_person|family_questions_per_month|vaults_per_person|notes_per_person|business_storage_bytes|person_storage_bytes/.test(answer.error.message ?? '')) break;
  }
  const rows = (answer.data ?? []) as Row[];
  if (answer.error || !rows.length) return DEFAULT_PLAN_LIMITS;
  // Under 038 Plus has two rows, monthly and yearly; the larger is the offer.
  const of = (plan: string, fallback: number) => {
    const sizes = rows.filter((r) => r.plan === plan).map((r) => Number(r.storage_bytes));
    return sizes.length ? Math.max(...sizes) : fallback;
  };
  const grace = rows.find((r) => r.plan === 'plus')?.grace_days;
  const members = (plan: 'free' | 'plus') => {
    const n = rows.find((r) => r.plan === plan)?.max_members;
    return n ? Number(n) : DEFAULT_PLAN_LIMITS.members[plan];
  };
  // NULL is a real answer here (every answer); a row without the column is
  // a database before 041.
  const voice = (plan: 'free' | 'plus') => {
    const row = rows.find((r) => r.plan === plan);
    if (!row || !('voice_answers' in row)) return DEFAULT_PLAN_LIMITS.voiceAnswers[plan];
    return row.voice_answers == null ? null : Number(row.voice_answers);
  };
  // Questions a month (049): NULL is a real answer (no monthly limit); a row
  // without the column is a database before 049, which keeps no limit at all.
  const questions = (plan: 'free' | 'plus') => {
    const row = rows.find((r) => r.plan === plan);
    if (!row || !('questions_per_month' in row)) return null;
    return row.questions_per_month == null ? null : Number(row.questions_per_month);
  };
  // The family's shared month (053): NULL is a real answer (no family number);
  // a row without the column is a database before 053, which keeps none.
  const plusRow = rows.find((r) => r.plan === 'plus');
  // One person's ceiling where there is no monthly limit (049): NULL is a
  // real answer since 064 (none on Plus or Pro).
  const fairUse = plusRow && 'questions_fair_use' in plusRow
    ? (plusRow.questions_fair_use == null ? null : Number(plusRow.questions_fair_use))
    : DEFAULT_PLAN_LIMITS.questionsFairUse;
  // A plan's shared month (053; every paid plan but Enterprise since 066):
  // NULL is a real answer (none); a row without the column is a database
  // before 053, which keeps none.
  const sharedMonth = (row: Row | undefined) =>
    row && 'family_questions_per_month' in row && row.family_questions_per_month != null
      ? Number(row.family_questions_per_month)
      : null;
  // Family Pro (064): its row, or what 066 will set before it.
  const proRow = rows.find((r) => r.plan === 'family_pro');
  const familyPro = proRow
    ? {
      storage: Number(proRow.storage_bytes),
      members: proRow.max_members ? Number(proRow.max_members) : DEFAULT_PLAN_LIMITS.familyPro.members,
      questions: sharedMonth(proRow),
    }
    : DEFAULT_PLAN_LIMITS.familyPro;
  const familyQuestions = sharedMonth(plusRow);
  // The day's numbers (050): NULL is a real answer (no limit); a row without
  // the column is a database before 050, which keeps none.
  const perDay = (plan: 'free' | 'plus', column: 'question_tries_per_day' | 'uploads_per_day') => {
    const row = rows.find((r) => r.plan === plan);
    if (!row || !(column in row)) return null;
    return row[column] == null ? null : Number(row[column]);
  };
  // Invitations a day (051); before it, 20 for every vault (050).
  const invites = (plan: 'free' | 'plus') => {
    const n = rows.find((r) => r.plan === plan)?.invites_per_day;
    return n ? Number(n) : DEFAULT_PLAN_LIMITS.invitesPerDay[plan];
  };
  // A business's plans (051): their rows, or 051's numbers before it.
  const businessPlan = (plan: BusinessPlan): BusinessPlanLimits => {
    const row = rows.find((r) => r.plan === plan);
    const d = DEFAULT_PLAN_LIMITS.business[plan];
    if (!row) return d;
    const perDay = (v: number | null | undefined, fallback: number | null) =>
      v === undefined ? fallback : v == null ? null : Number(v);
    // The business's month together (066), else each person's ceiling (051);
    // NULL with the column there is no monthly limit (Enterprise since 066).
    const shared = sharedMonth(row);
    return {
      storage: Number(row.storage_bytes),
      members: row.max_members ? Number(row.max_members) : d.members,
      questions: shared ?? (row.questions_fair_use != null ? Number(row.questions_fair_use)
        : 'questions_fair_use' in row ? null : d.questions),
      questionsShared: shared != null,
      questionTriesPerDay: perDay(row.question_tries_per_day, d.questionTriesPerDay),
      uploadsPerDay: perDay(row.uploads_per_day, d.uploadsPerDay),
      invitesPerDay: row.invites_per_day ? Number(row.invites_per_day) : d.invitesPerDay,
    };
  };
  const free = of('free', DEFAULT_PLAN_LIMITS.free);
  // A personal vault's own number (048), where the plan has one; before 048
  // the server keeps one limit for every vault, so that one.
  const freeRow = rows.find((r) => r.plan === 'free');
  const freePersonal = freeRow?.personal_storage_bytes != null ? Number(freeRow.personal_storage_bytes) : free;
  // A business's own number and each person's (060); before 060 a business
  // keeps the family number and nobody has a number of their own.
  const freeBusiness = freeRow?.business_storage_bytes != null ? Number(freeRow.business_storage_bytes) : free;
  const freePerson = freeRow?.person_storage_bytes != null ? Number(freeRow.person_storage_bytes) : null;
  return {
    free,
    freePersonal,
    freeBusiness,
    freePerson,
    plus: of('plus', DEFAULT_PLAN_LIMITS.plus),
    familyPro,
    graceDays: grace ? Number(grace) : DEFAULT_PLAN_LIMITS.graceDays,
    members: { free: members('free'), plus: members('plus') },
    // A business on Free (064): its own number, else the family's (one number before 064).
    freeBusinessMembers: freeRow?.business_max_members != null ? Number(freeRow.business_max_members) : members('free'),
    voiceAnswers: { free: voice('free'), plus: voice('plus') },
    questions: { free: questions('free'), plus: questions('plus') },
    questionsFairUse: fairUse,
    familyQuestions,
    questionTriesPerDay: { free: perDay('free', 'question_tries_per_day'), plus: perDay('plus', 'question_tries_per_day') },
    uploadsPerDay: { free: perDay('free', 'uploads_per_day'), plus: perDay('plus', 'uploads_per_day') },
    familiesPerPerson: freeRow && 'families_per_person' in freeRow
      ? (freeRow.families_per_person == null ? null : Number(freeRow.families_per_person))
      : null,
    // Before 051 a business counts with the families.
    businessesPerPerson: freeRow && 'businesses_per_person' in freeRow
      ? (freeRow.businesses_per_person == null ? null : Number(freeRow.businesses_per_person))
      : 0,
    // Before 054 there is no combined number: one of each kind.
    vaultsPerPerson: freeRow && 'vaults_per_person' in freeRow
      ? (freeRow.vaults_per_person == null ? null : Number(freeRow.vaults_per_person))
      : null,
    // Before 056 there are no notes; the numbers they would have.
    notesPerPerson: {
      free: freeRow && 'notes_per_person' in freeRow
        ? (freeRow.notes_per_person == null ? null : Number(freeRow.notes_per_person)) : DEFAULT_PLAN_LIMITS.notesPerPerson.free,
      paid: (() => {
        const row = rows.find((r) => r.plan === 'business_plus');
        return row && 'notes_per_person' in row
          ? (row.notes_per_person == null ? null : Number(row.notes_per_person)) : DEFAULT_PLAN_LIMITS.notesPerPerson.paid;
      })(),
    },
    invitesPerDay: { free: invites('free'), plus: invites('plus') },
    business: {
      business_plus: businessPlan('business_plus'),
      business_pro: businessPlan('business_pro'),
      business_enterprise: businessPlan('business_enterprise'),
    },
  };
}

// ─── Paying for Family Plus (044) ────────────────────────────────
//
// A family pays for a month or a year at a time, through Razorpay's checkout
// (razorpay.web.ts), and each payment adds that time to its Family Plus. The
// payments Edge Function makes the order — at PLUS_PRICE's amount, never the
// app's — and checks the payment before adding the time; Razorpay's webhook
// reports the same payment, so closing the browser too early loses nothing.
// Whether a project takes payments is the function's to say (its Razorpay
// keys are set per project), asked once per session: until then, and where
// it cannot be asked, Family Plus is "coming soon".

export type PaymentCurrency = 'INR' | 'USD';

export interface PaymentsStatus {
  available: boolean;
  /** Razorpay's public key id, for the checkout. */
  keyId: string | null;
  currencies: PaymentCurrency[];
  /** What this person pays in, as the server decided; null before it could. */
  currency: PaymentCurrency | null;
}

const PAYMENTS_OFF: PaymentsStatus = { available: false, keyId: null, currencies: [], currency: null };
const asCurrency = (c: unknown): PaymentCurrency | null => (c === 'INR' || c === 'USD' ? c : null);
let paymentsKnown: PaymentsStatus | null = null;
let paymentsAsking: Promise<PaymentsStatus> | null = null;

/** Whether this project takes payments, asked once per session; never throws. */
export function fetchPaymentsStatus(): Promise<PaymentsStatus> {
  if (paymentsKnown) return Promise.resolve(paymentsKnown);
  paymentsAsking ??= (async () => {
    const { data, error } = await supabase.functions.invoke('payments', {
      body: { action: 'status', time_zone: deviceTimeZone() },
    });
    if (error) {
      // Not deployed here is an answer; offline is not, and is asked again next time.
      if ((error as { context?: Response })?.context?.status === 404) paymentsKnown = PAYMENTS_OFF;
      return PAYMENTS_OFF;
    }
    const currencies = Array.isArray(data?.currencies)
      ? (data.currencies as unknown[]).filter((c): c is PaymentCurrency => c === 'INR' || c === 'USD')
      : [];
    const currency = asCurrency(data?.currency);
    // Prices everywhere follow the server's choice from here on.
    setPayerCurrency(currency);
    paymentsKnown = { available: data?.available === true, keyId: data?.key_id ?? null, currencies, currency };
    return paymentsKnown;
  })().catch(() => PAYMENTS_OFF).finally(() => { paymentsAsking = null; });
  return paymentsAsking;
}

/** Whether Family Plus can be bought here, as last heard; PLUS_FOR_SALE until asked. */
export function plusForSale(): boolean {
  return paymentsKnown?.available ?? PLUS_FOR_SALE;
}

export interface PlusOrder {
  orderId: string;
  /** In paise or cents, as Razorpay counts. */
  amount: number;
  currency: PaymentCurrency;
  keyId: string;
  description: string;
  prefill: { email?: string; name?: string };
}

/** A payment the server would not start or confirm, with a sentence for the person. */
export class PaymentError extends Error {
  status: string;
  /** wrong_currency: the currency this person pays in. */
  currency: PaymentCurrency | null;
  constructor(status: string, message: string, currency: PaymentCurrency | null = null) {
    super(message);
    this.name = 'PaymentError';
    this.status = status;
    this.currency = currency;
  }
}

async function paymentsInvoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('payments', { body });
  if (!error) return data as T;
  const httpStatus = (error as { context?: Response })?.context?.status;
  const payload = (await readFunctionError(error)) as { status?: string; error?: string; currency?: unknown } | null;
  if (httpStatus === 404 && !payload?.status) {
    throw new PaymentError('not_configured', "Paying for Family Plus isn't available yet.");
  }
  throw new PaymentError(payload?.status ?? 'error', payload?.error ?? 'Something went wrong. Try again.', asCurrency(payload?.currency));
}

/** Starts paying for a month or a year of Family Plus for the family. */
export async function createPlusOrder(
  familyId: string, period: 'monthly' | 'yearly', currency: PaymentCurrency, plan: FamilyPlan = 'plus',
): Promise<PlusOrder> {
  const r = await paymentsInvoke<{
    order_id: string; amount: number; currency: PaymentCurrency; key_id: string; description: string;
    prefill?: { email?: string; name?: string };
  }>({ action: 'order', family_id: familyId, period, currency, time_zone: deviceTimeZone(), plan }).catch((err) => {
    // The server pays this person in the other currency: show its prices from now on.
    if (err instanceof PaymentError && err.status === 'wrong_currency' && err.currency) {
      setPayerCurrency(err.currency);
      if (paymentsKnown) paymentsKnown = { ...paymentsKnown, currency: err.currency };
    }
    throw err;
  });
  // A payments function from before 064 reads no plan and makes a Family
  // Plus order. Its amount says so: never open a checkout for the wrong plan.
  if (r.amount !== familyPrice(plan)[period][r.currency === 'USD' ? 'usd' : 'inr'] * 100) {
    throw new PaymentError('needs_migration', `Paying for ${familyPlanName(plan)} isn't switched on yet.`);
  }
  return {
    orderId: r.order_id, amount: r.amount, currency: r.currency, keyId: r.key_id,
    description: r.description, prefill: r.prefill ?? {},
  };
}

/** After the checkout: the server checks the payment and adds the time. Asking twice is harmless. */
export async function verifyPlusPayment(p: { orderId: string; paymentId: string; signature: string }): Promise<{ paidUntil: string }> {
  const r = await paymentsInvoke<{ status: string; paid_until: string }>({
    action: 'verify', order_id: p.orderId, payment_id: p.paymentId, signature: p.signature,
  });
  return { paidUntil: r.paid_until };
}

// ─── Voice chats (041–043) ───────────────────────────────────────
//
// No plan has a limit since 066. Before it, each person on Free had 10 voice
// chats of their own (plan_limits.voice_answers, per person since 043): a question asked by
// voice or an answer read aloud, one per question, counted on the server for
// that person in that family, so another phone does not start them again.
// After that they type and read, and Family Plus brings voice back. A chat is
// claimed before its answer is read; fetchVoiceStatus() says how many are
// left without using one. Before 041, or offline, voice works: the app never
// goes quiet because it could not ask.

export interface VoiceAllowance {
  allowed: boolean;
  /** How many voice chats the person asking has had, and may; both null on a plan with no limit. */
  used: number | null;
  limit: number | null;
}

export async function claimVoiceAnswer(familyId: string): Promise<VoiceAllowance | null> {
  const { data, error } = await supabase.rpc('claim_voice_answer', { p_family_id: familyId });
  if (error) return null;
  const r = data as { allowed?: unknown; used?: number | null; limit?: number | null } | null;
  if (!r || typeof r.allowed !== 'boolean') return null;
  return { allowed: r.allowed, used: r.used ?? null, limit: r.limit ?? null };
}

export interface VoiceStatus {
  /** How many voice chats the person asking may have, has had, and has left; all null on a plan with no limit. */
  limit: number | null;
  used: number | null;
  left: number | null;
}

/**
 * How many voice chats the person asking has left in this family, without
 * using one (042; per person since 043), for Ask and Settings to show. Null
 * when that cannot be told: before 042, or offline.
 */
export async function fetchVoiceStatus(familyId: string): Promise<VoiceStatus | null> {
  const { data, error } = await supabase.rpc('family_voice_status', { p_family_id: familyId });
  if (error) return null;
  const r = data as { limit?: number | null; used?: number | null; left?: number | null } | null;
  if (!r || !('limit' in r)) return null;
  const n = (v: number | null | undefined) => (v == null ? null : Number(v));
  return { limit: n(r.limit), used: n(r.used), left: n(r.left) };
}

// ─── Questions each month (049) ──────────────────────────────────
//
// On the free plan each person asks 20 questions a month; on Family Plus
// the family shares 200 a month (053; fair use of 500 each before). rag-search counts
// each question before it answers, gives it back when no answer came, and
// says where the count stands in its response; question_status() says the
// same without asking anything. Before 049, or offline, nothing is counted
// and Ask says nothing about it.

/** How many questions the person asking has this month, or null when that cannot be told. */
export async function fetchQuestionStatus(): Promise<QuestionAllowance | null> {
  const { data, error } = await supabase.rpc('question_status');
  if (error) return null;
  return parseAllowance(data);
}

// ─── The launch offer (079) ─────────────────────────────────────

export interface LaunchOfferStatus {
  /** The offer is still open. */
  open: boolean;
  /** This person has had their free month (in any vault). */
  used: boolean;
  /** The vault it went to, and when it ends. */
  familyId: string | null;
  trialEndsAt: string | null;
}

/** The offer, and whether this person has had theirs; null before 079 or offline. */
export async function fetchLaunchOffer(): Promise<LaunchOfferStatus | null> {
  const { data, error } = await supabase.rpc('launch_offer_status');
  if (error || !data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  return {
    open: d.open === true,
    used: d.used === true,
    familyId: typeof d.family_id === 'string' ? d.family_id : null,
    trialEndsAt: typeof d.trial_ends_at === 'string' ? d.trial_ends_at : null,
  };
}

export type LaunchTrialResult =
  | { started: true; plan: string; endsAt: string }
  | { started: false; reason: 'closed' | 'not_admin' | 'has_plan' | 'used' | 'unavailable' };

/**
 * Starts this person's free month on a vault they are an admin of (079). The
 * server decides: once per person, once per vault, only while the offer is
 * open. `unavailable` before 079, or when it could not be asked.
 */
export async function startLaunchTrial(familyId: string): Promise<LaunchTrialResult> {
  const { data, error } = await supabase.rpc('start_launch_trial', { p_family_id: familyId });
  if (error || !data || typeof data !== 'object') return { started: false, reason: 'unavailable' };
  const d = data as Record<string, unknown>;
  if (d.started === true) return { started: true, plan: String(d.plan ?? ''), endsAt: String(d.ends_at ?? '') };
  const reason = d.reason;
  return {
    started: false,
    reason: reason === 'closed' || reason === 'not_admin' || reason === 'has_plan' || reason === 'used' ? reason : 'unavailable',
  };
}

/**
 * The family's storage is full, in words the person can act on; or, with
 * `person`, the vault has room but this person on Free has added all they
 * may across their free vaults (060).
 */
export class StorageFullError extends Error {
  room: StorageRoom;

  constructor(room: StorageRoom & { removalAt?: string | null }, fileBytes: number, person?: PersonRoom) {
    super(person
      ? personStorageFullMessage(person, fileBytes, { business: room.business, forSale: plusForSale(), upsell: sellsInApp })
      : storageFullMessage(room, fileBytes, {
        price: localPlusPrices(),
        removalOn: room.removalAt ? longDate(new Date(room.removalAt)) : undefined,
        forSale: plusForSale(),
        upsell: sellsInApp,
      }));
    this.name = 'StorageFullError';
    this.room = room;
  }
}

export interface ExpiringDocument {
  id: string;
  fileName: string;
  /** Whose document it is: a person in the family tree (a member id before 031). */
  memberId: string | null;
  memberName: string | null;
  expiry: Date;
  /** Whole days from today; negative once it has run out. */
  daysLeft: number;
}

/**
 * Every document in the family with an expiry date on it, soonest first.
 * The date lives in each document's extracted details, which the list does
 * not carry, so this reads each document's details — fine for a family's
 * papers; a vault of thousands would want one query for it.
 */
export async function fetchExpiringDocuments(familyId: string): Promise<ExpiringDocument[]> {
  const docs = await fetchAllDocuments(familyId);
  const details = await mapLimit(docs, 6, (d) => fetchDocumentById(familyId, d.id).catch(() => null));
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const found: ExpiringDocument[] = [];
  for (const doc of details) {
    if (!doc) continue;
    const expiry = (doc.metadata ?? [])
      .filter((m) => m.key === 'expiry_date')
      .map((m) => parseDocumentDate(m.value))
      .find((d): d is Date => d !== null);
    if (!expiry) continue;
    found.push({
      id: doc.id,
      fileName: doc.file_name,
      memberId: doc.belongs_to_member,
      memberName: doc.member_name,
      expiry,
      daysLeft: Math.round((expiry.getTime() - today.getTime()) / 86_400_000),
    });
  }
  return found.sort((a, b) => a.expiry.getTime() - b.expiry.getTime());
}

/**
 * The expiry date read from one document, once ingest has extracted it, or
 * null. Upload uses it to offer Family Plus's reminders for that date (049).
 */
export async function fetchDocumentExpiry(familyId: string, documentId: string): Promise<Date | null> {
  const doc = await fetchDocumentById(familyId, documentId);
  return (doc?.metadata ?? [])
    .filter((m) => m.key === 'expiry_date')
    .map((m) => parseDocumentDate(m.value))
    .find((d): d is Date => d !== null) ?? null;
}

export type FeedbackTopic = 'problem' | 'idea' | 'question' | 'other';

/**
 * A message from Help & FAQ. public.feedback (027) takes the sender from the
 * session and lets nobody read it back, so this never asks for the row.
 */
export async function sendFeedback(message: string, topic: FeedbackTopic | null, appVersion: string, platform: string): Promise<void> {
  const { error } = await supabase.from('feedback').insert({
    topic,
    message: message.trim(),
    app_version: appVersion.slice(0, 40),
    platform: platform.slice(0, 20),
  });
  if (error) throw error;
}

/** A missing table or column: the migration a feature needs is not applied here. */
export function isMissingMigration(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  return !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST204'
    || /does not exist|could not find the table|schema cache/i.test(e.message ?? ''));
}

// ─── Saved chats (028) ───────────────────────────────────────────
//
// Ask › Save chat keeps a conversation in public.saved_chats. Only its owner
// can read it, and it is deleted with their membership of the family. Before
// 028 every call fails with a missing table: callers check
// isMissingMigration() and say saving is not switched on yet.

export interface SavedChatMessage {
  role: 'user' | 'ai';
  text: string;
  sources?: RagSearchResult['sources'];
}

export interface SavedChatSummary {
  id: string;
  title: string;
  updatedAt: string;
}

export interface SavedChat extends SavedChatSummary {
  messages: SavedChatMessage[];
}

// Well inside the table's 256 KB check. A very long chat keeps its newest turns.
const SAVED_CHAT_MAX_MESSAGES = 100;
const SAVED_CHAT_MAX_TEXT = 6000;

/** The first question, on one line: what the chat was about. */
export function savedChatTitle(messages: SavedChatMessage[]): string {
  const first = (messages.find((m) => m.role === 'user')?.text ?? '').replace(/\s+/g, ' ').trim();
  return (first.length > 80 ? `${first.slice(0, 79)}…` : first) || 'Saved chat';
}

function chatForStorage(messages: SavedChatMessage[]): SavedChatMessage[] {
  return messages
    .filter((m) => m.text.trim())
    .slice(-SAVED_CHAT_MAX_MESSAGES)
    .map((m) => ({
      role: m.role,
      text: m.text.slice(0, SAVED_CHAT_MAX_TEXT),
      ...(m.sources?.length
        ? {
            sources: m.sources.slice(0, 10).map(({ id, file_name, file_type, category_name, family_id, family_name }) => ({
              id, file_name, file_type, category_name, ...(family_id ? { family_id, family_name } : {}),
            })),
          }
        : {}),
    }));
}

const savedChats = () => supabase.from('saved_chats');

/** This person's saved chats about one family, most recently used first. */
export async function listSavedChats(familyId: string): Promise<SavedChatSummary[]> {
  const { data, error } = await savedChats()
    .select('id, title, updated_at')
    .eq('family_id', familyId)
    .order('updated_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at }));
}

export async function getSavedChat(id: string): Promise<SavedChat | null> {
  const { data, error } = await savedChats().select('id, title, messages, updated_at').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // A chat that quotes a locked vault (071) is sealed for its owner: opened here.
  if (isSealedChat(data.messages)) {
    const opened = await openChat<SavedChatMessage>(data.messages[0]);
    return { id: data.id, title: opened.title, updatedAt: data.updated_at, messages: opened.messages };
  }
  return {
    id: data.id,
    title: data.title,
    updatedAt: data.updated_at,
    // Written only by saveChat below, in this shape.
    messages: Array.isArray(data.messages) ? (data.messages as unknown as SavedChatMessage[]) : [],
  };
}

/**
 * A chat that does not fit in the family's storage (042: saved chats take
 * the family's storage too), in words the person can act on. `room` is where
 * the family stands, when that could be asked.
 */
export class ChatStorageFullError extends Error {
  room: FamilyPlanStatus | null;

  constructor(room: FamilyPlanStatus | null, serverMessage?: string) {
    super(room
      ? chatStorageFullMessage(room, { price: localPlusPrices(), forSale: plusForSale(), upsell: sellsInApp })
      : serverMessage ?? "No room to save this chat. Your family's storage is full.");
    this.name = 'ChatStorageFullError';
    this.room = room;
  }
}

/** What a chat adds to the family's storage, near enough: the server counts its JSON text. */
function chatBytes(messages: SavedChatMessage[]): number {
  return new TextEncoder().encode(JSON.stringify(messages)).length;
}

/**
 * Save a conversation: a new saved chat, or — given its id — the same one
 * brought up to date. Returns the id, which is new if the old chat had been
 * deleted meanwhile (from the list, or by leaving and rejoining the family).
 *
 * A new chat is checked against the family's storage first, so a full vault
 * says why without trying; the server refuses one that does not fit anyway
 * (HINT storage_full, 042), and a saved chat growing past the limit. Both
 * throw ChatStorageFullError.
 */
export async function saveChat(familyId: string, messages: SavedChatMessage[], id?: string | null): Promise<string> {
  const plain = chatForStorage(messages);
  let stored: unknown[] = plain;
  let title = savedChatTitle(plain);
  // A chat that quotes a locked vault (071) is sealed for its owner, its
  // title too; the vaults it quotes stay readable, for 069's rule.
  const quoted = [familyId, ...plain.flatMap((m) => (m.sources ?? []).map((s) => s.family_id).filter((x): x is string => !!x))];
  const locked = await lockedVaults().catch(() => new Set<string>());
  if (quoted.some((v) => locked.has(v))) {
    stored = await sealChat(title, plain, quoted);
    title = 'Locked chat';
  }
  const asJson = stored as unknown as Json;
  const refused = async (error: { hint?: string; message?: string }): Promise<never> => {
    if (error.hint !== 'storage_full') throw error;
    const [room] = await Promise.all([fetchStorageStatus(familyId).catch(() => null), fetchPaymentsStatus()]);
    throw new ChatStorageFullError(room, error.message);
  };
  if (id) {
    const { data, error } = await savedChats()
      .update({ title, messages: asJson, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id');
    if (error) return refused(error);
    if (data?.length) return id;
  }
  // Before 038 (no limits) or offline, the server alone decides.
  const room = await fetchStorageStatus(familyId).catch(() => null);
  if (room && room.usedBytes + chatBytes(stored as SavedChatMessage[]) > room.limitBytes) {
    await fetchPaymentsStatus();
    throw new ChatStorageFullError(room);
  }
  const { data, error } = await savedChats().insert({ family_id: familyId, title, messages: asJson }).select('id').single();
  if (error) return refused(error);
  return data.id;
}

export async function deleteSavedChat(id: string): Promise<void> {
  const { error } = await savedChats().delete().eq('id', id);
  if (error) throw error;
}

// ─── Deleting your account (029) ─────────────────────────────────
//
// The delete-account Edge Function does the work as the service role, for the
// person in the session and nobody else. Families nobody would be left to
// manage are deleted with the account; the others are left, and keep their
// documents. Nothing is kept afterwards.

export interface AccountDeletionFamily {
  familyId: string;
  name: string;
  role: string;
  otherMembers: number;
  documentCount: number;
  /** How many of the family's documents this person added. */
  yourDocuments: number;
  /** Deleted with the account, rather than left. */
  deleted: boolean;
  /** 'business' for a business (051). */
  kind: 'family' | 'business';
  /** A business whose last admin this person is: the account cannot go until it has another admin, or is deleted (051). */
  blocked: boolean;
}

/**
 * `unavailable` (the function or migration 029 is not on this server yet),
 * `blocked` (the last admin of a business, 051) or `error`, with a sentence
 * for the person.
 */
export class AccountDeletionError extends Error {
  status: 'unavailable' | 'blocked' | 'error';
  constructor(status: 'unavailable' | 'blocked' | 'error', message: string) {
    super(message);
    this.status = status;
  }
}

async function deleteAccountInvoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('delete-account', { body });
  if (!error) return data as T;
  const httpStatus = (error as { context?: Response })?.context?.status;
  const payload = (await readFunctionError(error)) as { status?: string; error?: string } | null;
  // The gateway's own 404 (not deployed here), or the database update missing.
  if ((httpStatus === 404 && !payload?.status) || payload?.status === 'needs_migration') {
    throw new AccountDeletionError('unavailable', payload?.error ?? "Deleting your account in the app isn't available yet.");
  }
  if (payload?.status === 'business_admin') {
    throw new AccountDeletionError('blocked', payload.error ?? "You're the last admin of a business. Make someone else an admin, or delete the business, first.");
  }
  throw new AccountDeletionError('error', payload?.error ?? error.message);
}

/** What deleting the signed-in account would do, family by family. Changes nothing. */
export async function previewAccountDeletion(): Promise<AccountDeletionFamily[]> {
  const { families } = await deleteAccountInvoke<{
    families: Array<{
      family_id: string; name: string; role: string; other_members: number;
      document_count: number; your_documents: number; deleted: boolean;
      kind?: string; blocked?: boolean;
    }>;
  }>({ action: 'preview' });
  return (families ?? []).map((f) => ({
    familyId: f.family_id,
    name: f.name,
    role: f.role,
    otherMembers: f.other_members,
    documentCount: f.document_count,
    yourDocuments: f.your_documents,
    deleted: f.deleted,
    kind: f.kind === 'business' ? 'business' : 'family',
    blocked: f.blocked === true,
  }));
}

/**
 * What deleting a vault would take: its documents, and who loses it. Any
 * admin may look; only its owner (its creator while an admin, else its
 * longest-standing admin, 057) may delete, and `ownerName` says who that is.
 */
export interface BusinessDeletion {
  familyId: string;
  name: string;
  otherMembers: string[];
  documentCount: number;
  canDelete: boolean;
  ownerName: string | null;
}

export async function previewBusinessDeletion(familyId: string): Promise<BusinessDeletion> {
  const { business } = await deleteAccountInvoke<{
    business: {
      family_id: string; name: string; other_members: string[]; document_count: number;
      can_delete?: boolean; owner_name?: string | null;
    };
  }>({ action: 'business_preview', family_id: familyId });
  return {
    familyId: business.family_id,
    name: await realVaultName(business.family_id, business.name),
    otherMembers: business.other_members ?? [],
    documentCount: business.document_count ?? 0,
    // A delete-account from before 057 says nothing: 051's functions decide.
    canDelete: business.can_delete !== false,
    ownerName: business.owner_name ?? null,
  };
}

/** Delete a business, its records and files, for everyone. The name must be typed. There is no undo. */
export async function deleteBusiness(familyId: string, typedName: string): Promise<{ filesDeleted: number }> {
  const result = await deleteAccountInvoke<{ files_deleted: number }>({
    action: 'delete_business',
    family_id: familyId,
    confirm_name: await nameTheServerKeeps(familyId, typedName),
  });
  return { filesDeleted: result.files_deleted ?? 0 };
}

/** A locked vault's real name, opened here, where the server says "Locked vault" (073). */
async function realVaultName(familyId: string, serverName: string): Promise<string> {
  if (serverName !== LOCKED_VAULT_NAME) return serverName;
  return (await lockedVaultName(familyId).catch(() => null)) ?? serverName;
}

/**
 * The name to send when deleting: in a locked vault the server only knows
 * "Locked vault", so the real name typed is checked here and that is sent.
 */
async function nameTheServerKeeps(familyId: string, typed: string): Promise<string> {
  if (!(await isLockedVault(familyId).catch(() => false))) return typed;
  const real = await lockedVaultName(familyId).catch(() => null);
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  return real && same(typed, real) ? LOCKED_VAULT_NAME : typed;
}

/** What deleting a family vault would take (057): the same as a business's. */
export type FamilyDeletion = BusinessDeletion;

export async function previewFamilyDeletion(familyId: string): Promise<FamilyDeletion> {
  const { family } = await deleteAccountInvoke<{
    family: {
      family_id: string; name: string; can_delete: boolean; owner_name: string | null;
      other_members: string[]; document_count: number;
    };
  }>({ action: 'family_preview', family_id: familyId });
  return {
    familyId: family.family_id,
    name: await realVaultName(family.family_id, family.name),
    canDelete: family.can_delete === true,
    ownerName: family.owner_name ?? null,
    otherMembers: family.other_members ?? [],
    documentCount: family.document_count ?? 0,
  };
}

/** Delete a family vault, its documents and files, for everyone in it. Its owner only; the name must be typed. */
export async function deleteFamilyVault(familyId: string, typedName: string): Promise<{ filesDeleted: number }> {
  const result = await deleteAccountInvoke<{ files_deleted: number }>({
    action: 'delete_family',
    family_id: familyId,
    confirm_name: await nameTheServerKeeps(familyId, typedName),
  });
  return { filesDeleted: result.files_deleted ?? 0 };
}

// ─── Making a family vault a business (054) ──────────────────────
//
// A small business may start in a family vault and move when it grows: an
// admin makes it a business vault, keeping every document, member and link.
// One way only. The server decides (business_vault_preview,
// make_business_vault, the caller from the session) and says why not in its
// own words: Family Plus still paid up, more than a free business keeps, a
// personal vault. Before 054 neither function exists, and the screen says
// the move isn't switched on yet.

export type BusinessVaultBlocker = 'personal_vault' | 'already_business' | 'plan_active' | 'storage_over' | 'missing'
  // 068: another admin than the owner; the creator's one free business taken.
  | 'not_owner' | 'business_limit';

export interface BusinessVaultPreview {
  allowed: boolean;
  reason: BusinessVaultBlocker | null;
  /** The server's words for why not; null when allowed. */
  message: string | null;
  documents: number;
  members: number;
  /** People a free business may have; above it nobody is removed, nobody new is invited. */
  freeMembers: number;
  /** What goes: emergency cards, people in the tree without an account, the tree's links. */
  cards: number;
  people: number;
  links: number;
}

export class BusinessVaultUnavailable extends Error {}

const missingFunction = (error: { code?: string; message?: string }) =>
  error.code === 'PGRST202' || error.code === '42883' || /could not find the function/i.test(error.message ?? '');

export async function previewBusinessVault(familyId: string): Promise<BusinessVaultPreview> {
  const { data, error } = await supabase.rpc('business_vault_preview', { p_family_id: familyId });
  if (error) {
    if (missingFunction(error)) throw new BusinessVaultUnavailable("Making a family vault a business isn't switched on yet.");
    throw error;
  }
  const r = (data ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0)) || 0;
  return {
    allowed: r.allowed === true,
    reason: (r.reason as BusinessVaultBlocker | null) ?? null,
    message: typeof r.message === 'string' ? r.message : null,
    documents: n(r.documents),
    members: n(r.members),
    freeMembers: n(r.free_members),
    cards: n(r.cards),
    people: n(r.people),
    links: n(r.links),
  };
}

/** Make the family vault a business vault. One way: there is no undo. */
export async function makeBusinessVault(familyId: string): Promise<void> {
  const { error } = await supabase.rpc('make_business_vault', { p_family_id: familyId });
  if (error) {
    if (missingFunction(error)) throw new BusinessVaultUnavailable("Making a family vault a business isn't switched on yet.");
    throw error;
  }
}

// ─── Business overview and notes (056) ───────────────────────────
//
// What a business's papers say, as far as its plan goes: counts on every
// plan, renewals and bills due on Business Plus, money in and out on Pro
// and Enterprise. The server decides what to send (business_overview); the
// app reads the dates and amounts as ingest stored them. Notes are each
// person's own (scratch_notes: RLS on the owner), and a reminder on one is
// for a paid plan, which the server keeps. Before 056 neither exists, and
// the screens say they aren't switched on yet.

export type OverviewTier = 'free' | 'plus' | 'pro';

export interface OverviewRenewal {
  documentId: string;
  fileName: string;
  category: string | null;
  expiry: Date;
}

export interface OverviewBill {
  documentId: string;
  fileName: string;
  category: string | null;
  /** Null when the due date could not be read. */
  due: Date | null;
  amount: number | null;
  invoiceNumber: string | null;
  /** A sales invoice: money owed to the business, not by it. */
  collect: boolean;
}

export interface BusinessOverview {
  tier: OverviewTier;
  counts: { renewals: number; expired: number; bills: number; invoices: number; documents: number };
  renewals: OverviewRenewal[] | null;
  bills: OverviewBill[] | null;
  money: MoneyRow[] | null;
}

export class FeatureUnavailable extends Error {}

export async function fetchBusinessOverview(familyId: string): Promise<BusinessOverview> {
  const { data, error } = await supabase.rpc('business_overview', { p_family_id: familyId });
  if (error) {
    if (missingFunction(error)) throw new FeatureUnavailable("The overview isn't switched on yet.");
    throw error;
  }
  type Raw = {
    tier?: string;
    counts?: Record<string, number>;
    renewals?: { document_id: string; file_name: string; category: string | null; expiry_date: string }[] | null;
    bills?: { document_id: string; file_name: string; category: string | null; due_date: string | null; total_amount: string | null; invoice_number: string | null }[] | null;
    money?: { kind: 'in' | 'out'; invoice_date: string | null; total_amount: string | null; created_at: string }[] | null;
  };
  let r = (data ?? {}) as Raw;
  // A locked business's dates and amounts are sealed: worked out here (073).
  if (await isLockedVault(familyId).catch(() => false)) {
    const tier = r.tier === 'pro' || r.tier === 'plus' ? r.tier : 'free';
    r = (await lockedOverview(familyId, tier, await fetchAllDocuments(familyId))) as Raw;
  }
  const n = (k: string) => Number(r.counts?.[k] ?? 0) || 0;
  return {
    tier: r.tier === 'pro' || r.tier === 'plus' ? r.tier : 'free',
    counts: { renewals: n('renewals'), expired: n('expired'), bills: n('bills'), invoices: n('invoices'), documents: n('documents') },
    renewals: r.renewals
      ? r.renewals
        .map((x) => ({ documentId: x.document_id, fileName: x.file_name, category: x.category, expiry: parseDocumentDate(x.expiry_date) }))
        .filter((x): x is OverviewRenewal => x.expiry !== null)
      : null,
    bills: r.bills
      ? r.bills.map((x) => ({
        documentId: x.document_id,
        fileName: x.file_name,
        category: x.category,
        due: x.due_date ? parseDocumentDate(x.due_date) : null,
        amount: parseAmount(x.total_amount),
        invoiceNumber: x.invoice_number,
        collect: x.category === 'Sales Invoices',
      }))
      : null,
    money: r.money
      ? r.money.map((x) => ({ kind: x.kind, date: readDate(x.invoice_date, new Date(x.created_at)), amount: parseAmount(x.total_amount) }))
      : null,
  };
}

/** Mark a bill paid (or not paid again): it leaves bills due. A paid plan's. */
export async function setBillPaid(familyId: string, documentId: string, paid = true): Promise<void> {
  const { error } = await supabase.rpc('set_bill_paid', { p_family_id: familyId, p_document_id: documentId, p_paid: paid });
  if (error) {
    if (missingFunction(error)) throw new FeatureUnavailable("Bills due aren't switched on yet.");
    throw error;
  }
}

export interface Note {
  id: string;
  body: string;
  /** "2026-10-21", or null. */
  remindOn: string | null;
  done: boolean;
  createdAt: string;
}

const NOTE_COLUMNS = 'id, body, remind_on, done, created_at';
type NoteRow = { id: string; body: string; remind_on: string | null; done: boolean; created_at: string };
const toNote = (r: NoteRow): Note => ({ id: r.id, body: r.body, remindOn: r.remind_on, done: r.done, createdAt: r.created_at });
const notesUnavailable = () => new FeatureUnavailable("Notes aren't switched on yet.");

/** A note's text sealed for a locked vault (073), else as it is. */
async function noteBodyFor(familyId: string, body: string): Promise<string> {
  if (!(await isLockedVault(familyId).catch(() => false))) return body;
  const clean = body.trim();
  if (!clean || clean.length > 2000) throw new Error('A note is 1 to 2,000 characters.');
  return sealNoteBody(familyId, clean);
}

async function openedNote(familyId: string, row: NoteRow): Promise<Note> {
  return { ...toNote(row), body: await openNoteBody(familyId, row.body) };
}

/** Your own notes in a business, open ones first. */
export async function fetchNotes(familyId: string): Promise<Note[]> {
  const { data, error } = await supabase
    .from('scratch_notes')
    .select(NOTE_COLUMNS)
    .eq('family_id', familyId)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) {
    if (isMissingMigration(error)) throw notesUnavailable();
    throw error;
  }
  return Promise.all(((data ?? []) as NoteRow[]).map((r) => openedNote(familyId, r)));
}

export async function addNote(familyId: string, body: string, remindOn: string | null): Promise<Note> {
  const { data, error } = await supabase
    .from('scratch_notes')
    .insert({ family_id: familyId, body: await noteBodyFor(familyId, body), remind_on: remindOn })
    .select(NOTE_COLUMNS)
    .single();
  if (error) {
    if (isMissingMigration(error)) throw notesUnavailable();
    throw error;
  }
  return openedNote(familyId, data as NoteRow);
}

export async function updateNote(id: string, patch: { body?: string; remind_on?: string | null; done?: boolean }): Promise<Note> {
  // The note's vault decides whether its text is sealed (073).
  const { data: owner } = await supabase.from('scratch_notes').select('family_id').eq('id', id).maybeSingle();
  const familyId = (owner as { family_id?: string } | null)?.family_id ?? '';
  const sealed = patch.body !== undefined && familyId ? { ...patch, body: await noteBodyFor(familyId, patch.body) } : patch;
  const { data, error } = await supabase.from('scratch_notes').update(sealed).eq('id', id).select(NOTE_COLUMNS).single();
  if (error) throw error;
  return familyId ? openedNote(familyId, data as NoteRow) : toNote(data as NoteRow);
}

export async function deleteNote(id: string): Promise<void> {
  const { error } = await supabase.from('scratch_notes').delete().eq('id', id);
  if (error) throw error;
}

/** Delete the signed-in account, as the preview described. There is no undo. */
export async function deleteAccount(): Promise<{ familiesDeleted: number; filesDeleted: number }> {
  const result = await deleteAccountInvoke<{ families_deleted: number; files_deleted: number }>({
    action: 'delete',
    confirm: 'DELETE',
  });
  return { familiesDeleted: result.families_deleted ?? 0, filesDeleted: result.files_deleted ?? 0 };
}

/**
 * Forget the session on this device only. After a deletion there is no
 * account for a server-side sign-out to find.
 */
export async function signOutThisDevice(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' });
}

// ─── Family tree (031) ───────────────────────────────────────────
//
// Everyone in a family, with or without a AskLocker account: a grandparent
// who will never sign in, a child too young to. public.family_people holds
// the people and public.family_links how they are related (parent, spouse,
// sibling) — never a label: "Mother" depends on who is looking, and is
// worked out by supabase/functions/_shared/kinship.ts. A member's own node
// is created with their membership and carries their member id, so
// documents already tagged to a member stay tagged to that person.
//
// Reads go through RLS (members of the family); writes go through RPCs that
// check the caller is an admin (or, for their own details, that person).
// Before 031 every call fails with a missing table or function: callers
// check isMissingMigration() and say the tree is not switched on yet.
//
// A person may have a nickname (045): the family's own name for them, the
// same for everyone, shown beside their relation and understood by Ask.
// Before 045 the column is not there, and the tree is read without it.

export interface FamilyPerson extends KinPerson {
  /** The account this person signs in with, if any. */
  userId: string | null;
}

export interface FamilyTree {
  people: FamilyPerson[];
  links: KinLink[];
  /** Whether this project keeps nicknames (045); before it, the form does not ask for one. */
  nicknames: boolean;
}

export type RelativeKind = 'parent' | 'child' | 'spouse' | 'sibling';

export interface PersonDetails {
  name: string;
  gender: Gender;
  /** YYYY-MM-DD, or null. */
  birthDate: string | null;
}

export async function fetchFamilyTree(familyId: string): Promise<FamilyTree> {
  const [withNicknames, links] = await Promise.all([
    supabase.from('family_people').select('id, display_name, gender, birth_date, user_id, nickname').eq('family_id', familyId).order('created_at'),
    supabase.from('family_links').select('from_person, to_person, kind').eq('family_id', familyId),
  ]);
  // Before 045 there is no nickname column, and naming it fails the whole
  // select: read the tree without it rather than not at all.
  const nicknames = !(withNicknames.error && (withNicknames.error.code === '42703' || /nickname/.test(withNicknames.error.message)));
  const people = nicknames
    ? withNicknames
    : await supabase.from('family_people').select('id, display_name, gender, birth_date, user_id').eq('family_id', familyId).order('created_at');
  if (people.error) throw people.error;
  if (links.error) throw links.error;
  const tree: FamilyTree = {
    people: ((people.data ?? []) as Array<{
      id: string; display_name: string; gender: string | null; birth_date: string | null; user_id: string | null; nickname?: string | null;
    }>).map((p) => ({
      id: p.id,
      name: p.display_name,
      gender: p.gender === 'female' || p.gender === 'male' ? p.gender : null,
      birthDate: p.birth_date ?? null,
      userId: p.user_id ?? null,
      nickname: p.nickname ?? null,
    })),
    links: (links.data ?? []).map((l) => ({ from: l.from_person, to: l.to_person, kind: l.kind as KinLink['kind'] })),
    nicknames,
  };
  // A locked vault's people and links are sealed: opened here (073).
  if (!(await isLockedVault(familyId).catch(() => false))) return tree;
  const opened = await openLockedTree(familyId, tree.people, tree.links);
  return { ...tree, ...opened, nicknames: true };
}

/** Which vault a person is in, and whether it is locked. */
async function personVault(personId: string): Promise<{ familyId: string; locked: boolean } | null> {
  const { data } = await supabase.from('family_people').select('family_id').eq('id', personId).maybeSingle();
  const familyId = (data as { family_id?: string } | null)?.family_id;
  if (!familyId) return null;
  return { familyId, locked: await isLockedVault(familyId).catch(() => false) };
}

/** 031's checks on a person's details (tree_check_details), for a locked vault, where the phone keeps them. */
function checkPersonDetails(details: PersonDetails): void {
  const name = details.name.trim();
  if (!name) throw new Error('Please enter a name.');
  if (name.length > 80) throw new Error('That name is too long (80 characters at most).');
  if (details.birthDate) {
    if (details.birthDate > new Date().toISOString().slice(0, 10)) throw new Error('That date of birth is in the future.');
    if (details.birthDate < '1850-01-01') throw new Error('That date of birth is too far in the past.');
  }
}

/**
 * Add someone to the tree, already connected: "the new person is the
 * <relation> of <relative>". A child can have both parents at once
 * (`otherParentId`). Admins only; the database checks.
 */
export async function addFamilyPerson(
  familyId: string,
  details: PersonDetails,
  relation?: { kind: RelativeKind; relativeId: string; otherParentId?: string | null },
): Promise<string> {
  if (await isLockedVault(familyId).catch(() => false)) {
    // A locked vault (073): the tree's rules are kept here, and the server keeps who may write.
    checkPersonDetails(details);
    const tree = await fetchFamilyTree(familyId);
    const ids = tree.people.map((p) => p.id);
    if (relation) connectInTree(tree.links, [...ids, 'new'], 'new', relation.kind, relation.relativeId, relation.otherParentId);
    const id = await addSealedPerson(familyId, {
      name: details.name.trim(), gender: details.gender ?? null, birthDate: details.birthDate ?? null, nickname: null,
    });
    if (relation) {
      await sealTreeLinks(familyId, connectInTree(tree.links, [...ids, id], id, relation.kind, relation.relativeId, relation.otherParentId));
    }
    return id;
  }
  // Left out rather than sent as null: each has a NULL default.
  const { data, error } = await supabase.rpc('add_family_person', {
    p_family_id: familyId,
    p_display_name: details.name.trim(),
    p_gender: details.gender ?? undefined,
    p_birth_date: details.birthDate ?? undefined,
    p_relation: relation?.kind,
    p_relative: relation?.relativeId,
    p_other_parent: relation?.otherParentId ?? undefined,
  });
  if (error) throw error;
  return data;
}

/**
 * Connect someone already in the tree: `personId` is the <kind> of
 * `relativeId` (and, for a child, of `otherParentId` too). Admins only.
 */
export async function linkFamilyPeople(
  familyId: string,
  personId: string,
  kind: RelativeKind,
  relativeId: string,
  otherParentId?: string | null,
): Promise<void> {
  if (await isLockedVault(familyId).catch(() => false)) {
    const tree = await fetchFamilyTree(familyId);
    const ids = tree.people.map((p) => p.id);
    if (!ids.includes(personId)) throw new Error("That person is not in this family's tree.");
    await sealTreeLinks(familyId, connectInTree(tree.links, ids, personId, kind, relativeId, otherParentId));
    return;
  }
  const { error } = await supabase.rpc('link_family_people', {
    p_family_id: familyId,
    p_person: personId,
    p_relation: kind,
    p_relative: relativeId,
    p_other_parent: otherParentId ?? undefined,
  });
  if (error) throw error;
}

/** Name, gender, birth date. An admin, or the person themselves. */
export async function updateFamilyPerson(personId: string, details: PersonDetails): Promise<void> {
  const vault = await personVault(personId);
  if (vault?.locked) {
    checkPersonDetails(details);
    const current = (await fetchFamilyTree(vault.familyId)).people.find((p) => p.id === personId);
    await sealPerson(vault.familyId, personId, {
      name: details.name.trim(), gender: details.gender ?? null, birthDate: details.birthDate ?? null, nickname: current?.nickname ?? null,
    });
    return;
  }
  // A gender or birth date left out is cleared: the function's defaults are NULL.
  const { error } = await supabase.rpc('update_family_person', {
    p_person_id: personId,
    p_display_name: details.name.trim(),
    p_gender: details.gender ?? undefined,
    p_birth_date: details.birthDate ?? undefined,
  });
  if (error) throw error;
}

/**
 * The family's nickname for someone ("Pinky"), or none (blank). An admin, or
 * the person themselves; the database checks (045).
 */
export async function setFamilyPersonNickname(personId: string, nickname: string): Promise<void> {
  const vault = await personVault(personId);
  if (vault?.locked) {
    const clean = nickname.trim();
    if (clean.length > 40) throw new Error('That nickname is too long (40 characters at most).');
    const current = (await fetchFamilyTree(vault.familyId)).people.find((p) => p.id === personId);
    if (!current) throw new Error("That person is not in this family's tree.");
    await sealPerson(vault.familyId, personId, {
      name: current.name, gender: current.gender, birthDate: current.birthDate ?? null, nickname: clean || null,
    });
    return;
  }
  const { error } = await supabase.rpc('set_family_person_nickname', { p_person_id: personId, p_nickname: nickname.trim() });
  if (error) {
    if (String(error.code) === 'PGRST202') throw new Error("Nicknames aren't available yet.");
    throw error;
  }
}

/**
 * Take someone out of the tree, with their links. Their documents stay in
 * the family, no longer marked as theirs. Someone with an account is taken
 * out by removing them from the family instead. Admins only.
 */
export async function removeFamilyPerson(personId: string): Promise<void> {
  const vault = await personVault(personId);
  const { error } = await supabase.rpc('remove_family_person', { p_person_id: personId });
  if (error) throw error;
  if (vault?.locked) {
    // Their sealed details went with them (073); their links go from the sealed list.
    const tree = await fetchFamilyTree(vault.familyId).catch(() => null);
    if (tree) await sealTreeLinks(vault.familyId, linksAmong(tree.links, tree.people.map((p) => p.id))).catch(() => undefined);
  }
}

// ─── Emergency cards (032) ───────────────────────────────────────
//
// One card per person in the tree: blood group, allergies, conditions,
// medicines, the family doctor, health insurance, people to call. Every
// member reads every card (RLS); save_emergency_card() writes, for an admin
// or the person themselves, and an empty card is deleted. A person's card
// goes with their membership when they leave the family. Before 032 every
// call fails with a missing table or function: callers check
// isMissingMigration() and say cards are not switched on yet.

function toEmergencyCard(row: Tables<'family_emergency_cards'>): EmergencyCard {
  const contacts = Array.isArray(row.contacts) ? (row.contacts as unknown[]) : [];
  return {
    personId: row.person_id,
    bloodGroup: isBloodGroup(row.blood_group) ? row.blood_group : null,
    allergies: row.allergies,
    conditions: row.conditions,
    medicines: row.medicines,
    doctorName: row.doctor_name,
    doctorPhone: row.doctor_phone,
    insurer: row.insurer,
    policyNumber: row.policy_number,
    contacts: contacts
      .map((c) => (c ?? {}) as Partial<Record<keyof EmergencyContact, unknown>>)
      .filter((c) => typeof c.name === 'string' && typeof c.phone === 'string')
      .map((c) => ({ name: c.name as string, relation: typeof c.relation === 'string' ? c.relation : null, phone: c.phone as string })),
    notes: row.notes,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

/** A locked vault's sealed cards (073), as rows toEmergencyCard() reads. */
async function sealedCardRows(familyId: string): Promise<Tables<'family_emergency_cards'>[]> {
  if (!(await isLockedVault(familyId).catch(() => false))) return [];
  const cards = await lockedCards(familyId).catch(() => new Map<string, SealedCard>());
  return [...cards].map(([personId, card]) => ({
    ...(card as object), person_id: personId, family_id: familyId, updated_by: null, updated_at: '',
  }) as unknown as Tables<'family_emergency_cards'>);
}

/** Every card in the family. People without one are simply not in the list. */
export async function fetchEmergencyCards(familyId: string): Promise<EmergencyCard[]> {
  const { data, error } = await supabase.from('family_emergency_cards').select('*').eq('family_id', familyId);
  if (error) throw error;
  const sealed = await sealedCardRows(familyId);
  const readable = (data ?? []).filter((r) => !sealed.some((s) => s.person_id === r.person_id));
  return [...sealed, ...readable].map(toEmergencyCard);
}

/** One person's card, or null when they have none yet. */
export async function fetchEmergencyCard(familyId: string, personId: string): Promise<EmergencyCard | null> {
  const { data, error } = await supabase
    .from('family_emergency_cards')
    .select('*')
    .eq('family_id', familyId)
    .eq('person_id', personId)
    .maybeSingle();
  if (error) throw error;
  const sealed = (await sealedCardRows(familyId)).find((r) => r.person_id === personId);
  if (sealed) return toEmergencyCard(sealed);
  return data ? toEmergencyCard(data) : null;
}

/**
 * Save the whole card: fields left blank are cleared, and a card with
 * nothing on it is deleted. An admin, or the person themselves; the
 * database checks, and its messages are written to be shown as they are.
 */
export async function saveEmergencyCard(personId: string, card: EmergencyCardInput): Promise<void> {
  const payload = {
    blood_group: card.bloodGroup,
    allergies: card.allergies,
    conditions: card.conditions,
    medicines: card.medicines,
    doctor_name: card.doctorName,
    doctor_phone: card.doctorPhone,
    insurer: card.insurer,
    policy_number: card.policyNumber,
    contacts: card.contacts.map((c) => ({ name: c.name, relation: c.relation, phone: c.phone })),
    notes: card.notes,
  };
  const vault = await personVault(personId);
  if (vault?.locked) {
    // A locked vault (073): sealed here; a card with nothing on it goes, as save_emergency_card() does.
    const filled = Object.entries(payload).some(([k, v]) => (k === 'contacts' ? (v as unknown[]).length > 0 : typeof v === 'string' && v.trim() !== ''));
    await sealCard(vault.familyId, personId, filled ? (payload as unknown as SealedCard) : null);
    return;
  }
  const { error } = await supabase.rpc('save_emergency_card', {
    p_person_id: personId,
    p_card: payload as unknown as Json,
  });
  if (error) throw error;
}

/** The documents marked as one person's, newest first. */
export async function fetchPersonDocuments(familyId: string, personId: string): Promise<FamilyDocumentRow[]> {
  const docs = await fetchAllDocuments(familyId);
  return docs.filter((d) => d.belongs_to_member === personId);
}

// ─── The agreement (062) ─────────────────────────────────────────
//
// What everyone agrees to before using AskLocker, in plain words
// (_shared/agreement.ts; the screen is components/agreement-screen.tsx). The
// database records who agreed to which version and when, by its own clock,
// only through record_agreement() (the caller from auth.uid()). Before 062,
// or before the migration that adds a new version, there is nowhere to
// record it, and the screen keeps it on the device until there is.

export type AgreementCheck = 'agreed' | 'not_agreed' | 'unavailable';

/** Has this person agreed to this version, as the database knows? */
export async function fetchAgreement(userId: string, version: string): Promise<AgreementCheck> {
  const { data, error } = await supabase
    .from('user_agreements')
    .select('agreed_at')
    .eq('user_id', userId)
    .eq('version', version)
    .maybeSingle();
  if (error) {
    if (isMissingMigration(error)) return 'unavailable';
    throw error;
  }
  return data ? 'agreed' : 'not_agreed';
}

/** Records the signed-in person's agreement. When they first agreed, or null where it cannot be recorded yet. */
export async function recordAgreement(version: string, platform: string, appBuild: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('record_agreement', {
    p_version: version,
    p_platform: platform,
    p_app_build: appBuild,
  });
  if (error) {
    if (missingFunction(error) || error.hint === 'unknown_version') return null;
    throw error;
  }
  return data;
}

// ─── Encryption keys (070) ───────────────────────────────────────
//
// End-to-end encryption, Phase 1 (docs/end-to-end-encryption.md). The
// server keeps each person's PUBLIC keys and their keys locked with their
// Recovery Key, which it cannot open. Making, locking and unlocking happen
// on the device (src/lib/vault-keys.web.ts); these only carry the results.
// Test builds only, while nothing is encrypted.

export interface MyIdentity {
  encryptPublic: string;
  signPublic: string;
  fingerprint: string;
  /** The keys locked with the backup (Recovery) Key ("r1.…"), or null when none was saved (071). Only its owner gets it. */
  backup: string | null;
  keyVersion: number;
  createdAt: string;
  updatedAt: string;
}

/** The signed-in person's keys; null when not set up; 'unavailable' before 070. */
export async function fetchMyIdentity(): Promise<MyIdentity | null | 'unavailable'> {
  const { data, error } = await supabase.rpc('my_identity');
  if (error) {
    if (missingFunction(error)) return 'unavailable';
    throw error;
  }
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return null;
  return {
    encryptPublic: row.encrypt_public,
    signPublic: row.sign_public,
    fingerprint: row.fingerprint,
    backup: row.backup,
    keyVersion: row.key_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Saves new keys' public parts and their locked backup to the account. */
export async function registerMyIdentity(encryptPublic: string, signPublic: string, fingerprint: string, backup: string | null): Promise<void> {
  const { error } = await supabase.rpc('register_my_identity', {
    p_encrypt_public: encryptPublic,
    p_sign_public: signPublic,
    p_fingerprint: fingerprint,
    p_backup: backup,
  });
  if (error) throw error;
}

/** The same keys, locked again with a new Recovery Key. */
export async function updateMyIdentityBackup(backup: string): Promise<void> {
  const { error } = await supabase.rpc('update_my_identity_backup', { p_backup: backup });
  if (error) throw error;
}

/** Test builds only: forgets the account's keys. */
export async function deleteMyIdentity(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_identity');
  if (error) throw error;
}
