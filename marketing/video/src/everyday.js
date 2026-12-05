// Everyday moments: the questions a family or a business asks in an ordinary
// week, beyond the insurance policy and the supplier's bill the other shorts
// are built on. One 9:16 short and two posters each, for social media
// (tools/everyday.sh). Plain data, read by src/features.js as
// ?film=features&feature=everyday-<key>.
//
// Every claim is something AskLocker does today (CLAUDE.md): Ask answers from
// the vault's own papers, in plain words, with the document it came from, and
// knows who "Maa" and "Papa" are from the family tree. Nothing here needs a
// paid plan, so no ★. Never more privacy than AskLocker gives: none of these
// says anything about who can open what.
//
// Every person, firm, number and amount is fictional: the Sharmas (Rohan in
// Bengaluru, with Priya and Aarav; Maa and Papa in Lucknow) and Arora Electric
// in Pune, as in the films. The GSTIN carries a valid check character, as the
// films' do. Dates sit just after early December 2026, when these were made.
//
// why / how: the short's two lines (*stars* for emphasis, ~ a space that never
// breaks). head / line: the posters'. q / a / src: the question typed in Ask,
// its answer (<mark> on the fact) and the document it came from. also: three
// more questions of the same kind, beside the phone. end: the end card's line.
const FAMILY = 'Sharma Family';

