// Find it: the generic one. Anyone with years of papers knows the feeling:
// "I need someone to find me this, from everything I have." Three shorts,
// one each for a person, a family and a business (tools/findit.sh), read by
// src/features.js as ?film=features&feature=findit-<key>.
//
// Each opens on the haystack: file names as phones and downloads name them
// (IMG-20230722-WA0011.jpg, Document (3).pdf, final_final_v2.pdf) flooding
// the screen while a counter runs. Then, honestly, what AskLocker asks of
// you: add them once. Then the phone fills the frame and three questions are
// answered one after another, each from a different document, each with the
// document it came from.
//
// Every claim is one AskLocker makes today (CLAUDE.md): papers are added as
// photos, PDFs or Excel sheets; Ask searches every vault you are in, and in a
// family or a business everyone in it can ask; the answer comes with its
// document. AskLocker does not search your phone, your chats or your mail by
// itself, so the shorts never say it does: you add them once. Nothing needs
// a paid plan.
//
// Every person, firm, number and file is made up: the Sharmas, and Arora
// Electric, as in the films.
//
// why / how: the short's two lines (*stars* for emphasis, ~ a space that never
// breaks). head / line: the posters'. files: what the counter runs to. names:
// the haystack. turns: the three questions, each answered from one document
// (<mark> on the answer). add: what the callout says it takes. end: the end
// card's line.
const PERSONAL = 'Personal vault';
const FAMILY = 'Sharma Family';

const HOME_FILES = [
  'IMG-20230722-WA0011.jpg', 'Scan 12 Mar 2024.pdf', 'Document (3).pdf', 'final_final_v2.pdf', 'attachment.pdf',
  'Screenshot_2026-01-09-18-22-41.png', 'download (7).pdf', 'statement_xx4821.pdf', 'e-ticket.pdf', 'Receipt.pdf',
  'New Doc 2025-02-11.pdf', 'policy (1).pdf', 'pan.jpeg', 'scan0047.pdf', 'Invoice_88213.pdf', 'Form16_2025.pdf',
  'image.png', 'Untitled.pdf', 'bill_nov.pdf', 'report.pdf', 'IMG_20220615_183301.jpg', 'Notice.pdf',
  'agreement signed.pdf', 'Doc1.pdf', 'IMG-20250114-WA0042.jpg', 'passport_copy.pdf', 'fee receipt.jpg',
  'warranty card.jpg', 'Prescription.jpg', 'property tax 2024.pdf', 'Rent receipt April.pdf', 'scan (2).pdf',
  'IMG_20210903_091544.jpg', 'FD receipt.pdf', 'Aadhaar back.jpg', 'Lab report.pdf', 'PPO.pdf', 'sale deed scan.pdf',
  'electricity Oct.pdf', 'marksheet.jpg', 'IMG-20240501-WA0007.jpg', 'tax 2023-24.pdf', 'birth certificate.pdf',
];
const SHOP_FILES = [
  'Invoice_INV-1038.pdf', 'Bill MC-7781.jpg', 'GSTR3B_Oct.pdf', 'scan0112.pdf', 'PO_4471.pdf', 'Quotation (2).pdf',
  'challan_0919.pdf', 'Ledger_FY25.xlsx', 'IMG-20251102-WA0017.jpg', 'Trade licence.pdf', 'Fire NOC.pdf',
  'Lease deed.pdf', 'salary sheet Oct.xlsx', 'AMC renewal.pdf', 'e-way bill 4471.pdf', 'Credit note CN-22.pdf',
  'Bank stmt Oct.pdf', 'Udyam.pdf', 'Purchase register.xlsx', 'Debit note.pdf', 'Delivery challan 118.pdf',
  'Rate list 2026.pdf', 'Agreement Kapoor.pdf', 'TDS cert Q2.pdf', 'Screenshot_2026-11-21.png', 'document.pdf',
  'final.pdf', 'Appointment letter.pdf', 'download (3).pdf', 'Bill 22-11.jpg', 'scan (5).pdf', 'stock Nov.xlsx',
  'Invoice_INV-1041.pdf', 'GST cert.pdf', 'IMG-20250930-WA0021.jpg', 'NOC godown.pdf', 'Bill 07-10.jpg', 'Sales Oct.xlsx',
  'insurance shop.pdf', 'cheque.jpg', 'MCB rate.pdf', 'contract v3.pdf', 'scan0131.pdf',
];

