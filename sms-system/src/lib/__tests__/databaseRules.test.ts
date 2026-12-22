import { describe, expect, it } from 'vitest';
import raw from '../../../database.rules.json?raw';

// database.rules.json guards two things: the single-session lock (/sessions) and
// the large-attachment store (/files, /usage, /config; docs/miscellaneous-specs/
// LARGE_ATTACHMENTS_RTDB_SPEC.md sections 4 and 6, LESSON_NOTE_12_FILES_SPEC.md sections 6 and 7). This reads the file as data
// and pins the properties the design depends on, in the normal `npm test`. How the
// database evaluates a multi-path write is tested against the emulator in
// rules-tests/rtdbFiles.rules.test.ts (`npm run test:rules`).
// When you deliberately change these rules, update both.

type Node = Record<string, unknown>;
const rules = (JSON.parse(raw) as { rules: Node }).rules;

const files = rules.files as Node;
const blob = (files.$institutionId as Node).$blobKey as Node;
const usage = rules.usage as Node;
const instCounter = ((usage.institutions as Node).$institutionId as Node).bytes as Node;
const totalCounter = (usage.total as Node).bytes as Node;
const downloads = (usage.downloads as Node).$month as Node;
const schoolDownloads = ((downloads.institutions as Node).$institutionId as Node).bytes as Node;
const totalDownloads = (downloads.total as Node).bytes as Node;
const config = rules.config as Node;

const blobWrite = blob['.write'] as string;
const MEMBER_GATE = "root.child('members/' + auth.uid + '/institutionId').val() === $institutionId";
const member = (rules.members as Node).$uid as Node;
const blobValidate = blob['.validate'] as string;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MIME_RE =
  /^(application\/pdf|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|presentationml\.presentation)|image\/(jpeg|png|webp))$/;

// The regex literal inside a rule expression, as a JS RegExp, found by its anchor.
function regexAfter(expr: string, needle: string): RegExp {
  const start = expr.indexOf(needle);
  expect(start, `${needle} not found`).toBeGreaterThan(-1);
  const open = expr.indexOf('/^', start);
  const close = expr.indexOf('$/', open);
  return new RegExp(expr.slice(open + 1, close + 1));
}

describe('top level', () => {
  it('denies everything by default', () => {
    expect(rules['.read']).toBe(false);
    expect(rules['.write']).toBe(false);
  });

  it('only knows sessions, members, files, usage and config', () => {
    expect(Object.keys(rules).filter((k) => !k.startsWith('.')).sort()).toEqual([
      'config',
      'files',
      'members',
      'sessions',
      'usage',
    ]);
  });
});

describe('sessions (single-session lock) is unchanged', () => {
  const s = (rules.sessions as Node).$uid as Node;
  it('is private to its owner', () => {
    expect(s['.read']).toBe('auth != null && auth.uid === $uid');
    expect(s['.write']).toBe('auth != null && auth.uid === $uid');
  });
  it('keeps its shape validation', () => {
    expect(s['.validate']).toContain("newData.hasChildren(['sessionId', 'startedAt'])");
    expect((s.$other as Node)['.validate']).toBe(false);
  });
});

describe('files: no listing', () => {
  it('has no read or write rule above the individual blob', () => {
    expect(files['.read']).toBeUndefined();
    expect(files['.write']).toBeUndefined();
    const inst = files.$institutionId as Node;
    expect(inst['.read']).toBeUndefined();
    expect(inst['.write']).toBeUndefined();
  });

  it('reads a blob by exact path for a member of its school (capability key, D3/D4, and D12), unless reads are paused', () => {
    expect(blob['.read']).toBe(
      "auth != null && " + MEMBER_GATE + " && root.child('config/largeFileReadsPaused').val() !== true",
    );
  });

  it('writes a blob only as a member of its school', () => {
    expect(blobWrite.startsWith(`auth != null && ${MEMBER_GATE} && `)).toBe(true);
  });
});

