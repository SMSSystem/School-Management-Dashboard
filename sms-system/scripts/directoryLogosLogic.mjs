// Pure decisions for scripts/backfill-directory-logos.mjs (no I/O, so they can be unit tested from
// src/lib/__tests__/directoryLogo.test.ts). The logo copy rules repeat src/lib/directoryLogo.ts, which the app
// uses; that test keeps the two in step.
import { createHash } from "node:crypto";

/** The longest side of the directory's logo copy, in pixels (DIRECTORY_LOGO_PX in src/lib/directoryLogo.ts). */
export const DIRECTORY_LOGO_PX = 128;
/** WebP quality of the copy, 0 to 1 (DIRECTORY_LOGO_QUALITY in src/lib/directoryLogo.ts). */
export const DIRECTORY_LOGO_QUALITY = 0.85;
/** Refuse a run that would read more institution documents than this, unless raised. */
export const DEFAULT_MAX_READS = 1000;
/** Documents in `institutions` that are not schools (the same three as the other institution scripts). */
export const NON_INSTITUTION_IDS = ["_placeholder", "_platform", "master"];
/** The updatedBy value of every entry this script writes. */
export const UPDATED_BY = "backfill-directory-logos-script";

const VALUE_FLAGS = {
  "--key": "keyPath",
  "--project": "project",
  "--institution-id": "institutionId",
  "--max-reads": "maxReads",
  "--create": "create",
};
/** How a flag's text becomes its value; flags not listed keep the text. */
const FLAG_VALUES = {
  maxReads: Number,
  create: (text) =>
    text
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
};
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

/** The first 16 hex digits of the SHA-256 of the full logo, or null for no logo (logoFingerprint in the app). */
export function logoFingerprint(logoUrl) {
  if (!logoUrl) return null;
  return createHash("sha256")
    .update(logoUrl, "utf8")
    .digest("hex")
    .slice(0, 16);
}

/** A base64 data URL's type and bytes, or null for anything else (a link, a non-base64 data URL). */
export function parseDataUrl(url) {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(
    typeof url === "string" ? url : "",
  );
  return match
    ? { mime: match[1], bytes: Buffer.from(match[2], "base64") }
    : null;
}

