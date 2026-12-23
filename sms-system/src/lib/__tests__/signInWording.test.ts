import { describe, expect, it } from "vitest";

// The words the app shows for signing in and out ("Words we use" in CONTRIBUTING.md): the verbs are "sign in" and
// "sign out", buttons read Sign In and Sign Out, and "login" is only a noun ("the login page", "Last login"). This
// test reads every source file and fails on "Logout", "Log in", "Log out" or a "Login" label coming back.

// Every source file except the tests, as text. (Keys are relative to this folder.)
// Fallow would count this raw-text glob as importing every file, so this test is in ignorePatterns in .fallowrc.json.
const sources = import.meta.glob(
  ["../../**/*.{ts,tsx}", "!../../**/__tests__/**"],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
) as Record<string, string>;

// Comments may name the old words (or code such as useLogout), so they are taken out first. Strings are matched
// first so that a "//" inside one (a URL) is not read as a comment; single- and double-quoted strings end at the
// line, so an apostrophe in JSX text doesn't swallow the lines after it.
const COMMENT_OR_STRING =
  /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;

function withoutComments(src: string): string {
  return src.replace(
    COMMENT_OR_STRING,
    (_match, str: string | undefined) => str ?? "",
  );
}

// Case matters: "Logout" and "Log in" are words, while useLogout, handleLogout and the LogOut icon are code names
// (no word boundary before the L, or a capital O), and "login" alone is the allowed noun.
const FORBIDDEN: { name: string; re: RegExp }[] = [
  { name: "Logout", re: /\bLogout\b/ },
  { name: "Log out", re: /\b[Ll]og[ -][Oo]ut\b/ },
  { name: "Log in", re: /\b[Ll]og[ -][Ii]n\b/ },
  { name: "Logged in / out", re: /\b[Ll]ogged (?:in|out)\b/ },
  { name: "a Login label", re: /(?:>|\/>)[^<>{}]*\bLogin\s*<|["'`]Login["'`]/ },
  // A button label is Sign In or Sign Out; sentences such as "Sign in to the Portal" keep their small letters.
  {
    name: "a Sign in/out button in sentence case",
    re: />\s*Sign (?:in|out)(?: anyway)?\s*</,
  },
];

function offences(src: string): string[] {
  const text = withoutComments(src);
  return FORBIDDEN.filter(({ re }) => re.test(text)).map(({ name }) => name);
}

describe("sign in / sign out wording", () => {
  it("reads the source files", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
  });

  it.each([
    ['<span className="hidden sm:inline">Logout</span>', ["Logout"]],
    ['label: "Log in",', ["Log in"]],
    ["'Log out of every device'", ["Log out"]],
    ["`You are logged in as ${name}`", ["Logged in / out"]],
    ['<LogIn className="w-4 h-4" /> Login\n</button>', ["a Login label"]],
    ["<a>← Back to Login</a>", ["a Login label"]],
    [
      "<button>\n  Sign out\n</button>",
      ["a Sign in/out button in sentence case"],
    ],
    [
      "<button>Sign out anyway</button>",
      ["a Sign in/out button in sentence case"],
    ],
  ])("flags %s", (src, expected) => {
    expect(offences(src)).toEqual(expected);
  });

  it.each([
    '<Field label="Last login" value={x} />',
    'subtitle="Recent logins and profile updates."',
    "if (code === 'auth/requires-recent-login') {}",
    "const { handleLogout } = useLogout(); useInactivityLogout();",
    'import { LogOut } from "lucide-react"; <LogOut className="w-3.5 h-3.5" />',
    "// the header's Logout button, in a comment",
    "{/* Logout */}",
    'const url = "https://example.com/login"; // then Log in',
    '<span className="hidden sm:inline">Sign Out</span>',
    'useState<"choice" | "login">("choice")',
    'intro="Sign in to an existing account, or register as a new student"',
    "throw new BlobStoreError('Sign in again to download this file.');",
    "<p>Sign in to see your classes.</p>",
    "<button>Sign Out Anyway</button>",
  ])("allows %s", (src) => {
    expect(offences(src)).toEqual([]);
  });

  it("no source file shows the old words", () => {
    const found = Object.entries(sources)
      .map(([file, src]) => [file, offences(src)] as const)
      .filter(([, names]) => names.length > 0)
      .map(([file, names]) => `${file}: ${names.join(", ")}`);
    expect(found).toEqual([]);
  });
});
