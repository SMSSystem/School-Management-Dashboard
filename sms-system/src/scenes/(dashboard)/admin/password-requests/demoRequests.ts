import { Timestamp } from "firebase/firestore";
import type { MatchedAccount, RequestRow } from "@/hooks/usePasswordRequests";

// What the Password requests page shows in mock and blank DATA_MODE: made-up requests, and nothing is written.

const MIN = 60_000;
const ago = (minutes: number) =>
  Timestamp.fromMillis(Date.now() - minutes * MIN);

export const DEMO_ROWS: RequestRow[] = [
  {
    id: "jordan.reid@example.com",
    institutionId: "demo",
    email: "jordan.reid@example.com",
    note: "Form 4B. You can call my mother on the number you have.",
    status: "requested",
    requestedAt: ago(25),
  },
  {
    id: "unknown.person@example.com",
    institutionId: "demo",
    email: "unknown.person@example.com",
    note: "",
    status: "requested",
    requestedAt: ago(3 * 60),
  },
  {
    id: "a.campbell@example.com",
    institutionId: "demo",
    email: "a.campbell@example.com",
    note: "",
    status: "approved",
    requestedAt: ago(26 * 60),
    decidedAt: ago(2),
    linkSentAt: ago(2),
  },
  {
    id: "s.james@example.com",
    institutionId: "demo",
    email: "s.james@example.com",
    note: "",
    status: "approved",
    requestedAt: ago(30 * 60),
    decidedAt: ago(40),
    linkSentAt: ago(40),
    headsUpSentAt: ago(40),
  },
  {
    id: "m.brown@example.com",
    institutionId: "demo",
    email: "m.brown@example.com",
    note: "",
    status: "changed",
    requestedAt: ago(2 * 24 * 60),
    changedAt: ago(20 * 60),
  },
  {
    id: "k.thomas@example.com",
    institutionId: "demo",
    email: "k.thomas@example.com",
    note: "",
    status: "rejected",
    requestedAt: ago(3 * 24 * 60),
    decidedAt: ago(2 * 24 * 60),
    rejectedReason: "Could not confirm identity",
  },
];

export const DEMO_ACCOUNTS: Record<string, MatchedAccount | null> = {
  "jordan.reid@example.com": {
    uid: "d1",
    name: "Jordan Reid",
    role: "student",
  },
  "unknown.person@example.com": null,
  "a.campbell@example.com": {
    uid: "d2",
    name: "Alex Campbell",
    role: "regular_teacher",
    department: "Science",
  },
  "s.james@example.com": { uid: "d5", name: "Sam James", role: "student" },
  "m.brown@example.com": { uid: "d3", name: "Morgan Brown", role: "parent" },
  "k.thomas@example.com": { uid: "d4", name: "Kai Thomas", role: "student" },
};
