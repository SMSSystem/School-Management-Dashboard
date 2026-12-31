// The FAQ (LANDING_REDESIGN_SPEC.md 7.2, LR10, LR43). Copy approved by the owner on 2026-12-30, except the answer to
// "How do we get started?" (marked below).
//
// Keep it true. The answers repeat claims the page already makes, and come from:
// - the demo: DEMO_URL (@/lib/publicLinks), the public demo school with invented data and a role picker;
// - who sees what: the privacy band (content/privacy.ts) and the role lists in src/lib/sidebarNav.ts;
// - offline: docs/miscellaneous-specs/OFFLINE_ATTENDANCE_SPEC.md. Registers keep working only in a tab that is already
//   open and signed in (closing it ends offline use, and the first visit needs the internet), with today's registers
//   fetched ahead for teachers; a save made offline is sent later only where the school's outbox switch
//   (`offlineOutbox`) is on. So the answer says "already signed in" and "the day's registers", never that a register
//   opens with no connection;
// - devices: the app runs in a browser and has no install or app-store app;
// - advertising: docs/compliance/PRIVACY_NOTICE.md (in legal review), as the privacy band says;
// - imports: content/import.ts. "Checked before anything is saved", never "all or nothing" (LR23); no figures and no
//   promise of help with the move (LR21).
// No pricing question (LR10), and no FAQPage structured data (7.2).

import { DEMO_URL } from "./site";

/** An answer's link: `text` is the part of the answer it covers, and must appear in it once. */
type FaqLink = { text: string; href: string };

export const faq: {
  kicker: string;
  title: string;
  body: string;
  items: { q: string; a: string; link?: FaqLink }[];
} = {
  kicker: "FAQ",
  title: "Questions schools ask",
  body: "Short answers to what schools ask us first.",
  items: [
    {
      q: "Can we try it before deciding?",
      a: "Yes. The demo school is open to anyone, with no sign-up: pick a role, such as administrator, teacher or parent, and look around. Every name and mark in it is invented.",
      link: { text: "The demo school", href: DEMO_URL },
    },
    {
      q: "Who can see a student's information?",
      a: "People at your school, each only as far as their role allows: staff for their work, the student for their own record, and parents for their own children. Each school's records are kept apart from every other school's.",
    },
    {
      q: "Does it work when the internet drops?",
      a: "The attendance registers do. Staff who are already signed in can keep marking the day's registers when the connection drops, and the copies are kept encrypted on the device. Where offline saving is switched on for your school, a register saved offline is sent once the connection is back. The rest of the app needs a connection.",
    },
    {
      q: "Which devices does it run on?",
      a: "Phones, tablets and computers, in an up-to-date web browser. There is nothing to install.",
    },
    {
      q: "Is our information used for advertising?",
      a: "No. Your information is not sold or used for advertising, and there are no tracking cookies.",
    },
    {
      q: "How do we get started?",
      // OWNER REVIEW: add the contact route (how a school signs up) before launch.
      a: "Start with the demo school, to see it the way your staff, parents and students would. How to set up your own school will be explained here at launch.",
    },
    {
      q: "Can we bring our existing records?",
      a: "Yes. Students, attendance, Gradebook marks, results and disciplinary records can come from spreadsheets: copy them into the import templates and upload them. Every row is checked before anything is saved. See how importing works.",
      link: { text: "how importing works", href: "#import" },
    },
  ],
};
