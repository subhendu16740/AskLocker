// Fine print: AskLocker explaining a long document in plain words, not only
// finding a number in it. A policy's 46 pages, a tax notice, a rent
// agreement, a GST notice, a supply contract: the question is one nobody
// wants to read twenty pages to answer. One 9:16 short and two posters each
// (tools/fineprint.sh), read by src/features.js as
// ?film=features&feature=fineprint-<key>.
//
// In the short, before the question, a page of the document scrolls past,
// counting through its pages: the reading nobody wants to do. It is a picture,
// not a screen of the app (whose document page shows no pages).
//
// Every claim is one AskLocker makes today (CLAUDE.md): a document's whole
// text is read when it is added; Ask answers from the passages that bear on
// the question, in plain words, with the document it came from. So every
// answer reports what the document says ("Clause 11 says…"), never advice of
// its own, and every answer comes from one document. Nothing here needs a
// paid plan. Never more privacy than AskLocker gives.
//
// Every person, firm, clause, number and date is made up: the Sharmas and
// Arora Electric, as in the films.
//
// why / how: the short's two lines (*stars* for emphasis, ~ a space that never
// breaks). head / line: the posters'. q / a / src: the question typed in Ask,
// its answer (<mark> on the heart of it) and the document. paper: the page
// that scrolls past (its title and how many pages). also: three more
// questions for the same document. end: the end card's line.
const FAMILY = 'Sharma Family';

