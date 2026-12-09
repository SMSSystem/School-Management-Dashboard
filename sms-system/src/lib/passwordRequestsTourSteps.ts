import type { Step } from "nextstepjs";
import { pageTourStep } from "./pageTourStep";
import type { Role } from "@/types/people";

// The Password requests page's tour (internal/regarding-forgot-password-feat/FORGOT_PASSWORD_SPEC.md §15). It starts
// only from the page's "Take a tour" button, which shows once the switch bar, the tabs and (for administrators) this
// month's email count have loaded. Only those are spotlit. A request row, Approve, Reject and the email buttons exist
// only on some tabs and only when there are requests, so they are explained in centred steps and the tour works with an
// empty list. The super admin's page opens on "Administrator accounts", which has no switch bar or count, so those are
// centred for them too. The steps come from the role alone, as useTourSteps builds every tour.

const step = pageTourStep;

const INTRO = {
  admin: step(
    "Password requests",
    "When someone forgets their password, they can ask your school for a link to choose a new one from the sign-in page. Their request comes here. You check it is really them, then approve or reject it.",
  ),
  super: step(
    "Password requests",
    "When someone forgets their password, they can ask their school for a link to choose a new one. Each school's administrators handle their own requests; you approve requests for administrator accounts, and can see any school's.",
  ),
  spectator: step(
    "Password requests",
    "When someone forgets their password, they can ask the school for a link to choose a new one. You can see the school's requests here; only administrators act on them.",
  ),
};

const SWITCH = {
  admin: step(
    "Open or close requests",
    "Requests from the sign-in page are closed until you open them here (or on Institution Profile). Close them again at any time; requests already received are not affected.",
    "#tour-pwreq-switch",
    "bottom-left",
  ),
  super: step(
    "Open or close requests",
    "Pick a school above to see its requests and whether its sign-in page takes them. With a school picked, you can open or close its requests here.",
  ),
  spectator: step(
    "Open or closed",
    "Shows whether people can ask for a password change from the sign-in page.",
    "#tour-pwreq-switch",
    "bottom-left",
  ),
};

const QUOTA = {
  admin: step(
    "Emails this month",
    "The school's own emails (the heads-up and the notice, with sign-in emails) come from a plan of 200 a month. This line counts the ones sent so far.",
    "#tour-pwreq-quota",
    "bottom-left",
  ),
  super: step(
    "Emails this month",
    "With a school picked, a line shows how many of its 200 emails a month have been sent.",
  ),
};

const TABS = {
  admin: step(
    "Where each request is",
    "Waiting: not handled yet. Link sent: approved, the link is on its way. Changed: the password was changed. Done: rejected or notified. After 7 days a request is hidden and deleted.",
    "#tour-pwreq-tabs",
    "bottom-left",
  ),
  super: step(
    "Where each request is",
    "Waiting, Link sent, Changed and Done, for the school you picked or for Administrator accounts across all schools. Requests are deleted after 7 days.",
    "#tour-pwreq-tabs",
    "bottom-left",
  ),
  spectator: step(
    "Where each request is",
    "Waiting: not handled yet. Link sent: a link is on its way. Changed: the password was changed. Done: closed. Requests are deleted after 7 days.",
    "#tour-pwreq-tabs",
    "bottom-left",
  ),
};

const ROW = step(
  "Each request",
  'A request shows the email address, the person\'s message, when it came in and the account it matches. "No account with this address" means no account here uses that sign-in address, so the request can only be rejected.',
);

const APPROVE = step(
  "Approving",
  "Approve only once you are sure it is the account's owner: in person, or by calling back on the number your school has on file, never a number in the message. Firebase then emails a one-time link to the account's own address, and the school's heads-up says it is on its way.",
);

const REJECT = step(
  "Rejecting",
  "Reject sends nothing. Use it when you can't confirm who asked, or the person no longer needs a new password.",
);

const AFTER = step(
  "After approving",
  'Link sent rows can resend the link (every 5 minutes at most) or send the heads-up. When the password has changed, Send notice emails a "was this you?" note. Each person gets at most 12 of these emails in all, and one heads-up a day.',
);

/** The steps for this person's role. */
export function passwordRequestsTourSteps(
  role: Role | null | undefined,
): Step[] {
  switch (role) {
    case "institution_admin":
      return [
        INTRO.admin,
        SWITCH.admin,
        QUOTA.admin,
        TABS.admin,
        ROW,
        APPROVE,
        REJECT,
        AFTER,
      ];
    case "super_admin":
      return [
        INTRO.super,
        SWITCH.super,
        QUOTA.super,
        TABS.super,
        ROW,
        APPROVE,
        REJECT,
        AFTER,
      ];
    case "spectator":
      return [INTRO.spectator, SWITCH.spectator, TABS.spectator, ROW];
    default:
      return [];
  }
}
