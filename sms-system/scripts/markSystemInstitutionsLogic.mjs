// The pure part of mark-system-institutions.mjs: its flags and what it would write. Kept apart from the Firestore calls
// so the tests can run it.

export { SYSTEM_INSTITUTION_IDS } from "./deleteInstitutionLogic.mjs";

/** --key=<path> and --live; anything else is refused. */
export function parseMarkArgs(argv) {
  const opts = { keyPath: null, live: false };
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--live") opts.live = true;
    else if (arg.startsWith("--key="))
      opts.keyPath = arg.slice("--key=".length);
    else return { error: `Unrecognized argument: ${arg}` };
  }
  return { opts };
}

/**
 * One line per system id: "mark" when the record exists without `system: true`, "already" when it has it, and
 * "missing" when there is no such record (the script never creates one).
 *
 * @param {string[]} ids the system ids
 * @param {Map<string, { system?: unknown }>} records the existing records by id
 */
export function planSystemMarks(ids, records) {
  return ids.map((id) => {
    const record = records.get(id);
    if (!record) return { id, action: "missing" };
    return { id, action: record.system === true ? "already" : "mark" };
  });
}