export const FINEPRINT = {
  // ═══ A family's ═══════════════════════════════════════════════════════
  cover: {
    theme: 'family', kicker: 'Health policy', icon: 'file-text',
    why: '46 pages of policy wording. *Is cataract~covered?*',
    how: 'Ask. Get the answer in plain words.',
    head: '46 pages of policy, *in plain words.*',
    line: 'What is covered, what is not and what you pay, explained from your own policy, with the document it came from.',
    q: "Does Papa's health policy cover cataract surgery?",
    a: "Yes, up to <mark class=\"hl\" id=\"ask-hl\">₹40,000 per eye</mark> (Section 4.2). The two-year waiting period ended in March 2025. As Papa is over 60, he pays 10% of each claim himself (Section 7.1).",
    src: 'ArogyaShield_PolicyWording.pdf', vault: FAMILY,
    paper: { title: 'Policy wording', sub: 'Arogya Shield · Family Floater', pages: 46 },
    also: { label: 'Also ask the policy', items: ['What room rent does it allow?', 'What is not covered in the first year?', 'How do we claim at a hospital outside the list?'] },
    end: 'Every long document, in plain words. One question away.',
  },
  notice: {
    theme: 'family', kicker: 'Tax notice', icon: 'mail',
    why: 'An income tax notice arrives. *What do they~want?*',
    how: 'Ask. It explains the notice.',
    head: 'A tax notice, *explained in plain words.*',
    line: 'What it says, what it wants and by when, explained from the notice itself.',
    q: 'What does this income tax notice want from me?',
    a: 'Your return claims ₹62,400 of TDS, but Form 26AS shows ₹58,900. <mark class="hl" id="ask-hl">Reply on the e-filing portal by 30 December 2026</mark>, or the ₹3,500 difference will be added to your tax.',
    src: 'Notice_143(1)(a)_AY2026-27.pdf', vault: FAMILY,
    paper: { title: 'Communication of proposed adjustment', sub: 'Under section 143(1)(a)', pages: 6 },
    also: { label: 'Also ask the notice', items: ['Which income does it say is missing?', 'How do I reply to it?', 'What happens if I agree?'] },
    end: 'Every notice and letter, in plain words. One question away.',
  },
  rent: {
    theme: 'family', kicker: 'Rent agreement', icon: 'home',
    why: 'Moving out early? *The agreement runs 14~pages.*',
    how: 'Ask what it means for you.',
    head: 'Your rent agreement, *in plain words.*',
    line: 'Notice, deposit, repairs and rent rises, explained from your own agreement.',
    q: 'What happens if we leave the flat early?',
    a: 'Clause 11 says you must give <mark class="hl" id="ask-hl">two months\' notice</mark> in writing. If you leave sooner, the owner can keep up to two months\' rent from your ₹1,00,000 deposit.',
    src: 'RentalAgreement_Flat3B.pdf', vault: FAMILY,
    paper: { title: 'Rental agreement', sub: 'Flat 3B, Whitefield, Bengaluru', pages: 14 },
    also: { label: 'Also ask the agreement', items: ['Can the owner raise the rent this year?', 'Who pays for repairs?', 'When do we get the deposit back?'] },
    end: 'Every agreement, in plain words. One question away.',
  },
  prepay: {
    theme: 'family', kicker: 'Home loan', icon: 'percent',
    why: 'Pay off the loan early? *It says, somewhere on page~9.*',
    how: 'Ask. It reads the terms for you.',
    head: 'Your loan terms, *in plain words.*',
    line: 'Prepayment, interest resets and charges, explained from your own sanction letter.',
    q: 'Can we pay off the home loan early? Is there a charge?',
    a: 'Yes, at any time. The sanction letter says a floating-rate loan has <mark class="hl" id="ask-hl">no charge for part or full prepayment</mark> (clause 8.3). Each part payment must be at least ₹10,000.',
    src: 'HomeLoan_SanctionLetter.pdf', vault: FAMILY,
    paper: { title: 'Sanction letter', sub: 'Home loan · Terms and conditions', pages: 11 },
    also: { label: 'Also ask the loan papers', items: ['When can the interest rate change?', 'What happens if we miss an EMI?', 'Which papers does the bank keep?'] },
    end: 'Every loan paper, in plain words. One question away.',
  },
  refund: {
    theme: 'family', kicker: 'Travel', icon: 'map',
    why: 'Plans changed. *What do we get back?*',
    how: 'Ask. It reads the fare rules.',
    head: 'Fare rules, *in plain words.*',
    line: 'Cancellations, changes and baggage, explained from your own booking.',
    q: 'If we cancel the Goa flight, how much do we get back?',
    a: 'More than 72 hours before departure, everything but <mark class="hl" id="ask-hl">₹3,500 per person</mark>. Within 72 hours, only the taxes, about ₹1,200 each. That\'s in the fare rules on page 3 of your booking.',
    src: 'Booking_Goa_Dec2026.pdf', vault: FAMILY,
    paper: { title: 'E-ticket and fare rules', sub: 'Bengaluru to Goa · 3 travellers', pages: 4 },
    also: { label: 'Also ask the booking', items: ['Can we change the date instead?', 'How much baggage can Aarav take?', 'What time does check-in close?'] },
    end: 'Every booking and ticket, in plain words. One question away.',
  },
  discharge: {
    theme: 'family', kicker: 'Health', icon: 'activity',
    why: 'Home from hospital with *six pages of~instructions.*',
    how: 'Ask what matters, in plain words.',
    head: 'Discharge papers, *in plain words.*',
    line: "What to do, what to avoid and when to go back, explained from the hospital's own papers.",
    q: 'What should Papa avoid after the surgery?',
    a: 'The discharge summary says <mark class="hl" id="ask-hl">no lifting over 5 kg and no driving for six weeks</mark>, and a soft diet for the first week. A check-up with Dr Mehta is due two weeks after discharge.',
    src: 'DischargeSummary_Papa.pdf', vault: FAMILY,
    paper: { title: 'Discharge summary', sub: 'Department of Cardiology', pages: 6 },
    also: { label: 'Also ask the papers', items: ['Which tests were done?', 'When should he see the doctor?', 'What did the hospital bill come to?'] },
    end: 'Every report and discharge paper, in plain words. One question away.',
  },

  // ═══ A business's: Arora Electric, Pune ═══════════════════════════════
  gst: {
    theme: 'business', kicker: 'GST notice', icon: 'mail',
    why: 'A GST notice, written *in the language of~GST.*',
    how: 'Ask what it wants, and by when.',
    head: 'A GST notice, *explained in plain words.*',
    line: 'What it says, what it wants and by when, explained from the notice itself.',
    q: 'What does this GST notice want from us?',
    a: 'It\'s a scrutiny notice for 2024-25: you claimed ₹36,500 more input tax credit than your suppliers reported. <mark class="hl" id="ask-hl">Reply in Form ASMT-11 by 26 December 2026</mark>, or pay it with interest.',
    src: 'GST_ASMT-10_FY2024-25.pdf',
    paper: { title: 'Notice for scrutiny of returns', sub: 'Form GST ASMT-10', pages: 5 },
    also: { label: 'Also ask the notice', items: ['Which suppliers does it list?', 'How much interest would we pay?', 'What happens if we do not reply?'] },
    end: 'Every notice and order, in plain words. One question away.',
  },
  contract: {
    theme: 'business', kicker: 'Contracts', icon: 'file-text',
    why: "They're paying late. *What does the contract~say?*",
    how: 'Ask. It reads the clauses for you.',
    head: 'Every contract, *in plain words.*',
    line: 'Payment terms, penalties and what happens when things go wrong, explained from your own agreements.',
    q: 'What can we do if Kapoor Builders pays late?',
    a: 'Clause 7 of your supply agreement lets you charge <mark class="hl" id="ask-hl">1.5% a month on anything unpaid after 30 days</mark>. After 60 days, you can stop supplies until they pay.',
    src: 'SupplyAgreement_KapoorBuilders.pdf',
    paper: { title: 'Supply agreement', sub: 'Arora Electric and Kapoor Builders', pages: 18 },
    also: { label: 'Also ask the contract', items: ['Who pays for transport?', 'How do we end the agreement?', 'What if goods arrive damaged?'] },
    end: 'Every contract and agreement, in plain words. One question away.',
  },
  penalty: {
    theme: 'business', kicker: 'Purchase orders', icon: 'clipboard',
    why: 'Delivery will be a week late. *What does it~cost us?*',
    how: 'Ask. The order answers.',
    head: 'Purchase order terms, *in plain words.*',
    line: 'Delivery dates, penalties and payment terms, explained from your customers\' own orders.',
    q: "What's the penalty if we deliver the Sai Infra order late?",
    a: 'Clause 9 of the purchase order charges <mark class="hl" id="ask-hl">0.5% of the order value for each week late</mark>, up to 5%. On this ₹6,40,000 order, that\'s ₹3,200 a week.',
    src: 'PO_SaiInfra_4471.pdf',
    paper: { title: 'Purchase order', sub: 'Sai Infra Projects · PO 4471', pages: 9 },
    also: { label: 'Also ask the order', items: ['When must we deliver?', 'When will they pay us?', 'Which brands does it allow?'] },
    end: 'Every order and contract, in plain words. One question away.',
  },
  covenants: {
    theme: 'business', kicker: 'Business loan', icon: 'credit-card',
    why: 'The sanction letter: *eleven pages of~conditions.*',
    how: 'Ask what it asks of you.',
    head: 'Your loan conditions, *in plain words.*',
    line: 'What the bank asks of you, every year, explained from your own sanction letter.',
    q: 'What does the bank ask of us under the business loan?',
    a: 'The sanction letter asks you to <mark class="hl" id="ask-hl">keep your main current account with the bank</mark>, send audited accounts by 30 September each year, and tell them before taking another loan. Prepaying costs 2%.',
    src: 'SanctionLetter_BusinessLoan.pdf',
    paper: { title: 'Sanction letter', sub: 'Business loan · Terms and conditions', pages: 11 },
    also: { label: 'Also ask the loan papers', items: ['What is the penalty for a late EMI?', 'What is the loan secured against?', 'When is the next review?'] },
    end: 'Every loan paper, in plain words. One question away.',
  },
  sublet: {
    theme: 'business', kicker: 'Shop lease', icon: 'home',
    why: 'Rent out the back room? *Ask the 22-page~lease.*',
    how: 'Ask. It reads the clauses for you.',
    head: 'Your lease, *in plain words.*',
    line: 'What you may do, what you must do and what happens if you do not, explained from your own lease.',
    q: 'Can we sublet the back room of the shop?',
    a: 'No. Clause 14 says you can\'t sublet any part of Shop 12 <mark class="hl" id="ask-hl">without the landlord\'s written consent</mark>. If you do, he can end the lease with one month\'s notice.',
    src: 'LeaseDeed_Shop12.pdf',
    paper: { title: 'Lease deed', sub: 'Shop 12, Laxmi Road, Pune', pages: 22 },
    also: { label: 'Also ask the lease', items: ['Can we put up a bigger signboard?', 'Who pays the property tax?', 'Can we renew it in 2028?'] },
    end: 'Every lease and agreement, in plain words. One question away.',
  },
  resign: {
    theme: 'business', kicker: 'Staff', icon: 'user-check',
    why: 'Imran wants to leave. *How much notice does he~owe?*',
    how: 'Ask. The letter answers.',
    head: 'Every employment letter, *in plain words.*',
    line: 'Notice, leave and salary terms, explained from each person\'s own letter.',
    q: 'How much notice does Imran have to give?',
    a: 'Clause 12 of his appointment letter asks for <mark class="hl" id="ask-hl">one month\'s notice</mark>, or a month\'s salary instead. He\'s past his probation, so the one-week notice no longer applies.',
    src: 'AppointmentLetter_Imran.pdf',
    paper: { title: 'Appointment letter', sub: 'Imran Shaikh · Sales assistant', pages: 7 },
    also: { label: 'Also ask the letter', items: ['How many paid leaves does he get?', 'When is his increment due?', 'What must he return when he leaves?'] },
    end: "Every employee's papers, in plain words. One question away.",
  },
};