export const FINDIT = {
  me: {
    theme: 'family', kicker: 'Find it', icon: 'search',
    why: 'Somewhere in 1,284 files is *the one you~need.*',
    how: 'Add them once. Then just ask.',
    head: 'Find any document *by asking for it.*',
    line: 'Add your papers once, as photos, PDFs or Excel sheets. Then ask in plain words, and get the answer with the document it came from.',
    files: 1284, names: HOME_FILES,
    turns: [
      { q: "What's my passport number?", a: 'Your passport number is <mark class="hl" id="ask-hl">Z5512870</mark>. It\'s valid until 3 May 2031.', src: 'Passport_Rohan.pdf', vault: PERSONAL },
      { q: 'How much did I pay for my laptop?', a: '<mark class="hl" id="ask-hl">₹84,990</mark>, including GST, on 12 August 2025. The invoice also lists a one-year warranty.', src: 'Laptop_Invoice_Aug2025.pdf', vault: PERSONAL },
      { q: "When is my car's PUC due?", a: "Your car's PUC certificate is valid until <mark class=\"hl\" id=\"ask-hl\">18 January 2027</mark>.", src: 'PUC_KA03MN4417.jpg', vault: PERSONAL },
    ],
    add: [['Snap a paper with your camera', 'camera'], ['Add PDFs, photos and Excel sheets', 'upload'], ['Search every vault at once', 'layers']],
    end: 'All your documents. One question away.',
  },
  family: {
    theme: 'family', kicker: 'Find it', icon: 'search',
    why: "Five people's papers, *in five different~places.*",
    how: 'Add them once. Then anyone can ask.',
    head: 'Every family paper, *found by asking.*',
    line: "Papa's pension, Dadi's deposit, the house papers: add them once, and everyone in the family can ask.",
    files: 2317, names: HOME_FILES,
    turns: [
      { q: "Which account does Papa's pension go to?", a: "Papa's pension payment order says it's credited to his <mark class=\"hl\" id=\"ask-hl\">savings account ending 4471</mark>, at the Hazratganj branch.", src: 'PPO_Ramesh_Sharma.pdf', vault: FAMILY },
      { q: "When does Dadi's fixed deposit mature?", a: "Dadi's fixed deposit of ₹2,00,000 matures on <mark class=\"hl\" id=\"ask-hl\">28 February 2027</mark>, at 7.1% a year.", src: 'FD_Receipt_Kamala.pdf', vault: FAMILY },
      { q: 'Where was the Lucknow house registered?', a: 'The sale deed for the Gomti Nagar house was registered on 14 June 2004 at the <mark class="hl" id="ask-hl">Sub-Registrar Office, Lucknow</mark>, as document 5531.', src: 'SaleDeed_GomtiNagar.pdf', vault: FAMILY },
    ],
    add: [['Snap a paper with your camera', 'camera'], ['Add PDFs, photos and Excel sheets', 'upload'], ['Everyone in the family can ask', 'users']],
    end: 'Every family document. One question away.',
  },
  business: {
    theme: 'business', kicker: 'Find it', icon: 'search',
    why: '1,206 bills, licences and contracts. *Where is the~one?*',
    how: 'Add them once. Then just ask.',
    head: 'Every record, *found by asking.*',
    line: 'Bills, licences, contracts and Excel sheets: add them once, and anyone on your team can ask.',
    files: 1206, names: SHOP_FILES,
    turns: [
      { q: 'Who sold us the 32 A MCBs last month?', a: 'Purchase bill MC-7802 of 18 November 2026: <mark class="hl" id="ask-hl">Mehta Cables</mark>, 200 units at ₹168 each.', src: 'Bill_MC-7802.jpg' },
      { q: "When does the godown's fire NOC expire?", a: 'The fire NOC for the Hadapsar godown is valid until <mark class="hl" id="ask-hl">30 June 2027</mark>.', src: 'FireNOC_Hadapsar.pdf' },
      { q: "How much is the AMC for the shop's AC?", a: 'The AMC with CoolAir Services is <mark class="hl" id="ask-hl">₹6,800 a year</mark>, for three services and gas top-ups. It renews on 1 April 2027.', src: 'AMC_CoolAir_2026.pdf' },
    ],
    add: [['Snap a bill with your camera', 'camera'], ['Add PDFs, photos and Excel sheets', 'upload'], ['Your team can ask too, by invitation', 'users']],
    end: 'Every bill, licence and contract. One question away.',
  },
};