describe('files: create or delete only', () => {
  it('requires sign-in', () => {
    expect(blobWrite.startsWith('auth != null && ')).toBe(true);
  });

  it('changes one file per write: both change markers must name this file, written now', () => {
    const root = 'newData.parent().parent().parent()';
    expect(blobWrite).toContain(`${root}.child('usage/changes/' + $institutionId + '/key').val() === $blobKey`);
    expect(blobWrite).toContain(`${root}.child('usage/changes/' + $institutionId + '/at').val() === now`);
    expect(blobWrite).toContain(`${root}.child('usage/totalChange/key').val() === $blobKey`);
    expect(blobWrite).toContain(`${root}.child('usage/totalChange/institutionId').val() === $institutionId`);
    expect(blobWrite).toContain(`${root}.child('usage/totalChange/at').val() === now`);
  });

  it('allows creating a blob that does not exist and deleting one that does', () => {
    expect(blobWrite).toContain('!data.exists() && newData.exists()');
    expect(blobWrite).toContain('data.exists() && !newData.exists()');
  });

  it('never allows replacing an existing blob (no branch with both existing)', () => {
    expect(blobWrite).not.toMatch(/(?<!!)data\.exists\(\) && newData\.exists\(\)/);
  });

  it('ties both counters to the blob size on create and on delete', () => {
    for (const path of ["'usage/institutions/' + $institutionId + '/bytes'", "'usage/total/bytes'"]) {
      const post = `newData.parent().parent().parent().child(${path}).val() ==`;
      expect(blobWrite.split(post).length - 1, path).toBe(2); // create + delete
    }
    // each counter grows by the new size on create ...
    expect(blobWrite.split(") + newData.child('size').val()").length - 1).toBe(2);
    // ... and shrinks by the old size on delete (floored at 0)
    expect(blobWrite.split(" - data.child('size').val() : 0)").length - 1).toBe(2);
  });
});

describe('files: the write switch', () => {
  const PAUSED = "root.child('config/largeFileWritesPaused').val() !== true";

  it('stops a new file', () => {
    expect(blobWrite).toContain(`!data.exists() && newData.exists() && ${PAUSED}`);
  });

  it('never stops a delete, so space can still be freed', () => {
    expect(blobWrite.split(PAUSED).length - 1).toBe(1);
    expect(blobWrite.slice(blobWrite.indexOf('data.exists() && !newData.exists()'))).not.toContain(PAUSED);
  });
});

describe('files: what a blob must look like', () => {
  it('may be deleted (an empty write validates)', () => {
    expect(blobValidate.startsWith('!newData.exists() || (')).toBe(true);
  });

  it('has exactly the five known fields, each typed', () => {
    expect(blobValidate).toContain("newData.hasChildren(['dataUrl', 'size', 'mimeType', 'uploadedAt', 'uploadedBy'])");
    expect((blob.$other as Node)['.validate']).toBe(false);
    expect((blob.dataUrl as Node)['.validate']).toBe('newData.isString()');
    expect((blob.size as Node)['.validate']).toBe('newData.isNumber()');
    expect((blob.mimeType as Node)['.validate']).toBe('newData.isString()');
    expect((blob.uploadedAt as Node)['.validate']).toBe('newData.isNumber()');
    expect((blob.uploadedBy as Node)['.validate']).toBe('newData.isString()');
  });

  it('keys the blob by a lower-case UUID (not a guessable push id)', () => {
    const re = regexAfter(blobValidate, '$blobKey.matches(');
    expect(re.source).toBe(UUID_RE.source);
    expect(re.test('3b1ab39c-1c4e-4f0a-9d3e-0123456789ab')).toBe(true);
    expect(re.test('-NxYz123abcdefghij')).toBe(false); // a push id
    expect(re.test('3B1AB39C-1C4E-4F0A-9D3E-0123456789AB')).toBe(false);
    expect(re.test('../sessions')).toBe(false);
  });

  it('allows only the six attachment MIME types', () => {
    const re = regexAfter(blobValidate, "newData.child('mimeType').val().matches(");
    expect(re.source).toBe(MIME_RE.source);
    for (const ok of [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/jpeg',
      'image/png',
      'image/webp',
    ]) {
      expect(re.test(ok), ok).toBe(true);
    }
    for (const bad of ['text/html', 'image/svg+xml', 'application/pdf2', 'application/zip', '']) {
      expect(re.test(bad), bad).toBe(false);
    }
  });

  it('requires the data URL to start with its own MIME type', () => {
    expect(blobValidate).toContain(
      "newData.child('dataUrl').val().beginsWith('data:' + newData.child('mimeType').val() + ';base64,')",
    );
  });

  it('caps the file at 5 MiB and the data URL at 7,000,000 characters', () => {
    expect(blobValidate).toContain("newData.child('size').val() <= 5242880");
    expect(blobValidate).toContain("newData.child('size').val() > 0");
    expect(blobValidate).toContain("newData.child('dataUrl').val().length <= 7000000");
    expect(5 * 1024 * 1024).toBe(5242880);
  });

  it('lets a maximum-size file through both size checks', () => {
    const size = 5 * 1024 * 1024;
    const longestPrefix = 'data:application/vnd.openxmlformats-officedocument.presentationml.presentation;base64,';
    const dataUrlLength = longestPrefix.length + Math.ceil(size / 3) * 4;
    expect(dataUrlLength).toBeLessThanOrEqual(7_000_000);
    expect(dataUrlLength).toBeLessThanOrEqual((size * 4) / 3 + 100);
  });

  it('rejects a data URL much longer than its declared size (budget dodge)', () => {
    expect(blobValidate).toContain("newData.child('dataUrl').val().length <= newData.child('size').val() * 4 / 3 + 100");
  });

  it('stamps the server time and the uploader', () => {
    expect(blobValidate).toContain("newData.child('uploadedAt').val() === now");
    expect(blobValidate).toContain("newData.child('uploadedBy').val() === auth.uid");
  });

  it('bounds the institution id used in the path', () => {
    expect(blobValidate).toContain('$institutionId.length > 0 && $institutionId.length <= 128');
  });
});

