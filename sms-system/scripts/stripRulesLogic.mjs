// The Firestore rules as they are deployed (deployRulesText): firestore.rules without its whole-line comments, and with
// its own names shortened. Firebase refuses a ruleset whose source is over 256 KB, and the comments (the why of each
// check, and its rule-call count) are about a third of the file. It also refuses a release whose *compiled* rules pass
// 256,000 bytes, and the compiled form stores every name at every use: the full names cost about 35 KB of it
// (measured 2026-12-24, docs/firebase/firebase-rules.md). Comments and names stay in firestore.rules for whoever edits
// it; scripts/build-deploy-rules.mjs writes the copy that firebase.json deploys, and the rules tests run that same text
// (rules-tests/helpers.ts).

/**
 * The deployed copy must stay under this many bytes. Firebase compiles 1 byte of the shortened copy into about 1.55
 * (measured 2026-12-24), so this keeps the compiled rules near 250,000 bytes, under its 256,000 limit. The emulator
 * doesn't check that limit; only a release does.
 */
export const DEPLOY_RULES_MAX_BYTES = 161_000;

/**
 * Removes every line that holds only a comment, and turns runs of blank lines into one. A comment after code on the
 * same line stays, so nothing inside a rule (paths, strings, regular expressions) is ever touched.
 */
export function stripRuleComments(text) {
  const kept = text
    .split(/\r?\n/)
    .filter((line) => !/^\s*\/\//.test(line))
    .map((line) => line.replace(/\s+$/, ""));
  const out = [];
  for (const line of kept) {
    if (line === "" && out[out.length - 1] === "") continue;
    out.push(line);
  }
  return `${out.join("\n").trim()}\n`;
}

// Words of the rules language and its built-in names: never renamed, and never used as a short name.
const RESERVED = new Set(
  "rules_version service match allow if function return let true false null in is read write list create update delete request resource database exists existsAfter get getAfter duration timestamp math string int float bool path hashing latlng debug map list set map_diff number bytes constraint".split(
    " ",
  ),
);

const IDENT = /[A-Za-z_]\w*/y;

/** Where the string that opens at `start` ends (just past its closing quote). */
function stringEnd(text, start) {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length && text[i] !== quote) i += text[i] === "\\" ? 2 : 1;
  return i + 1;
}

/** Where the comment that opens at `start` ends: at its line break. */
function commentEnd(text, start) {
  const end = text.indexOf("\n", start);
  return end === -1 ? text.length : end;
}

/**
 * Each name in the text, with its position, outside strings and comments. `stripRuleComments` keeps a comment after
 * code, and a quote in one ("don't") must not open a string.
 */
function nameTokens(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === "'" || text[i] === '"') {
      i = stringEnd(text, i);
      continue;
    }
    if (text.startsWith("//", i)) {
      i = commentEnd(text, i);
      continue;
    }
    IDENT.lastIndex = i;
    const m = IDENT.exec(text);
    if (m) out.push({ at: i, name: m[0] });
    i += m ? m[0].length : 1;
  }
  return out;
}

/** The rules' own names: functions, their parameters, `let` names and match wildcards, but no word of the language. */
function ownNames(text) {
  const own = new Set();
  for (const m of text.matchAll(/\bfunction (\w+)\(([^)]*)\)/g)) {
    own.add(m[1]);
    for (const p of m[2].split(",")) own.add(p.trim());
  }
  for (const m of text.matchAll(/\blet (\w+)\s*=/g)) own.add(m[1]);
  for (const m of text.matchAll(/\{(\w+)(?:=\*\*)?\}/g)) own.add(m[1]);
  // A wildcard may share a built-in's name (`{path=**}` and `path()`): those stay, as does `{database}`.
  return new Set([...own].filter((name) => name && !RESERVED.has(name)));
}

const shortName = (n) => {
  let r = "";
  for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26))
    r = String.fromCharCode(97 + ((i - 1) % 26)) + r;
  return `z${r}`;
};

/** A short name for each used name, the most bytes saved first, skipping every name already in the text. */
function pickShortNames(uses, taken) {
  const byBytes = (a, b) =>
    uses.get(b) * b.length - uses.get(a) * a.length || (a < b ? -1 : 1);
  const names = {};
  let next = 0;
  for (const name of [...uses.keys()].sort(byBytes)) {
    let short = shortName(next++);
    while (taken.has(short)) short = shortName(next++);
    if (short.length < name.length) names[name] = short;
  }
  return names;
}

/**
 * Shortens the rules' own names (functions, parameters, `let` names and match wildcards) to `za`, `zb`, …, the most
 * used first, so the same text always gives the same copy. A name after "." (a field) or "/" (a path segment) and
 * anything inside a string stays as it is, and so does a name that is also a word of the rules language. Returns the
 * text and the map, for reading the deployed copy (`node scripts/build-deploy-rules.mjs` writes it next to it).
 */
export function shortenRuleNames(text) {
  const own = ownNames(text);
  const tokens = nameTokens(text);
  const hits = tokens.filter(
    (t) => own.has(t.name) && !/[./]/.test(text[t.at - 1] ?? ""),
  );
  const uses = new Map();
  for (const t of hits) uses.set(t.name, (uses.get(t.name) ?? 0) + 1);
  const names = pickShortNames(
    uses,
    new Set([...tokens.map((t) => t.name), ...RESERVED]),
  );
  let out = "";
  let last = 0;
  for (const t of hits.filter((h) => names[h.name])) {
    out += text.slice(last, t.at) + names[t.name];
    last = t.at + t.name.length;
  }
  return { text: out + text.slice(last), names };
}

/** The text firebase.json deploys and the rules tests run: comments stripped, names shortened. */
export function deployRulesText(source) {
  return shortenRuleNames(stripRuleComments(source)).text;
}