/** A data URL of the given type and bytes. */
export function toDataUrl(mime, bytes) {
  return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** The copy to store: the smaller of the copy and the original, as the app does. */
export function chooseCopy(original, copy) {
  return copy && copy.length < original.length ? copy : original;
}

/** A stored logo, or null when there is none. */
const logoOf = (inst) =>
  (typeof inst.logoUrl === "string" && inst.logoUrl) || null;
/** A stored name trimmed, or "" when there is none. */
const nameOf = (value) => (typeof value === "string" ? value.trim() : "");

/** What to do for one school: "create", "update", "missing", "unchanged" or "skipped", with the item to record. */
function planOne(inst, entry, create) {
  const logoUrl = logoOf(inst);
  if (entry) {
    if ((entry.logoSource ?? null) === logoFingerprint(logoUrl))
      return { kind: "unchanged" };
    const name = nameOf(entry.name) || nameOf(inst.name) || inst.id;
    return { kind: "update", item: { id: inst.id, name, logoUrl } };
  }
  const name = nameOf(inst.name);
  if (!create.has(inst.id))
    return { kind: "missing", item: { id: inst.id, name: name || inst.id } };
  if (!name)
    return {
      kind: "skipped",
      item: { id: inst.id, reason: "the institution has no name" },
    };
  return { kind: "create", item: { id: inst.id, name, logoUrl } };
}

/** Why each id given to --create was not used: no such school, or it already has an entry. */
function unusedCreates({ institutions, entries, create }) {
  const known = new Set(institutions.map((i) => i.id));
  return [...create]
    .filter((id) => !known.has(id) || entries.has(id))
    .map((id) => ({
      id,
      reason: known.has(id)
        ? "it already has an entry"
        : "no such institution was read",
    }));
}

/**
 * What to write for each school.
 *  - update: an entry whose logoSource does not match the school's current logo gets a new copy;
 *  - create: a school with no entry gets one, not taking registrations, ONLY when its id was given with
 *    --create. A school can lack an entry on purpose: disable-seed-accounts.mjs removed the bulk-seed
 *    school's to take it off the public login page, and delete-real-institution.mjs removes the entry first
 *    and the school last, over several days. So a missing entry is reported, never created unasked;
 *  - missing: a school with no entry that was not named, listed for the owner to decide;
 *  - skipped: a named school without a usable name (the login list sorts by name), which needs fixing by hand;
 *  - unusedCreates: ids given to --create that name no school read, or a school that already has an entry.
 * The documents in `institutions` that are not schools are left out.
 */
export function planDirectoryLogos({ institutions, entries, create = [] }) {
  const wanted = new Set(create);
  const plan = {
    create: [],
    update: [],
    missing: [],
    unchanged: 0,
    skipped: [],
  };
  for (const inst of institutions) {
    if (NON_INSTITUTION_IDS.includes(inst.id)) continue;
    const { kind, item } = planOne(inst, entries.get(inst.id), wanted);
    if (kind === "unchanged") plan.unchanged += 1;
    else plan[kind].push(item);
  }
  plan.unusedCreates = unusedCreates({ institutions, entries, create: wanted });
  return plan;
}

/** Applies one flag to opts; returns "help", an error message, or null. */
function applyFlag(opts, arg) {
  if (arg === "--help" || arg === "-h") return "help";
  if (arg === "--apply") {
    opts.apply = true;
    return null;
  }
  const [flag, ...rest] = arg.split("=");
  const field = VALUE_FLAGS[flag];
  if (!field || rest.length === 0) return `Unrecognized argument: ${arg}`;
  const value = rest.join("=");
  opts[field] = (FLAG_VALUES[field] ?? String)(value);
  return null;
}

/** Each check on the parsed flags: when `bad` holds, the run stops with `message`. */
const OPT_CHECKS = [
  {
    bad: (o) => !o.keyPath || !o.project,
    message: "Both --key and --project are required.",
  },
  {
    bad: (o) => o.institutionId !== null && !ID_RE.test(o.institutionId),
    message: "--institution-id must be a single institution id.",
  },
  {
    bad: (o) => !Number.isInteger(o.maxReads) || o.maxReads < 1,
    message: "--max-reads must be a whole number of at least 1.",
  },
];

/** What is wrong with parsed flags, or null. */
function invalidOpts(opts) {
  const failed = OPT_CHECKS.find((check) => check.bad(opts));
  return failed ? failed.message : invalidCreate(opts.create);
}

/** What is wrong with the ids given to --create, or null. */
function invalidCreate(create) {
  const bad = create.find((id) => !ID_RE.test(id));
  if (bad !== undefined) return `--create: "${bad}" is not an institution id.`;
  const system = create.find((id) => NON_INSTITUTION_IDS.includes(id));
  if (system) return `--create: "${system}" is not a school.`;
  return null;
}

/** The parsed flags: { opts } | { help } | { error }. */
export function parseBackfillArgs(argv) {
  const opts = {
    keyPath: null,
    project: null,
    apply: false,
    institutionId: null,
    maxReads: DEFAULT_MAX_READS,
    create: [],
  };
  for (const arg of argv) {
    const result = applyFlag(opts, arg);
    if (result === "help") return { help: true };
    if (result) return { error: result };
  }
  const error = invalidOpts(opts);
  return error ? { error } : { opts };
}

/** Why a run must stop before reading the institutions, or null. Each document is one read. */
export function readGuard(count, maxReads) {
  return count > maxReads
    ? `This run would read ${count} institution documents, above --max-reads=${maxReads}. Run one school with --institution-id, or raise --max-reads.`
    : null;
}
