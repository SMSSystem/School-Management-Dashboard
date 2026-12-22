// Small helpers shared by the admin scripts. Each script keeps its own flag parsing, so its
// dry-run and --live behaviour stays visible in that script.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

/** Returns a function that prints the usage text and exits with the code it is given. */
export function usageExit(usage) {
  return (code) => {
    console.log(usage);
    process.exit(code);
  };
}

/** The key path from --key or GOOGLE_APPLICATION_CREDENTIALS. Exits if there is none or the file is missing. */
export function requireKeyPath(optionPath) {
  const keyPath = optionPath ?? process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!keyPath || !existsSync(keyPath)) {
    console.error(
      "A service-account key is required: pass --key=<path> or set GOOGLE_APPLICATION_CREDENTIALS.",
    );
    process.exit(1);
  }
  return keyPath;
}

/** The parsed flags, or the usage text and an exit for --help or a bad flag. `parsed` is { opts } | { help } | { error }. */
export function optsOrExit(parsed, printUsageAndExit) {
  if (parsed.help) printUsageAndExit(0);
  if (parsed.error) {
    console.error(parsed.error);
    printUsageAndExit(1);
  }
  return parsed.opts;
}

/** Writes a run's JSON log to scripts/logs/<name>-<live|dry>-<time>.json (git-ignored) and prints its path. */
export function writeRunLog(name, live, data) {
  mkdirSync("scripts/logs", { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const logPath = `scripts/logs/${name}-${live ? "live" : "dry"}-${stamp}.json`;
  writeFileSync(logPath, JSON.stringify({ live, ...data }, null, 2));
  console.log(`Log: ${logPath}`);
}

/**
 * The service account in `keyPath`, refused unless it belongs to `project`, and the Realtime Database URL (`databaseUrl`
 * or the project's default). Exits with a message when the key is missing or for another project.
 */
export function projectKeyOrExit({ keyPath, project, databaseUrl }) {
  const stop = (message) => {
    console.error(message);
    process.exit(1);
  };
  if (!existsSync(keyPath)) stop(`Key file not found: ${keyPath}`);
  const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8"));
  if (serviceAccount.project_id !== project) {
    stop(
      `Refusing to run: --project is "${project}" but the key belongs to "${serviceAccount.project_id}".`,
    );
  }
  return {
    serviceAccount,
    databaseUrl: (
      databaseUrl ?? `https://${project}-default-rtdb.firebaseio.com`
    ).replace(/\/$/, ""),
  };
}