describe('usage counters', () => {
  it('are readable by signed-in users and never deleted', () => {
    for (const c of [instCounter, totalCounter]) {
      expect(c['.read']).toBe('auth != null');
      expect(c['.write']).toMatch(/^auth != null && newData\.exists\(\) && /);
    }
  });

  it('move only with a change marker from the same write, naming a file that write creates or deletes', () => {
    const inst = instCounter['.write'] as string;
    expect(inst).toContain("child('usage/changes/' + $institutionId + '/at').val() === now");
    expect(inst).toContain('.exists() !== ');
    const total = totalCounter['.write'] as string;
    expect(total).toContain("child('usage/totalChange/at').val() === now");
    expect(total).toContain('.exists() !== ');
  });

  it('check each change marker: written now, a valid key, and a file whose existence flips', () => {
    const change = (usage.changes as Node).$institutionId as Node;
    const totalChange = usage.totalChange as Node;
    for (const m of [change, totalChange]) {
      expect(m['.write']).toBe('auth != null && newData.exists()');
      const v = m['.validate'] as string;
      expect(v).toContain("newData.child('at').val() === now");
      expect(regexAfter(v, ".matches(").source).toBe(UUID_RE.source);
      expect(v).toContain('.exists() !== ');
      expect(m.$other).toEqual({ '.validate': false });
    }
  });

  it('cap an institution at 200 MB and all institutions at 700 MB', () => {
    expect(instCounter['.validate']).toBe('newData.isNumber() && newData.val() >= 0 && newData.val() <= 200000000');
    expect(totalCounter['.validate']).toBe('newData.isNumber() && newData.val() >= 0 && newData.val() <= 700000000');
  });

  it('keep the global ceiling, stored as base64, below the 1 GB Spark limit', () => {
    expect((700_000_000 * 4) / 3).toBeLessThan(1_000_000_000);
  });

  it('use separate branches so a wildcard never applies to the global counter', () => {
    expect(Object.keys(usage).sort()).toEqual(['changes', 'downloads', 'institutions', 'total', 'totalChange']);
    expect(Object.keys(usage.institutions as Node)).toEqual(['$institutionId']);
  });
});

