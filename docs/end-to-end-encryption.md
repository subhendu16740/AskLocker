# End-to-end encryption — the plan

**Status: Phases 0 to 4 are built, in test builds only, vault by vault
(Phase 3 on 8 November 2026, with our own review's fixes, 074; keys that
follow the Google account, and a vault's key handed over with the
invitation, on 12 December 2026, 078); nothing on asklocker.com is
locked.** Until
the outside review (Phase 5) is done, every screen, the privacy policy and
the agreement keep saying documents are **not** end-to-end encrypted, and
the marketing videos stay unpublished (CLAUDE.md, "Never promise more
privacy than AskLocker gives").

The goal, in the owner's words (3 November 2026): nobody in the middle,
inside AskLocker or outside it, can open a family's documents or
emergency cards. Only the people in the vault can.

---

## What it will mean

**After it ships, nobody at AskLocker can open:**

- documents, their names, the text read from them and their passages
- the details found in them (expiry dates, ID numbers, amounts)
- vault names, the family tree, nicknames and emergency cards
- saved chats and notes
- the search index (vectors and keywords), which says what a document is
  about as surely as its text does

**AskLocker can still see** what it needs to run the service, and nothing
else:

- accounts: the email someone signs in with, and who is in which vault,
  as what role
- counts, sizes and times: how many documents, how big, when added, by whom
- each document's **built-in category** (Passport, PAN Card…), never a
  family's own category name. The owner's one exception (3 November 2026):
  counted across everyone for marketing, never per family
  (`supabase/queries/document-categories.sql` already works this way)
- plans, payments and the counts that keep limits (questions, uploads)

**One thing passes through:** to answer a question, the phone sends the
few passages it needs, and the question, to the AI service (Claude or
Groq) through AskLocker's server, which passes them on and keeps nothing.
That is a promise about how the server is written, not something the
encryption guarantees, so the words say exactly that. Without it nothing
could answer a question. (Stronger options exist, like Apple's Private
Cloud Compute and WhatsApp's Private Processing; neither is available to
an app this size today.)

---

## How it works

Standard pieces only, all WebCrypto, nothing home-made
(`supabase/functions/_shared/vault-crypto.ts`):

| Piece | What it is |
|---|---|
| Sealing | AES-256-GCM, a fresh random 96-bit nonce every time, and a context string as associated data |
| Locking a key for a person | ECDH P-256 with a fresh ephemeral key, then HKDF-SHA-256 |
| Signatures | ECDSA P-256 with SHA-256 |
| Backup key (the Recovery Key) | 128 random bits, 28 characters in 7 groups of 4 (Crockford base32, the last two a checksum) |
| A key from the phone's lock | WebAuthn PRF, through HKDF-SHA-256 |

**Layers** (envelope encryption, as in Google Workspace's client-side
encryption, Proton Drive and Apple's Advanced Data Protection):

```
file key (one per document)   seals the file, its name, its passages, its details
   ↑ locked by
vault key (one per vault)     also seals the vault's name, tree, cards, chats, notes
   ↑ locked for each member
member's identity key         kept on their devices
   ↑ brought to a new device by
the phone's lock (a passkey), another signed-in device, or the backup key
```

**Every sealed item is bound to its place.** The context names the vault,
the document and the kind of data (`asklocker/v1/document/passages/<vault>/<document>`),
so a server cannot move a file into another document or vault, swap two
files, or pass passages off as a name, without the phone refusing it. A
vault key locked for Asha opens only as Asha's, in that vault, at that
key version; her Recovery Key backup opens only as hers.

**Formats** (each starts with its version, so a later change can be told
apart): sealed text `e1.…`, a sealed file starts with the bytes `AL 01`,
a vault key locked for a member `g1.…`, an identity backup `r1.…`,
anything locked for one public key `l1.…`.

**Keys stay on devices.** A device keeps its identity in IndexedDB as a
key the browser will not hand out (`deviceCopy()`), and asks the browser
to keep its storage for good (`navigator.storage.persist()`). No Edge
Function imports `vault-crypto.ts`; the self-test fails if one does.

---

## Decisions

The owner's, 3 and 4 November 2026.

- **The goal is the owner's, not a word:** only the people in a vault can
  read its documents. The AI service reads the passages an answer is
  written from; nobody at AskLocker reads anything.
- **Nobody is asked to remember anything.** The phone's own lock
  (fingerprint, face, PIN or pattern) is the everyday way back; a backup key
  is offered once and can be skipped (4 November: "we cannot put the user
  to enable or memorize so many things").
- **Joining is automatic.** An admin invites, the person says yes, and they
  are in. Since 078 the vault's key is handed over with the invitation,
  so it opens the moment they accept.
- **Nobody keeps track of a key, and everything comes back** (12 December
  2026): "anyone who logs in with the account gets the key automatically,
  no key management". The login alone cannot be the key, since the server
  checks it and could then open the vault itself; so the key follows the
  person's Google account instead, in two parts (078, below). The phone's
  lock and the backup key stay only for where Google cannot be asked.
- **Every vault locked by default is the aim** (12 December 2026), once
  the Android app opens locked vaults, reminders are scheduled by the
  phone and the outside review is done. Until then locking stays vault by
  vault, in test builds.
- **Nothing readable but the categories**: each document's built-in
  category is counted across everyone for marketing, never per family.
- **Reminders are worked out in the app** (option A).
- **Gmail import moves onto the phone** (4 November), so it keeps working.
- **It is turned on vault by vault**, by the vault's owner, in test builds
  only, on a project that allows it (`e2e_config.locking_allowed`, false on
  PROD). A vault that is not locked works exactly as before.

---

## The design, as built

### A person's keys

1. **Made on the device, without a screen.** At the first sign-in with
   Google (test builds, since 13 December 2026; see 3 below), the app makes
   their identity: an ECDH key (others lock vault
   keys for it) and an ECDSA key (they sign with it). The public halves
   and their fingerprint go to `user_keys` (070).
2. **Kept on the device** in IndexedDB (`asklocker-keys`): the identity
   itself as keys the browser will not hand out, for every day, and a copy
   sealed with a device key the browser will not hand out either, so this
   device can lock the identity for a new phone, a passkey or a new backup
   key. That copy opens with the device key beside it, so a script running
   in AskLocker's page could read the keys out, not only use them; what
   stops that is the page sending no such script (see "Limits that stay
   true"). **They go at every sign-out** when they are kept in the
   Google account (13 December 2026), since the next Google sign-in brings
   them back, so a shared computer keeps nothing and there is no switch.
   Keys kept only on devices go at sign-out where the person asked
   (Encryption keys › "Shared computer", 074).
3. **Back on a new device: their Google account** (078, the owner's ask,
   12 December 2026: nobody keeps track of a key, and nothing is lost with
   a phone). One tap on **Continue with Google**, which nearly everyone
   uses and which is all a new phone needs:
   - The identity is sealed with a key made of **two parts**, 32 random
     bytes each, through HKDF (`keyFromAccountParts`). One part is kept in
     the person's **own Google account**: one small file in Google
     Drive's hidden app folder (`drive.appdata`, a permission for this
     app's own files there and nothing else of their Drive;
     `src/lib/google-key-drive.ts`). The other part, and the sealed
     identity, are kept by AskLocker (`account_key_unlocks`, its owner's
     row only).
   - **Neither part alone opens anything.** Google holds one part and
     none of the documents; AskLocker holds the other part and never gets
     Google's: the browser reads the file straight from Google, with a
     permission Google gives the page for an hour (Google Identity
     Services' token client, `src/lib/google-key.web.ts`), which is kept
     in the page's memory, never stored and never sent to AskLocker's
     servers. No lasting permission is ever asked for (no offline access,
     no refresh token): with one, the server could fetch the part itself.
   - The page checks the permission is for the same Google account
     AskLocker is signed in with, so a key never lands in someone else's
     Drive.
   - **It happens at sign-in** (13 December 2026, the owner's ask). The
     login's Continue with Google sends the page to Google, asking in one
     step for who the person is and for the hidden folder
     (`src/lib/google-return.web.ts`). Google asks once, at sign-up; on
     every later sign-in it answers at once. Its answer comes back after
     the `#` of `/keys`, which no server sees, and is taken out of the
     address before anything else reads it; the ID token signs the person
     in (Supabase checks it, as for Google's own button), and the Drive
     permission, kept in the page's memory, sets up the keys at sign-up or
     brings them to a new device. Nothing to tap. Not Supabase's redirect
     sign-in with an extra scope: its server would then hold the
     permission, and both parts.
   - Where there was no Google sign-in (fingerprint sign-in, the test
     form), Home and Settings offer **Continue with Google**, a tap that
     opens Google's small window (browsers open one only from a tap).
   - **Lost every device:** sign in with Google on a new one, tap
     Continue, and every vault is back, the personal vault included. The
     key is lost only with the Google account itself, and then nobody
     could sign in to AskLocker either; Google's own account recovery is
     the way back.
   - Home offers it (`locked-vault-notices.tsx`); Settings › Security ›
     Encryption keys shows it first, with the older ways behind "Other
     ways".
4. **Where Google cannot be asked** (an address Google was not told about,
   a work or school account with Drive switched off, a test account with
   a password), three older ways, any one enough:
   - **The phone's lock** (a passkey that gives a key, WebAuthn PRF). Made
     with one fingerprint or PIN; Google Password Manager and iCloud
     Keychain carry it to the person's other phones. Its output never
     leaves the device; HKDF of it seals the identity (`key_unlocks`, 071).
     The passkey is AskLocker's own, named "AskLocker documents key", not
     the one fingerprint sign-in uses.
   - **Approving from a device already signed in.** The new device makes a
     one-time key pair and a random value, and sends the key with the
     value hidden (its hash). The signed-in device answers, without a tap,
     with a random value of its own, which it keeps; only then does the
     new device show its value. Both show six digits from the key and both
     values; the identity is locked for that key once the person taps
     Approve (`key_device_requests`, 071; the two values, 074). A server
     in the middle must commit to its own key before it sees the signed-in
     device's value, and give the new device a value before it sees the
     new device's, so its codes match by one chance in a million. (A code
     from the key alone, as in 071, could be matched by trying keys: half a
     minute on one computer.)
   - **The backup key**, offered once with Save (copy, download, print) or
     Skip (`user_keys.backup`, optional since 071).
5. **Lost every way back** (the Google account's part deleted, every
   device, the passkey and the backup key): the person makes new keys (`replace_my_identity`, 071). Every family
   vault comes back once one of its admins approves "Asha set up a new
   phone"; their personal vault does not.

### A vault's key

- **One per vault and key version** (`vault_keys`), locked for each member
  with their public key (`vault_key_grants`, `g1.…`). Members read only
  their own grants.
- **Each version is signed by whoever made it** (074): with a commitment
  to the key (an HMAC under it, `kc1.…`) and their public keys, kept in
  `vault_keys`. A member's app takes a version only when the key it opens
  matches that commitment and the signature is good, from keys it trusts
  for its maker. So a grant of some other key, planted by another member
  or made up by a server, is caught, and thrown away
  (`discard_my_vault_grant`) for an honest one; an admin's grant replaces
  anyone else's.
- **Locking a vault** (`lock_vault`, the owner): version 1, locked for the
  owner, then for every member as their apps meet it.
- **Whose keys a device trusts** (074): each device remembers the key ID
  (fingerprint, worked out on the device, never taken from the server) it
  first saw for each person. After that it takes a different one only when
  an admin it trusts let that person in (a signed `member-key` record), or
  when the person at the device compares key IDs and taps "It matches".
  The key ID is on everyone's Encryption keys screen, five groups of four.
- **Joining needs only the invitation and a yes** (078). When an admin
  invites someone who has keys, the admin's app locks every version of the
  vault's key for them at once (`grant_invite_key`), and again whenever an
  admin's app opens the vault while the invitation waits. Those copies
  wait in `vault_invite_grants`, which no client reads; when the person
  accepts, a trigger makes them their `vault_key_grants`, so the vault
  opens the moment they join. Declined or withdrawn, they are deleted. To
  lock the key, an admin's app is told the invited account's id and public
  keys (`vault_invite_key_status`, admins of a locked vault only). The
  admin's device trusts those keys as it does any first-seen keys (see
  "Limits that stay true"); someone who was in the vault before with
  other keys is not handed a key this way.
- **And as a fallback, as before:** whenever a member's app opens a locked
  vault it locks the key for any member who has none (`grant_vault_key`),
  when it trusts their keys. No tap. This covers someone invited before
  they had keys, or from the phone app. Someone whose keys **changed** is locked for only by
  an admin, after comparing key IDs and "Let them in" (`needs_approval`,
  and each device's own memory): so a server cannot slip its own key in
  as a member's new phone, even by saying nothing changed. An admin whose
  own keys were not let back in cannot make a new version either.
- **Leaving or being removed:** the vault is marked for a new version
  (`locked_vaults.rotate_needed`, 074), and each admin's app also
  remembers who was in it. The next admin app to open it makes the next
  version and locks it for everyone left; everything new is sealed with the
  newest version, which the server checks (074), and a device never takes
  a version older than the newest it has seen. What someone already
  opened, they keep.

### A locked document

The phone does what the server used to:

1. **Reads it**: photos with Tesseract (as Upload always has), PDFs with
   PDF.js in the browser (`_shared/pdf-layout.ts`, the same layout rules
   as the server's), scanned PDF pages drawn and read with Tesseract,
   spreadsheets as since 061.
2. **Splits it** (`_shared/chunking.ts`), **finds its details**
   (`_shared/metadata.ts`: expiry dates, ID numbers, amounts) and **makes
   its search vectors** on the phone (gte-small with transformers.js, the
   model the lab measured; 8-bit vectors, 384 bytes each).
3. **Seals it** with a new file key: the file (with its name and type in a
   sealed header, so whoever opens it knows what it is), its details
   (`name`, the details found, its own category name), and its passages
   with their vectors. The file key is locked with the vault key.
4. **Saves it**: the sealed file to Storage (`<vault>/<id>.al`, so no
   server reader takes it for a PDF), then `insert_sealed_document` (071),
   which keeps every check `insert_family_document` makes (the folder, the
   file, the day's limit) and stores the sealed parts in `sealed_documents`.
   The row says "Locked document"; its status is `sealed`, which no server
   reader touches (`start_document_read`, `rag_documents_to_ingest`, 071).

Lists, the viewer, downloads, the person's page and Reminders open the
names and details on the phone. Deleting is as before; the sealed row
goes too (`sealed_documents_sweep`).

### Search and Ask

- The phone fetches the vault's sealed passages once a visit, opens them
  and keeps them in memory.
- A question: the phone makes its vector (about 20 ms), ranks passages 0.7
  by meaning and 0.3 by words, at most 4 from a document, and sends the
  best 15 with the question to rag-search (`client_passages`). rag-search
  checks the asker is in each vault, judges and answers from them with the
  documents it found itself in vaults that are not locked, counts the
  question as before, and keeps nothing.

### Share links

The link carries what opens the file after `#`, which browsers never send:
`/s#<secret>~<vault>~<document>~<file key>`. The page sends the secret to
`share` as before, downloads the sealed file and opens it in the browser.

### Reminders

The app reads expiry dates from the details it opened (Reminders, Home).
The server cannot know them, so it sends no expiry reminder for a locked
document.

### Saved chats

A chat that holds an answer from a locked vault is sealed for its owner
before it is saved, with a key only they can work out (ECDH of their own
key pair, 074), so nobody else can open it or make one that opens as theirs. The vaults its
sources came from stay readable, so 069's rule (a chat goes when its owner
leaves a vault it quotes) still holds.

### Moving a vault's older documents

After locking, each member's app moves the older documents they added
(the owner's at once, "Locking your documents… 12 of 30"; everyone else's
from Home's "Lock them now"): in a family nobody else locks them, admins
included, as nobody else deletes them (047; in a business an admin may,
051). It downloads each, takes its text from the server (it
was readable anyway), splits it, makes vectors, seals it, uploads the
sealed file and calls `seal_existing_document` (071), which points the row
at the sealed file, deletes the readable text, passages, details and
expiry alerts, and turns off the document's share links. The app then
deletes the readable file. Supabase's backups keep old copies up to 7 days.

### Gmail import

For a locked vault, import runs in the browser: Google gives the page a
Gmail permission for an hour (Google Identity Services), the page searches
Gmail with the same rules (`_shared/gmail-rules.ts`), and each ticked
attachment is read, sealed and saved like an upload. The server's
`gmail-import` refuses a locked vault. Needs `EXPO_PUBLIC_GMAIL_CLIENT_ID`
(the Gmail project's client id) and the page's address in that client's
Authorized JavaScript origins.

### A vault's name, family tree, emergency cards and notes (Phase 3, 073)

Each is sealed with the vault key, bound to its place
(`asklocker/v1/<kind>/<vault>/<record>`), and kept in `sealed_vault_items`:
the vault's name, its tree links (one record), each person's details (name,
gender, date of birth, nickname) and each person's emergency card. The
server keeps "Locked vault" and "Person" in their place, and the vault's
own notifications stop saying its old name. Notes stay in `scratch_notes`,
their text sealed with their owner's own key, not the vault's
(`n2.<id>.<sealed>`, 074), so nobody else in the vault can open one; a
reminder on one says "A note reminder".

- **Each record is signed by whoever wrote it** (074), inside the seal:
  who, with their public keys, when, and the record. A member's app takes
  it only from someone who may write it (an admin; for a person or a card,
  the person themselves), from keys it trusts, and never older than the
  newest copy of it this device has seen. A document's details carry whose
  it is and its own category too; the row keeps a built-in category only.

- **Who may write is still the server's** (`seal_vault_item`,
  `add_sealed_person`, `delete_vault_item`, the caller from `auth.uid()`):
  an admin the name and the links, an admin or the person themselves their
  details and card (031's and 032's rule). **The tree's shape is the
  app's** (`src/lib/tree-rules.ts`, 031's rules and words: one link a pair,
  two parents at most, nobody their own ancestor), since the server cannot
  see the links.
- **A locked vault refuses readable copies** on every path: a readable
  name, person, link, card or note is refused by a trigger. A member's own
  entry, made with their membership, keeps their account name until their
  app seals it.
- **Moving them**: after locking, the owner's app seals the vault's name,
  its links, everyone's details and cards, and its own notes; every
  member's app seals its own entry, card and notes when it opens the vault
  (`moveVaultDetails()`, from `tendVault()`). A readable copy is sealed
  only where nothing is sealed yet, and once an admin's app has moved a
  vault it never reads its readable name, links or cards again (074): a
  server could otherwise put one up for an admin's app to seal as its own.
- **A locked family cannot become a business** (054) yet: the team would
  read its sealed tree and cards.
- **What the phone works out instead**: who a question names by relation
  ("Nani's pension", from the asker's place in the opened tree), the names
  on documents, the business overview (renewals, bills due, money in and
  out, from the documents it opens), and deleting a vault by its name (the
  real name is checked on the phone; the server checks the one it keeps).
- **Still readable**: who is a member, with what role; how many people the
  tree has; which bills were marked paid, and when (the activity log
  records it anyway); a note's reminder date; how much space the sealed
  parts take (they count toward the vault's space, 074). **Birthday
  reminders stop** for a locked vault: the server no longer knows anyone's
  birthday, and sealing a person takes their birthday notices with them.

---

## What changes

| Today | In a locked vault |
|---|---|
| The server reads files (`ingest-document`): PDF text, OCR.space for scans | The phone reads them: text, photos and scanned pages with Tesseract, spreadsheets as now |
| The server makes search vectors (gte-small, Cloudflare) | The phone makes them: gte-small in the browser (transformers.js) |
| Search runs in the database (`rag_retrieve_chunks`) | The phone opens the vault's sealed passages and searches them |
| rag-search searches, judges and answers | The phone searches; rag-search judges and answers from the passages the phone sends, and keeps nothing |
| Expiry reminders pushed by the server | Worked out in the app |
| A share link opens a signed address to the file | The link carries the file key after `#`; the page opens the file in the browser |
| Gmail import on the server | In the browser |
| The business overview reads details in the database | The phone works it out from the documents it opens |
| The family tree, cards, notes and the vault's name are readable | Sealed with the vault key; the tree's rules kept on the phone |
| Relations in a question are resolved on the server | On the phone, from the opened tree |
| Birthday reminders pushed by the server | None for a locked vault |

Unchanged: plans, limits (they count sizes and numbers), payments,
invitations, deleting an account or a vault, the 30-day removal after
Plus ends (it picks documents by size and date).

---

## Phases

| Phase | What | State |
|---|---|---|
| **0** | The crypto core and its self-tests; the lab; this plan | Done 3 November 2026 |
| **1** | Keys and devices: identity, phone lock, approving a device, optional backup key, new keys after losing everything | Built 4 November 2026 (071), test builds only |
| **2** | Locked vaults: documents read, sealed and searched on the phone; Ask; viewer; share links; reminders in the app; saved chats | Built 4 November 2026, test builds only |
| **3** | Vault names, tree, cards and notes sealed; the business overview on the phone | Built 8 November 2026 (073), test builds only |
| **4** | Moving existing vaults, Gmail import on the phone | Built 4 November 2026, test builds only |
| **4b** | Keys follow the Google account (one tap, nothing to keep); a vault's key handed over with the invitation | Built 12 December 2026 (078), test builds only; run in a browser with Google made up (`qa/tools/google-key-flow.cjs`), not yet with a real Google account |
| **5** | An outside security review of the code and the key flows, fixes, and only then the claim and the videos | The brief for the firm is written (8 November 2026, [below](#outside-review-phase-5)); the review is not started |

**The claim, once Phase 5 is done**, and not a word before:

> Only the people in your vault can open your documents. Nobody at
> AskLocker can. To answer a question, your phone sends only the passages
> it needs to an AI service; our server passes them on and keeps nothing.

Never: "100% private", "unhackable", "zero-knowledge" (the AI service
reads passages), "military-grade", "bank-level", "nobody can ever see".

---

## Phase 0: what is measured

**`/lab/e2e.html`**, on DEV builds only (`public/lab/`; `scripts/lab-pages.mjs`
deletes it from every build that does not name the DEV project, and gives
DEV's a `vault-crypto.js` made from the real `.ts` by Node). It reads
nothing of AskLocker's, sends nothing, and downloads only the search
library (transformers.js 4.3.1, from jsDelivr) and model (from Hugging
Face). Open `https://dev.asklocker.pages.dev/lab/e2e.html`, run each
section, tap Copy results.

1. **Locking and unlocking** with the real code: identities, a vault key
   locked for a member, a 5 MB file, 100 passages, the Recovery Key backup.
2. **Keeping a key** in IndexedDB that the browser will not hand out.
3. **Search on the device**: gte-small (q8, 34.7 MB once), a full passage,
   ten at once, a question, and whether the right document comes first.
   One thread by default; "Try several threads" reloads with
   `?threads=4` (the lab pages are cross-origin isolated for that).
   **3b** tries the graphics chip (WebGPU, a 36 MB q4f16 model).
4. **A key from the fingerprint** (WebAuthn PRF): with the AskLocker
   passkey on DEV's address, or a test passkey to delete afterwards.

**Results, 3 November 2026**, on the owner's Android phone (8 cores,
8 GB, Qualcomm Adreno 7xx graphics, Chrome 155) at
`dev.asklocker.pages.dev`, with a headless test computer (4 cores) beside
it:

| | Phone | Test computer |
|---|---|---|
| A member's keys made | 1.8 ms | 0.5 ms |
| Locking a vault key for a member / opening it | 0.7 ms / 0.3 ms | 0.3 ms / 0.3 ms |
| A 5 MB file locked / opened | 16 ms / 12 ms (320 MB/s) | 22 ms / 15 ms |
| 100 passages locked / opened | 13 ms / 9 ms | 17 ms / 8 ms |
| Recovery Key backup / restore | 0.9 ms / 0.9 ms | 2 ms / 1 ms |
| Key kept in IndexedDB, unreadable, still works | yes | yes |
| Storage kept for good without asking | no | no |
| Search model, first time / from cache | 7.5 s (34.7 MB) / 1.2 s | 2.2 s from cache |
| A full passage (320 tokens), one thread | 0.92 s | about 0.65 s |
| A full passage, four threads | 0.47 s | hung |
| A question | 25 ms (one thread), 18 ms (four) | about 20 ms |
| Right document first | 4 of 4 | 4 of 4 |
| Graphics chip (WebGPU, q4f16) | loaded in 12 s, 3.7 s for one short passage, then the chip was lost ("Device is lost") | no chip offered |
| A key from a passkey (PRF) | yes, from a passkey made with PRF asked for | yes (virtual authenticator) |
| The AskLocker passkey on this address | no passkey for it on the phone | not tried |

**Concluded (the owner agreed, 3 November 2026): the plan goes ahead.**

- **The encryption costs nothing a person would notice.** Every lock and
  unlock is a few milliseconds, a 5 MB file included.
- **Keys can stay on the phone.** The browser keeps them in a form it will
  not hand out, and they still work after the page is opened again.
- **Search on the phone works.** A question takes about 20 ms and found
  the right document every time. Reading is the slow part: about 1 s a
  passage on one thread, so a bill or an ID card (one to five passages)
  takes seconds and a 100-passage tax return about a minute and a half,
  read in the background with progress. Moving a vault of 30 documents
  takes a few minutes, once. The model is 35 MB, fetched once, so the app
  fetches it on Wi-Fi where it can, and says so on mobile data.
- **Four threads halve the reading time**, but only on a cross-origin
  isolated page, and isolating the app's pages may break Google's sign-in
  window and Razorpay's checkout (why only `/lab/*` is isolated now).
  Phase 2 tests a way to isolate without that (Chrome's
  `Document-Isolation-Policy`, or isolating only the screens that read).
  Without it, one thread is the speed, and that is acceptable.
- **The graphics chip is not used.** It loaded, read one passage slowly,
  then failed. Not worth a code path that breaks on a common phone.
- **A fingerprint can give a key** (WebAuthn PRF), so a fingerprint can
  unlock the identity on a new device and most people never type their
  Recovery Key. Phase 1 checks whether the passkey Supabase makes for
  fingerprint sign-in can be asked for PRF, or each person needs a second
  passkey for unlocking.
- **The browser does not keep storage for good by itself.** Phase 1 asks
  for it (`navigator.storage.persist()`), and the Recovery Key or another
  device covers a browser that clears it anyway.
- **Not yet measured: an iPhone.** Safari can differ on threads, storage
  and PRF. One run of the lab on any iPhone settles it, before Phase 2.

---

## Limits that stay true

Said plainly, in the plan and later in the privacy policy:

- **The web app's code comes from AskLocker's server.** A server that
  was broken into could send code that leaks keys; this is true of every
  encrypted web app (Proton's and Tresorit's included). The phone apps,
  signed by the stores, narrow it.
- **Joining**: above. A device trusts the keys it first sees for someone
  (as Signal and WhatsApp do), so a server could give a brand-new device,
  or a newcomer, its own keys; after that, a change shows. Comparing key
  IDs is the proof, and it is offered, not required.
- **Members are trusted with the vault key.** A member can seal junk that
  the others' apps then refuse, or read everything in the vault; what they
  may write is still the server's rule, signed and checked on devices.
- **Which scripts a page may run is not limited yet** (`public/_headers`
  stops plug-ins and a foreign `<base>`): Google's sign-in, Razorpay's
  checkout and the readers from jsDelivr need a list tried in a browser
  first.
- **The AI service reads the passages an answer is written from.**
- **What the server sees**: accounts, membership, sizes, times, counts,
  built-in categories.
- **The Google account is the way back** (078). Whoever can sign in to a
  person's Google account, and to AskLocker as them, gets their keys;
  that is already who can sign in to AskLocker at all. Google holds one
  part of the key that seals a person's keys and AskLocker the other:
  neither opens anything alone, and the two together could. The claim is
  that nobody at AskLocker can open a locked vault, not that Google and
  AskLocker together could not.
- **The Google part outlives the AskLocker account.** Deleting an
  AskLocker account deletes AskLocker's part and the sealed keys, so the
  small file left in the person's Google account opens nothing; removing
  it takes Google's own "Manage apps › Delete hidden app data", or
  "Stop keeping it there" before deleting.
- **A lost personal vault is lost** only when the Google account's part,
  every device, the Recovery Key and every helper are all gone.
- **A browser can clear its storage**; the app asks it not to, and
  Continue with Google (or the Recovery Key, or another device) brings the
  key back.

## Outside review (Phase 5)

The claim waits for this. What follows is the brief to send a firm, so it
can quote a fixed price. Cure53, Trail of Bits, NCC Group, Include Security
and Doyensec all review end-to-end encrypted web apps; ask two or three
for a quote. Give them read access to the repository (it is public) and
two test accounts on DEV. Never give them PROD access, a real document,
or a service role key.

### What we ask them to answer

1. Can anyone who is not in a vault read its documents, its name, its
   family tree, a person's details, an emergency card or a business's
   notes? Count the server's operator, a former member and another
   account with the public key.
2. Can a member with fewer rights do more than they should? For example,
   a viewer renaming the vault, changing the tree's links, editing
   someone else's card, or locking others out.
3. After someone leaves, is what is added next out of their reach?
4. Is the cryptography used correctly? Check the nonces, the associated
   data (can a sealed item be moved to another record, vault, kind or key
   version and still open?), key derivation, curves, signatures, the
   six-digit device codes and the backup key's strength.
5. How far can an operator who changes the server's answers get? For
   example, by adding a member with its own key, swapping a public key or
   sending older code. What would a member notice?
6. Can AskLocker's operator get the part of a person's key kept in their
   Google account (078), with the page as it is written? Does the page
   ever store or send Google's permission or that part? And is a vault's
   key, handed to an invited person before they accept, out of everyone's
   reach until they do?

### In scope (about 6,700 lines)

| What | Files |
|---|---|
| The crypto core | `supabase/functions/_shared/vault-crypto.ts` (604 lines; self-tests in `qa/tools/selftest.mjs`) |
| A person's keys: made on the device, kept in their Google account (two parts), the phone's lock (passkey PRF), approving a device, the backup key, new keys | `src/lib/vault-keys.web.ts`, `vault-keys-types.ts`, `google-key.web.ts`, `google-key-drive.ts`, `src/app/settings/encryption.tsx`, `src/components/locked-vault-notices.tsx` |
| Vault keys, grants, rotation; sealing and opening documents, names, the tree, cards, notes; search; share links; moving older documents | `src/lib/vault-lock.web.ts`, `e2e-api.ts`, `tree-rules.ts`, `local-search.ts`, `src/app/lock-vault.tsx` |
| The database's rules: who may write what, and readable copies refused | `supabase/migrations/070_user_keys.sql`, `071_locked_vaults.sql`, `072_locked_vaults_caller_first.sql`, `073_locked_vault_details.sql`, `074_locked_vaults_review_fixes.sql`, `078_keys_follow_the_account.sql` |
| Reading on the phone; Gmail in the browser | `on-device-reader.web.ts`, `on-device-model.web.ts`, `gmail-device.web.ts` |
| The passages a question sends; share links | `supabase/functions/rag-search/index.ts` (`client_passages`), `supabase/functions/share/index.ts`, `src/app/s.tsx` |
| How the web app is served | `public/_headers`, Cloudflare Pages; scripts loaded from jsDelivr (PDF.js, transformers.js, Tesseract) |

The design is in [The design, as built](#the-design-as-built). The
database's rules are summed up in CLAUDE.md, point 3 at the top and
"Locked vaults".

### Known, and not findings

These are known and accepted. They are listed in
[Limits that stay true](#limits-that-stay-true) and under Phase 3.

- The server sees accounts, who is in which vault and their roles,
  sizes, times, counts and built-in categories. It also sees how many
  people a tree has, which bills were marked paid and when, and a note's
  reminder date.
- The AI service reads the passages an answer is written from.
- The web app's code comes from AskLocker's server.
- Joining is automatic, without proof.
- A person's keys can be opened by Google and AskLocker together, and by
  whoever controls the person's Google account.
- A lost personal vault is lost, once the Google account's part and every
  other way back are gone.
- Locking is only in test builds, and only where
  `e2e_config.locking_allowed` is true. The phone app is not built yet.

We still want to hear if any of these is worse than we think.

### What we want back

- A report: each finding with how serious it is, where it is, how to
  reproduce it and a fix.
- A second look at our fixes. Then a short letter that we may quote, or
  a summary we may publish, saying what was reviewed and when.

### Before sending it

- Apply 073 to DEV, and run QA once with every 070–073 probe passing.
- Our own review's fixes are in: 074 and the app (8 November 2026). Its
  report is not committed, since the repository is public.
- Freeze the files above on a branch for the review. Changes made after
  it need the firm's second look before the claim.
