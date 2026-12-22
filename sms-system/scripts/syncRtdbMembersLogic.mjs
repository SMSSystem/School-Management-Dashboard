// The decisions of sync-rtdb-members.mjs, kept free of Firebase so they can be tested. A membership record
// (members/{uid} = { institutionId, admin? }) lets an account reach its school's large files in the Realtime Database;
// src/lib/membershipLogic.ts builds the same records in the app.

export const DEFAULT_MAX_READS = 5000;
const VALUE_FLAGS = {
  "--key": "keyPath",
  "--project": "project",
  "--institution-id": "institutionId",
  "--database-url": "databaseUrl",
  "--max-reads": "maxReads",
};
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

const ADMIN_ROLES = new Set(["institution_admin", "super_admin"]);

/** The record a users document should have, or null when it should have none (no role, or inactive). */
export function wantedRecord(user) {
  if (!user || typeof user.role !== "string" || !user.role) return null;
  if (user.status === "inactive") return null;
  const institutionId = user.role === "super_admin" ? "*" : user.institutionId;
  if (
    typeof institutionId !== "string" ||
    !(institutionId === "*" || ID_RE.test(institutionId))
  )
    return null;
  return ADMIN_ROLES.has(user.role)
    ? { institutionId, admin: true }
    : { institutionId };
}

const same = (a, b) =>
  !!a &&
  !!b &&
  a.institutionId === b.institutionId &&
  (a.admin === true) === (b.admin === true);

/**
 * What to change so the records match the users documents.
 *   users: Map of uid -> { role, institutionId, status } (only the users this run read).
 *   members: the stored records, { uid: record } (only those this run may touch).
 * Returns { write: { uid: record }, remove: [uid], unchanged } . A record whose user was not read is removed only
 * when `complete` is set, that is, when every users document in scope was read.
 */
export function memberPlan({ users, members, complete }) {
  const write = {};
  const remove = [];
  let unchanged = 0;
  for (const [uid, user] of users) {
    const wanted = wantedRecord(user);
    const stored = members[uid];
    if (wanted && !same(wanted, stored)) write[uid] = wanted;
    else if (!wanted && stored) remove.push(uid);
    else if (wanted) unchanged++;
  }
  if (complete) {
    for (const uid of Object.keys(members)) {
      if (!users.has(uid)) remove.push(uid);
    }
  }
  return { write, remove: remove.sort(), unchanged };
}

/** The multi-path updates that apply a plan, at most `size` paths each. */
export function planUpdates(plan, size = 200) {
  const entries = [
    ...Object.entries(plan.write).map(([uid, record]) => [
      `members/${uid}`,
      record,
    ]),
    ...plan.remove.map((uid) => [`members/${uid}`, null]),
  ];
  const updates = [];
  for (let i = 0; i < entries.length; i += size)
    updates.push(Object.fromEntries(entries.slice(i, i + size)));
  return updates;
}

/** Parses the flags. Returns { opts } | { help: true } | { error }. */
export function parseSyncArgs(argv) {
  const opts = {
    keyPath: null,
    project: null,
    apply: false,
    institutionId: null,
    maxReads: DEFAULT_MAX_READS,
    databaseUrl: null,
  };
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--apply") {
      opts.apply = true;
      continue;
    }
    const [flag, ...rest] = arg.split("=");
    const field = VALUE_FLAGS[flag];
    if (!field || rest.length === 0)
      return { error: `Unrecognized argument: ${arg}` };
    const value = rest.join("=");
    opts[field] = field === "maxReads" ? Number(value) : value;
  }
  const error = invalidOpts(opts);
  return error ? { error } : { opts };
}

/** What is wrong with parsed flags, or null. */
function invalidOpts(opts) {
  if (!opts.keyPath || !opts.project)
    return "Both --key and --project are required.";
  if (opts.institutionId !== null && !ID_RE.test(opts.institutionId)) {
    return "--institution-id must be a single institution id.";
  }
  if (!Number.isInteger(opts.maxReads) || opts.maxReads < 1) {
    return "--max-reads must be a whole number of at least 1.";
  }
  return null;
}

/** Why a run must stop before reading the users, or null. Counted documents cost one read each. */
export function readGuard(count, maxReads) {
  return count > maxReads
    ? `This run would read ${count} users documents, above --max-reads=${maxReads}. Run one school at a time with --institution-id, or raise --max-reads.`
    : null;
}
