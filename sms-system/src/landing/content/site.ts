// The product name, links, screenshot names, the interface labels and the header menu.

import { DEMO_URL, OPERATOR_NAME } from "@/lib/publicLinks";

/** Working name, not final (internal note: LANDING_PAGE_INTENT.md section 2). One constant to change. */
export const PRODUCT_NAME = "Scholarch";

export { DEMO_URL, OPERATOR_NAME };

/** The app's sign-in page. Served by the app shell (dist/app.html) through the Vercel rewrite. */
export const LOGIN_URL = "/login";

/** The widths every desktop screenshot is saved at, for srcset (components/Screenshot.tsx). */
export const SHOT_WIDTHS = [800, 1600, 2560] as const;

/** Screenshot names in public/landing/shots/ (without theme or width). */
export type ShotName =
  | "dashboard"
  | "attendance"
  | "gradebook"
  | "report-cards"
  | "exams"
  | "lessons"
  // The step cards' purpose-made crops (4:3, 800x600 at the smallest width; LANDING_REDESIGN_SPEC.md 6.2, LR38).
  | "step-setup"
  | "step-people"
  | "step-register"
  // Each role's home page below the demo's header (16:10, 800x500 at the smallest width; 7.1, LR44).
  | "role-admin"
  | "role-teacher"
  | "role-parent"
  | "role-student";

export const ui = {
  skipLink: "Skip to content",
  mainNavLabel: "Main",
  menuOpen: "Menu",
  menuLabel: "Site menu",
  themeGroupLabel: "Colour theme",
  themeLabel: "Theme",
  themeOptions: {
    system: "Use device theme",
    light: "Light theme",
    dark: "Dark theme",
  },
  demo: "Try the demo",
  login: "Sign In",
  newTab: "(opens in a new tab)",
  brandHome: "back to top",
  footerNavLabel: "Footer",
  privacySoon: "Privacy notice (coming soon)",
  termsSoon: "Terms (coming soon)",
  designedBy: "Designed by",
  swipePrev: "Previous feature",
  swipeNext: "Next feature",
  swipeRegionLabel: "Features, swipe or use the arrow keys",
};

export const nav = [
  { label: "Features", href: "#features" },
  { label: "Workflows", href: "#workflows" },
  // How it works gave its place to Import (LR40, LR41); it is reached by scrolling.
  { label: "Import", href: "#import" },
  { label: "Privacy", href: "#privacy" },
  // The fifth and last link (LR43): the desktop pill holds five (section 4).
  { label: "FAQ", href: "#faq" },
];
