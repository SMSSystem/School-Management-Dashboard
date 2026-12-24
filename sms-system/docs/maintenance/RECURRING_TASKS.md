# Recurring maintenance tasks

The app runs on the Firebase Spark plan, so it has no scheduled functions: a few clean-ups are scripts a person runs by hand. This page lists them, how often, and what a normal result looks like.

## Before any script

- Run scripts from `sms-system/` with a service-account key: `--key=scripts/service-account.json`, or set `GOOGLE_APPLICATION_CREDENTIALS`. The key is git-ignored. **Never commit it**, and never paste it into an issue or chat.
- The scripts below are **dry runs unless you pass `--live`**: they read and report, and change nothing. Read the dry run before you add `--live`.
- Each run writes a log to `scripts/logs/` (git-ignored), with ids and counts only.
- Most take `--institution=<id>` to limit a run to one school.
- More about every script: [`scripts/README.md`](../../scripts/README.md).

## The tasks

| Task | How often | Command | Normal result | If not normal |
| --- | --- | --- | --- | --- |
| **Submission files sweep** | Monthly. A reminder issue opens on the 1st (see below). | `node scripts/sweep-submission-files.mjs --key=<path>`, then the same with `--live` if it found anything | All zeros most months. After a term ends or 182 days after a busy month: files past their date (students' and groups'), and old records. | Anything "skipped (already removed)" was removed by the app first; that is fine. If it stops with an error, nothing after the error ran: fix it and run it again, as each step finds only what is still there. |
| **Membership records reconcile** | Monthly, with the submission files sweep, and after seeding or deleting accounts by script. | `node scripts/sync-rtdb-members.mjs --key=<path> --project=<id>`, then the same with `--apply` if it found anything | All zeros, or a handful written for accounts made while a write was refused. | It stops above `--max-reads` (5,000 users documents): run one school at a time with `--institution-id`. An account without a record sees "Large files aren't available to this account yet". |
| **Time block dates check** | Monthly, with the membership records reconcile. | `node scripts/check-time-block-dates.mjs --key=<path> --project=<id>`, then the same with `--apply` if it lists fixes as "would" | "No blocks need a fix." for each school with time blocks. | "needs the app": an institution admin uses **Make them match** or **Edit dates** on the block's Academic Calendar card. "Term outside every block" or "Year shared by N terms": fix the term on the Terms list or the Academic Calendar. A year with no term "kept, in use by …" stays until those records go. "Registration list out of date" is fixed by `--apply` (or by an admin opening Institution Profile), unless no time block is open: then an admin turns registrations off. |
| **Space counter rebuild** | Only when a space meter looks wrong, or after a sweep that skipped uploads. | `node scripts/rebuild-submission-file-usage.mjs --key=<path>`, then `--live` if a counter is off | "Every counter matches its uploads." | `--live` sets the counters that are off. If it says uploads changed while counting, someone was uploading: run it again later. |
| **Password requests clean-up** | Monthly, or when a school's administrators rarely open the Password requests page (the page deletes up to 20 expired requests itself). | `node scripts/cleanup-password-requests.mjs --key=<path>`, then `--live` | A few expired requests, or none. | Requests more than 7 days old are deleted whatever their status; each holds an email address, so don't leave them. |
| **Dependency security pull requests** | Automatic: the Dependency security workflow runs daily and opens a pull request only when an advisory is fixed. | Review and merge the "SMS-<n> \| Dependency Security Updates" pull request. | Its checks pass and it is ready for review. | A draft means a check failed. See [`DEPENDENCY_SECURITY_WORKFLOW.md`](DEPENDENCY_SECURITY_WORKFLOW.md). |
| **Orphan submissions prune** | Occasionally, such as once a term. | `node scripts/prune-orphan-submissions.mjs --key=<path>`, then `--live` | "0 deleted assignment(s) with leftovers": the app's assignment delete removes everything. | Leftovers mean something deleted an assignment without its submissions; run `--live`, then look for what did. |

## The monthly reminder

The **Maintenance reminders** workflow (`.github/workflows/maintenance-reminders.yml`) opens an issue, "Monthly: run the submission files sweep", labelled `maintenance`, on the 1st of each month at 13:17 UTC. Its checklist is [`.github/maintenance/submission-sweep-reminder.md`](../../../.github/maintenance/submission-sweep-reminder.md). Close the issue once the sweep is done; if it is still open next month, the workflow comments on it instead of opening another.

- The issue has no assignee, so GitHub notifies only people who watch the repository's issues. To be notified, set that once on the repository page: Watch → Custom → Issues.
- It only reminds. It has no secrets, runs no project code and never touches Firebase, so the sweep itself stays a person's job: someone must read the dry run before `--live`.
- Run it by hand from Actions → "Maintenance reminders" → "Run workflow", or `gh workflow run maintenance-reminders.yml`.
- GitHub pauses scheduled workflows after 60 days with no activity in the repository. If the 1st passes with no issue, open that workflow in Actions and choose "Enable workflow".

To remind about another task, add a step and a body file the same way.
