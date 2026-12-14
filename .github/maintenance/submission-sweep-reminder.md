The monthly sweep of students' submission files is due. It removes files past their removal date in schools nobody has freed, uploads that were replaced or abandoned, and submission records past their 182 days, which the Privacy Notice promises. The app does none of this on its own.

Run it from `sms-system/` with the service-account key (never commit the key):

- [ ] **Dry run:** `node scripts/sweep-submission-files.mjs --key=<path>`. Nothing changes. Read the counts on its last line; a month with nothing to do shows all zeros.
- [ ] **If it found anything:** run the same command with `--live`. Grades are never touched.
- [ ] **Check:** a second dry run finds nothing. Anything listed as "skipped (already removed)" was removed by the app first; that is fine.
- [ ] **Optional:** `node scripts/rebuild-submission-file-usage.mjs --key=<path>` (a dry run) should say "Every counter matches its uploads."
- [ ] Close this issue.

Each run writes a log to `sms-system/scripts/logs/` (git-ignored). What a normal result looks like, and what to do when one isn't normal: [`sms-system/docs/maintenance/RECURRING_TASKS.md`](../blob/main/sms-system/docs/maintenance/RECURRING_TASKS.md).

_Opened by the Maintenance reminders workflow (`.github/workflows/maintenance-reminders.yml`)._