// The fine print that scrolls past: clause-like lines, made up, the same for
// every document (nobody reads them; that is the point).
export const FINE_LINES = [
  '1. Definitions. In this document, unless the context otherwise requires, the words and expressions below shall have the meanings assigned to them.',
  '2. The terms, conditions and exclusions herein, read together with the Schedule and any endorsement, form one contract.',
  '3. Subject to clause 4 and to the limits stated in the Schedule, the amounts payable shall not exceed the sum specified therein.',
  '4. Notwithstanding anything contained elsewhere, no liability shall arise in respect of any claim notified after the period specified.',
  '5. Any notice under this document shall be in writing and delivered by hand, registered post or electronic mail to the address last notified.',
  '6. Where any provision is held invalid, the remaining provisions shall continue in full force and effect.',
  '7. The parties agree that time shall be of the essence in respect of the obligations set out in clauses 7.1 to 7.4.',
  '8. Any amount not paid when due shall carry interest at the rate specified, compounded monthly, from the due date until payment.',
  '9. This document shall be governed by the laws of India, and the courts at the place of execution shall have exclusive jurisdiction.',
  '10. No waiver of any breach shall be deemed a waiver of any subsequent breach of the same or any other provision.',
  '11. The obligations herein shall survive termination to the extent necessary to give effect to them.',
  '12. Headings are for convenience only and shall not affect interpretation; the singular includes the plural and vice versa.',
];
