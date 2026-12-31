// Every word, link and image the landing page shows, in one place, so copy can be reviewed and changed without
// touching layout. OWNER REVIEW: all copy and claims are drafts until the owner signs them off. Claims stay within
// shipped features, and the privacy points within docs/compliance/PRIVACY_NOTICE.md (itself a draft in legal review),
// so re-check them before launch (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md, launch checklist).
//
// Images: screenshots of the public demo school (fictional data) live in public/landing/shots/ as
// `<shot>-<width>.webp` and `<shot>-dark-<width>.webp` (see components/Screenshot.tsx). Never use real school data.

// The copy is split into one file per section in content/ (LANDING_REDESIGN_SPEC.md, 12); this file is the one
// import point for components and tests.

export * from "./content/site";
export * from "./content/hero";
export * from "./content/features";
export * from "./content/steps";
export * from "./content/privacy";
export * from "./content/cta";
export * from "./content/register";
export * from "./content/workflows";
export * from "./content/import";
export * from "./content/included";
export * from "./content/faq";
export * from "./content/roles";