export const EVERYDAY = {
  // ═══ A family's week ═══════════════════════════════════════════════════
  train: {
    theme: 'family', kicker: 'Travel', icon: 'map',
    why: 'Boarding at 11 at night. *Which coach~again?*',
    how: 'Ask. It reads the ticket for you.',
    head: 'Coach, berth, PNR: *just ask.*',
    line: 'Train tickets, hotel bookings and visas, answered in plain words, with the document it came from.',
    q: "What's our coach and berth on Friday's train?",
    a: 'Your train to Lucknow on 18 December, PNR 4521873690, is confirmed in <mark class="hl" id="ask-hl">coach B4, berths 17, 18 and 20</mark>. It leaves Yesvantpur at 23:40.',
    src: 'ETicket_PNR4521873690.pdf', vault: FAMILY,
    also: { icon: 'map', label: 'Ask about any trip', items: ['When does the return train leave?', 'Which hotel did we book in Lucknow?', 'What time is check-in?'] },
    end: 'Every ticket, booking and ID. One question away.',
  },
  school: {
    theme: 'family', kicker: 'School', icon: 'book-open',
    why: 'The school wants the fee. *How much, and by~when?*',
    how: 'Ask. The fee notice answers.',
    head: 'School fees and dates, *one question away.*',
    line: 'Fee notices, report cards and admission papers, answered in plain words.',
    q: "When is Aarav's school fee due, and how much?",
    a: "Aarav's third-term fee at Green Valley School is <mark class=\"hl\" id=\"ask-hl\">₹18,500</mark>, due by 10 January 2027. After that, there's a ₹500 late fee.",
    src: 'GreenValley_FeeNotice_Term3.pdf', vault: FAMILY,
    also: { icon: 'book-open', label: 'Ask about school', items: ['What did Aarav get in maths?', 'When does the winter break start?', "What's his admission number?"] },
    end: 'Every fee notice, report card and form. One question away.',
  },
  ids: {
    theme: 'family', kicker: 'IDs and forms', icon: 'credit-card',
    why: "Every form asks for *Maa's PAN. Again.*",
    how: "Ask for it. It's on her card.",
    head: 'Every ID number, *one question away.*',
    line: 'PAN, Aadhaar, passport and voter ID numbers for everyone in the family, the moment a form asks.',
    q: "What is Maa's PAN number?",
    a: "Maa's PAN card, in the name of Sunita Sharma, has the number <mark class=\"hl\" id=\"ask-hl\">AJKPS4821L</mark>. Her date of birth on it is 12 August 1968.",
    src: 'PAN_Card_Maa.jpg', vault: FAMILY,
    also: { icon: 'credit-card', label: "Ask for anyone's ID", items: ["What's Papa's Aadhaar number?", "What's Aarav's passport number?", "What's Priya's voter ID number?"] },
    end: 'Every ID, for everyone in the family. One question away.',
  },
  warranty: {
    theme: 'family', kicker: 'Warranty', icon: 'package',
    why: 'The fridge stopped cooling. *Is it under~warranty?*',
    how: 'Ask. The bill knows.',
    head: 'Still under warranty? *Just ask.*',
    line: 'Bills and warranty cards for everything at home, answered in plain words when something breaks.',
    q: 'Is our fridge still under warranty?',
    a: "Yes. The Frostline fridge was bought on 2 March 2025 with a two-year warranty, so it's covered until <mark class=\"hl\" id=\"ask-hl\">1 March 2027</mark>. The compressor has ten years.",
    src: 'Invoice_Frostline_Fridge.pdf', vault: FAMILY,
    also: { icon: 'home', label: 'Ask about anything at home', items: ['When was the AC last serviced?', "What's the TV's serial number?", 'Where did we buy the washing machine?'] },
    end: 'Every bill and warranty card. One question away.',
  },
  bills: {
    theme: 'family', kicker: 'Bills', icon: 'zap',
    why: 'Paying the bill? *It wants the consumer~number.*',
    how: "Ask. It's on last month's bill.",
    head: 'Every account number, *one question away.*',
    line: 'Electricity, gas, water and broadband bills, answered in plain words when it is time to pay.',
    q: "What's our electricity consumer number?",
    a: "The consumer number on your electricity bill is <mark class=\"hl\" id=\"ask-hl\">7204118356</mark>. November's bill is ₹2,340, due on 14 December.",
    src: 'Electricity_Bill_Nov2026.pdf', vault: FAMILY,
    also: { icon: 'zap', label: 'Ask about any bill', items: ["What's our gas consumer number?", 'When does the broadband plan renew?', 'How much was the water bill?'] },
    end: 'Every bill and account number. One question away.',
  },
  health: {
    theme: 'family', kicker: 'Health', icon: 'activity',
    why: 'The doctor asks, *“What was the last~reading?”*',
    how: 'Ask. The report answers.',
    head: 'Every report and prescription, *one question away.*',
    line: 'Lab reports, prescriptions and discharge papers for everyone in the family, answered in plain words.',
    q: "What was Papa's sugar in his last blood test?",
    a: "Papa's blood test of 6 November 2026 shows HbA1c at <mark class=\"hl\" id=\"ask-hl\">6.8%</mark> and fasting sugar at 118 mg/dL.",
    src: 'BloodTest_Papa_06Nov2026.pdf', vault: FAMILY,
    also: { icon: 'activity', label: "Ask about anyone's health", items: ['What did the doctor prescribe for Dadi?', "When was Aarav's last vaccine?", 'Which hospital was Papa admitted to?'] },
    end: 'Every report and prescription. One question away.',
  },
  passport: {
    theme: 'family', kicker: 'Passports', icon: 'globe',
    why: "Flights booked. *Is Aarav's passport still~valid?*",
    how: 'Ask when it runs out.',
    head: 'Passports and visas, *one question away.*',
    line: "Everyone's passports, visas and travel papers, with a reminder before one runs out.",
    q: "When does Aarav's passport expire?",
    a: "Aarav's passport, number T8814207, is valid until <mark class=\"hl\" id=\"ask-hl\">14 April 2027</mark>. It was issued in Bengaluru on 15 April 2022.",
    src: 'Passport_Aarav.pdf', vault: FAMILY,
    also: { icon: 'globe', label: 'Ask before you travel', items: ["What's Priya's passport number?", "When does Papa's visa run out?", "Where was Maa's passport issued?"] },
    end: 'Every passport and visa. One question away.',
  },
  tax: {
    theme: 'family', kicker: 'Tax time', icon: 'percent',
    why: "Filing your return. *Where's the interest~certificate?*",
    how: 'Ask for the number you need.',
    head: 'The numbers your return needs, *one question away.*',
    line: 'Form 16, home loan certificates and rent receipts, answered in plain words at tax time.',
    q: 'How much home loan interest did we pay last year?',
    a: "The bank's certificate for 2025-26 shows <mark class=\"hl\" id=\"ask-hl\">₹1,86,420</mark> of interest and ₹94,300 of principal paid on your home loan.",
    src: 'HomeLoan_Interest_FY2025-26.pdf', vault: FAMILY,
    also: { icon: 'percent', label: 'Ask at tax time', items: ['How much TDS is in my Form 16?', 'What rent did we pay this year?', "What's our ITR acknowledgement number?"] },
    end: 'Every certificate and receipt. One question away.',
  },

  // ═══ A business's week: Arora Electric, Pune ══════════════════════════
  quote: {
    theme: 'business', kicker: 'Quotes', icon: 'clipboard',
    why: 'A customer wants a price. *What did the supplier~quote?*',
    how: 'Ask. The quotation answers.',
    head: 'Every quote and rate, *one question away.*',
    line: "Suppliers' quotations and rate lists, answered in plain words when a customer asks for a price.",
    q: 'What rate did Prakash Wires quote for 2.5 sq mm wire?',
    a: 'Prakash Wires quoted <mark class="hl" id="ask-hl">₹2,150 a coil</mark> of 90 m for 2.5 sq mm FR wire, plus 18% GST. The quote is valid until 15 December.',
    src: 'Quotation_PrakashWires_Nov2026.pdf',
    also: { icon: 'clipboard', label: 'Ask about any supplier', items: ["What's their rate for 32 A MCBs?", "What's the minimum order?", 'How long does delivery take?'] },
    end: 'Every quote, bill and rate list. One question away.',
  },
  gstin: {
    theme: 'business', kicker: 'GST', icon: 'percent',
    why: 'Making an invoice. *What was their GSTIN~again?*',
    how: "Ask. It's on their last invoice.",
    head: "Every party's GSTIN, *one question away.*",
    line: 'GSTINs, addresses and PAN numbers of your customers and suppliers, from their own papers.',
    q: "What's Shree Ganesh Traders' GSTIN?",
    a: "Shree Ganesh Traders' GSTIN is <mark class=\"hl\" id=\"ask-hl\">27ABHFS6142K1ZT</mark>, from their invoice of 21 November 2026. They're at Shop 4, Market Yard, Pune.",
    src: 'Invoice_ShreeGanesh_SG-2290.pdf',
    also: { icon: 'users', label: 'Ask about any party', items: ["What's Mehta Cables' address?", "What's Kapoor Builders' PAN?", 'Who is our contact at Prakash Wires?'] },
    end: 'Every GSTIN, address and contact. One question away.',
  },
  bank: {
    theme: 'business', kicker: 'Bank details', icon: 'credit-card',
    why: "A customer wants to pay. *What's our IFSC~again?*",
    how: 'Ask, and send it in a second.',
    head: 'Account number and IFSC, *one question away.*',
    line: 'Bank letters, cancelled cheques and loan papers, answered in plain words.',
    q: "What's our current account number and IFSC?",
    a: "Arora Electric's current account with Deccan Commercial Bank is <mark class=\"hl\" id=\"ask-hl\">50200041827763</mark>, IFSC DCMB0000412, at the Laxmi Road branch.",
    src: 'CancelledCheque_DeccanBank.jpg',
    also: { icon: 'credit-card', label: 'Ask about your bank', items: ['When is the loan EMI due?', "What's our overdraft limit?", "What's the branch's MICR code?"] },
    end: 'Every bank letter and loan paper. One question away.',
  },
  lease: {
    theme: 'business', kicker: 'Shop lease', icon: 'home',
    why: 'The landlord calls about rent. *What does the lease~say?*',
    how: 'Ask. The agreement answers.',
    head: 'Every lease and agreement, *one question away.*',
    line: 'Leases and agreements, answered in plain words, with the document it came from.',
    q: "When does our shop lease end, and what's the rent?",
    a: 'The lease for Shop 12, Laxmi Road runs until <mark class="hl" id="ask-hl">31 March 2028</mark>, at ₹45,000 a month. The rent rises 5% every April.',
    src: 'Lease_Shop12_LaxmiRoad.pdf',
    also: { icon: 'file-text', label: 'Ask about any agreement', items: ["What's the security deposit?", 'How much notice must we give?', 'Who pays for repairs?'] },
    end: 'Every lease and agreement. One question away.',
  },
  staff: {
    theme: 'business', kicker: 'Staff', icon: 'user-check',
    why: 'Salary day. *What did we agree with~Imran?*',
    how: 'Ask. The appointment letter answers.',
    head: "Every employee's papers, *one question away.*",
    line: 'Appointment letters, ID proofs and salary slips, answered in plain words.',
    q: 'When did Imran join, and what is his salary?',
    a: "Imran Shaikh's appointment letter says he joined on <mark class=\"hl\" id=\"ask-hl\">1 July 2025</mark> as a sales assistant, at ₹21,000 a month and ₹1,500 travel allowance.",
    src: 'AppointmentLetter_Imran.pdf',
    also: { icon: 'users', label: 'Ask about your staff', items: ["When does Ravi's probation end?", "What's Sunil's PF number?", 'How many leave days do we give?'] },
    end: "Every employee's papers. One question away.",
  },
  invoice: {
    theme: 'business', kicker: 'Payments due', icon: 'file-text',
    why: 'A customer owes you. *How much, and since~when?*',
    how: 'Ask. Your invoice answers.',
    head: "What's owed to you, *one question away.*",
    line: 'Your sales invoices, answered in plain words: amounts, due dates and what was sold.',
    q: 'When is the Kapoor Builders invoice due, and how much?',
    a: 'Invoice AE-1042 to Kapoor Builders is for <mark class="hl" id="ask-hl">₹64,900</mark>, due on 12 December 2026. It was for 40 LED panels and 6 distribution boards.',
    src: 'Invoice_AE-1042_KapoorBuilders.pdf',
    also: { icon: 'file-text', label: 'Ask about any sale', items: ["What's on invoice AE-1038?", 'When did we last bill Kapoor Builders?', 'What rate did we give them for panels?'] },
    end: 'Every invoice and receipt. One question away.',
  },
  registration: {
    theme: 'business', kicker: 'Registrations', icon: 'award',
    why: "The bank's form wants *your Udyam~number.*",
    how: 'Ask. The certificate answers.',
    head: 'Every registration number, *one question away.*',
    line: 'GST, Udyam, Shop Act and trade licences, answered in plain words, with the document it came from.',
    q: "What's our Udyam registration number?",
    a: "Arora Electric's Udyam registration number is <mark class=\"hl\" id=\"ask-hl\">UDYAM-MH-26-0048213</mark>. It's a micro enterprise, registered on 9 January 2024.",
    src: 'Udyam_Certificate_AroraElectric.pdf',
    also: { icon: 'award', label: 'Ask about your registrations', items: ['When does the trade licence run out?', "What's our Shop Act number?", "What's our GSTIN?"] },
    end: 'Every licence and registration. One question away.',
  },
};