describe('monthly download counters', () => {
  const RISES = "newData.isNumber() && newData.val() === (data.exists() ? data.val() : 0) + ";
  const reader = (downloads.readers as Node).$uid as Node;

  it('are readable by signed-in users and never deleted', () => {
    for (const c of [schoolDownloads, totalDownloads]) {
      expect(c['.read']).toBe('auth != null');
      expect(c['.write']).toMatch(/^auth != null && newData\.exists\(\) && /);
    }
  });

  it("rise only by the step in this account's reader record, written in the same update", () => {
    for (const c of [schoolDownloads, totalDownloads]) {
      expect(c['.validate']).toContain(RISES);
      expect(c['.validate']).toContain("'/readers/' + auth.uid + '/step').val()");
      expect(c['.write']).toContain("'/readers/' + auth.uid + '/at').val() === now");
    }
    expect(schoolDownloads['.write']).toContain("+ '/institutionId').val() === $institutionId");
    expect(Math.ceil((5 * 1024 * 1024 * 4) / 3) + 100).toBeLessThanOrEqual(7_100_000);
  });

  it("keep each account's reader record its own, tied to a stored file and capped at 500 MB an hour", () => {
    expect(reader['.read']).toBe('auth != null && auth.uid === $uid');
    expect(reader['.write']).toBe(
      "auth != null && auth.uid === $uid && newData.exists() && newData.child('institutionId').val() === root.child('members/' + auth.uid + '/institutionId').val()",
    );
    const v = reader['.validate'] as string;
    expect(v).toContain("newData.child('at').val() === now");
    expect(v).toContain("+ '/size').isNumber()");
    expect(v).toContain('* 4 / 3 + 100');
    expect(v).toContain('=== 7100000');
    expect(v).toContain('>= 3600000');
    expect(v).toContain('<= 500000000');
    expect(reader.$other).toEqual({ '.validate': false });
  });

  it('check the month on the counters themselves, since a parent .validate does not run for a child write', () => {
    expect(downloads['.validate']).toBeUndefined();
    for (const c of [schoolDownloads, totalDownloads]) {
      const re = regexAfter(c['.validate'] as string, '$month.matches(');
      expect(re.test('2026-11')).toBe(true);
      expect(re.test('2026-13')).toBe(false);
      expect(re.test('2026-1')).toBe(false);
      expect(re.test('../total')).toBe(false);
    }
  });

  it('bound the institution id used in the path', () => {
    expect(schoolDownloads['.validate']).toContain('$institutionId.length > 0 && $institutionId.length <= 128');
  });
});

describe('kill switches', () => {
  it('are readable by signed-in users and writable by nobody, so only the Admin SDK can set them', () => {
    expect(Object.keys(config).sort()).toEqual(['largeFileReadsPaused', 'largeFileWritesPaused']);
    for (const flag of Object.values(config) as Node[]) {
      expect(flag['.read']).toBe('auth != null');
      expect(flag['.write']).toBe(false);
    }
  });
});

describe('members: membership records (D12, membership only)', () => {
  const MY_SCHOOL = "root.child('members/' + auth.uid + '/institutionId').val()";

  it('are written only by an admin, never by the account itself', () => {
    const w = member['.write'] as string;
    expect(w.startsWith("auth != null && auth.uid !== $uid && root.child('members/' + auth.uid + '/admin').val() === true && ")).toBe(true);
    // a platform admin writes any; a school admin only records of their own school, before and after
    expect(w).toContain(`${MY_SCHOOL} === '*'`);
    expect(w).toContain(`data.child('institutionId').val() === ${MY_SCHOOL}`);
    expect(w).toContain(`newData.child('institutionId').val() === ${MY_SCHOOL}`);
  });

  it('are read by the account itself and its school admins', () => {
    expect(member['.read']).toContain('auth.uid === $uid');
    expect(member['.read']).toContain(`${MY_SCHOOL} === data.child('institutionId').val()`);
  });

  it('hold a school and an optional admin flag, nothing else', () => {
    expect(member['.validate']).toContain("newData.hasChildren(['institutionId'])");
    expect((member.admin as Node)['.validate']).toBe('newData.val() === true');
    expect((member.$other as Node)['.validate']).toBe('false');
  });
});
