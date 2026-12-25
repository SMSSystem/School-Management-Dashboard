# Contributing

Thank you for helping with the School Management System. This guide explains how to report a problem, how collaborators make changes, and the rules every change follows.

**Last updated:** 2026-12-25

## Contents

1. [Ways to contribute](#ways-to-contribute)
2. [Reporting bugs and asking for features](#reporting-bugs-and-asking-for-features)
3. [Before you start](#before-you-start)
4. [Setting up](#setting-up)
5. [Making changes](#making-changes)
6. [Checks before a pull request](#checks-before-a-pull-request)
7. [Commits](#commits)
8. [Pull requests](#pull-requests)
9. [Using AI tools](#using-ai-tools)
10. [Sign-off and licence](#sign-off-and-licence)
11. [Conduct and security](#conduct-and-security)
12. [Changes to this guide](#changes-to-this-guide)

## Ways to contribute

- **Anyone** can report a bug or suggest a feature by [opening an issue](https://github.com/SMSSystem/School-Management-Dashboard/issues/new/choose).
- **Pull requests come from collaborators only.** GitHub allows only people with write access to this repository to open one.
- The owner invites collaborators. If you would like to become one, say so in an issue.

## Reporting bugs and asking for features

- Use the issue forms: **Bug report** or **Feature request**.
- For a bug, give the steps to reproduce it, what you expected, what happened, your role (for example teacher or parent), your browser and device, and the app version shown in the app.
- **Never include real student, parent or staff data, screenshots that show it, passwords or keys.** Use made-up names.
- Report a security problem privately, as [SECURITY.md](SECURITY.md) explains, never in a public issue.

## Before you start

- Read [sms-system/README.md](sms-system/README.md), then the spec for the area you are changing (under [sms-system/docs/](sms-system/docs/)) and the known gaps in [ISSUES_AND_GAPS.md](sms-system/docs/ISSUES_AND_GAPS.md).
- You don't need an issue before a pull request. Explain what changed and why in the pull request instead.
- If you use a coding agent, it follows [AGENTS.md](AGENTS.md) as well as this guide.

## Setting up

You need Git, Node.js and npm. All npm commands run from `sms-system/`.

```bash
git clone https://github.com/SMSSystem/School-Management-Dashboard.git
cd School-Management-Dashboard
git config core.hooksPath .githooks   # checks each commit message (see Commits)
cd sms-system
npm ci
npm run dev
```

- **Fallow extension (optional).** For inline dead-code, duplication and complexity hints as you edit, install the Fallow VS Code extension and open `sms-system/` as the folder (its config lives there). See [CODE_QUALITY.md](sms-system/docs/CODE_QUALITY.md).
- **Data.** Work in mock data mode: put `VITE_USE_MOCK_DATA=true` in `sms-system/.env.local`. The page [FEATURE_FLAG_DATA_MODE.md](sms-system/docs/FEATURE_FLAG_DATA_MODE.md) explains the modes. Signing in, and anything that writes data, needs Firebase settings; the owner may share development settings with you privately.
- **Never commit a `.env` file**, and never point your work at production data.
- **End-to-end tests** (`test:e2e`) run against the production Firebase project and its daily read quota, so only the owner runs them.

### Scripts you run

| Command                           | What it does                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | Starts the app locally.                                                                                   |
| `npm run build`                   | Type-checks and builds the app.                                                                           |
| `npm run preview`                 | Serves the last build.                                                                                    |
| `npm test`                        | Runs the unit tests once.                                                                                 |
| `npm run test:watch`              | Runs the unit tests as you edit.                                                                          |
| `npm run test:rules`              | Tests the Firestore and Realtime Database rules in local emulators on a demo project (needs the Firebase CLI and Java). |
| `npm run test:e2e:dialogs`        | Checks the shared dialogs in Chromium, Firefox and WebKit on a test page, with no Firebase.               |
| `npm run test:e2e:people`         | Checks the people-list filters and tour in Chromium, Firefox and WebKit on a test page, with no Firebase. |
| `npm run test:e2e:landing`        | Builds the landing page and checks it in Chromium, Firefox and WebKit, with no Firebase.                  |
| `npm run lint`                    | Runs ESLint.                                                                                              |
| `npm run quality`                 | Checks your changes for new dead code, duplication and complexity.                                        |
| `npm run quality:report`          | The full Fallow report.                                                                                   |
| `npm run quality:prod`            | Finds code that only tests use.                                                                           |
| `npm run format:files -- <paths>` | Formats only the files you name.                                                                          |
| `npm run check:email-template`    | Checks the sign-in email template before it goes to EmailJS.                                              |
| `npm run version:bump`            | Sets a new version and changelog entry (see [Pull requests](#pull-requests)).                             |
| `npm run version:check`           | Checks that the version numbers agree.                                                                    |

### Scripts only the owner runs

| Command                                                                                           | Why you don't                                                |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `test:e2e`                                                                                        | It uses the production project and its daily read quota.     |
| `firebase:deploy`, `firebase:deploy:rules`, `firebase:deploy:indexes`, `firebase:deploy:database` | They change the live rules and indexes.                      |
| `seed:bulk`, `teardown:bulk`                                                                      | They create and delete data in production.                   |
| `format`                                                                                          | It rewrites the whole repository and breaks about 290 tests. |
| `version:extract`                                                                                 | The release workflow uses it.                                |

The [README's script list](sms-system/README.md#other-scripts) describes every script.

## Making changes

Each kind of change has a few rules of its own. They all also follow [Checks before a pull request](#checks-before-a-pull-request).

The project's written principles bind new and changed work (not retrospective sweeps): UI follows [DESIGN_PRINCIPLES.md](sms-system/docs/DESIGN_PRINCIPLES.md) and its pull-request checklist; code follows [ENGINEERING_PRINCIPLES.md](sms-system/docs/ENGINEERING_PRINCIPLES.md); security follows [SECURITY_PRINCIPLES.md](sms-system/docs/SECURITY_PRINCIPLES.md). In short: put the user first, keep it simple, don't repeat knowledge, write it to last, and leave it readable.

**Adding code**

- Follow the patterns of the code around it, and add tests.
- Keep every file under 600 lines.
- Keep the Firebase free tier in mind: count the reads a page makes, and reuse the cached queries.

**Adding or changing UI**

- Follow [DESIGN_PRINCIPLES.md](sms-system/docs/DESIGN_PRINCIPLES.md) and tick its pull-request checklist: both themes, keyboard, focus, accessible names, contrast, target sizes, loading/error/success states, wording, page title, and the page's read cost.
- Reach for the shared component (dialogs, `InputField`/`PickerField`, `Table`, `Pagination`, toasts) before building a new one.

**Keeping data out of the repository**

- The repository is public. Never put real student, parent or staff data, screenshots that show it, passwords, keys or PII in the code, issues, tests, fixtures, logs or commit messages. Use made-up names.

**Refactoring or rewriting code**

- Keep the behaviour the same, and say so in the pull request.
- Many tests pin source text. If one fails only because the text moved, update the pin to check the same thing, comparing through `flat()` from `sms-system/src/lib/__tests__/sourceText.ts`. Never weaken a test to make it pass.
- Change only the code your task needs.

**Deleting code or files**

- Check that the code is unused first: `npx fallow dead-code --trace <file>:<export>`, run from `sms-system/`.
- Ask the owner before deleting a script; some run by hand or from the docs.
- Run `npm run build` afterwards.

**Adding, updating, rewriting or deleting docs**

- The repository is public: no school data, no private paths, no passwords or keys.
- A finished spec keeps its history. Add or update its status line and correct what is wrong today; don't rewrite it.
- Don't format `CHANGELOG.md`; a test reads it as it is.
- When you delete or rename a doc, fix every link to it.

**Moving files or rearranging folders**

- Update every import, link and doc reference.
- Check tests that pin file paths or read `src` with `?raw`, and the `ignorePatterns` in `sms-system/.fallowrc.json`.
- Run `npm run build`.
- Move files in a pull request of its own, with no change in behaviour.

**Dependencies**

- Add a package only when you need it, and give the reason in the pull request.
- Routine security updates come from the Dependency security workflow.

**Words we use**

- The page where people sign in is "the login page".
- The verbs are "sign in" and "sign out", in buttons, help text and docs ("you were signed out").
- "Login" is only a noun or a modifier: "the login page", "Last login", "login details".
- Buttons use title case: **Sign In**, **Sign Out**, **Register**.
- Never write "Logout", "Log in" or "Log out" in the app. A test (`signInWording.test.ts`) fails if they come back.
- Leave the CHANGELOG, finished specs and review findings as they are; they are history.

**Firebase rules and indexes**

- List every `firebase deploy` your change needs under **Deploy notes** in the pull request. The owner deploys.

The details behind these rules are in [CODE_QUALITY.md](sms-system/docs/CODE_QUALITY.md) and [VERSIONING.md](sms-system/docs/VERSIONING.md).

## Checks before a pull request

Run these from `sms-system/` and make sure they pass:

1. `npm test`
2. `npm run lint`
3. `npm run quality`. This one is advisory: fix what you introduced, and say in the pull request why you left anything.
4. `npm run build`, if you deleted or split files.

Format only the files you changed, with `npm run format:files -- <paths>`. Never run `npm run format`.

## Commits

Every commit message follows this pattern:

```
type(scope): what the commit does, lowercase, no full stop

- One bullet per change, starting with a verb or "Name: what changed"
- Another change
- Why: the reason for the change
```

- **Type** is one of `feat` (a feature), `fix` (a bug fix), `docs`, `refactor`, `test`, `chore` (upkeep, releases), `perf`, `build` or `ci`.
- **Scope** is required: the area you changed, in lowercase, such as `schedule`, `landing`, `specs` or `release`.
- **Subject**: at most 100 characters, starting with a lowercase letter, with no full stop.
- **Body**: a blank line after the subject, then bullets. The last bullet always starts with `- Why:`.

For example:

```
feat(schedule): add a tour of the Schedule page

- scheduleTourSteps: steps by role (heading, whose week, week controls, the timetable)
- useTourSteps: registers the "schedule" tour; it never starts by itself
- Why: a guide to the new page for each role
```

```
chore(release): bump to v2.66.1 for the docs refresh

- Set the version to 2.66.1 in package.json and package-lock.json
- Move the Unreleased bullets into a v2.66.1 CHANGELOG entry
- Why: the branch changes package.json, which ships, so it needs a patch bump
```

Every commit also needs:

- **A sign-off.** Commit with `git commit -s`, which adds a `Signed-off-by: Your Name <email>` line. In VS Code, tick **Settings → Git: Always Sign Off** so the Commit button adds it. See [Sign-off and licence](#sign-off-and-licence).
- **A signature GitHub can verify.** Set up [commit signature verification](https://docs.github.com/en/authentication/managing-commit-signature-verification) with a GPG or SSH key.

**How it's checked:** the `commit-msg` hook (switched on with `git config core.hooksPath .githooks`) rejects a message that breaks the pattern as you commit. The **Contribution checks** workflow checks the pattern, the sign-off and the signature on every commit in a pull request. To fix a commit, use `git commit --amend` for the last one, or an interactive rebase for older ones, then push again.

## Pull requests

- Create your branch from `main` with `git switch -c <short-name> --no-track origin/main`. Use a short lowercase name such as `schedule-page-tour`. `--no-track` stops a push from going to `main` by mistake.
- Keep one topic per pull request, and open it as a draft until the checks pass.
- **Title:** `SMS-<number> | <Kind>: <Title>`, for example `SMS-041 | Feature Implementation: Schedule Page Tour`.
  - The number is the project's own counter: take the highest SMS number in any pull request title and add one ([AGENTS.md](AGENTS.md#pull-request-titles) has the command).
  - The kind is one of: Feature Implementation, Feature Enhancement, Feature Groundwork, Bug Fix, Bug Sweep, Security Hardening, Maintenance, Refactor, Tooling, Tooling Fix, Documentation.
  - The title starts with a capital letter and is usually in title case.
  - The **Version check** workflow checks the title.
- Fill in every section of the pull request template.
- **Version and changelog:** if your change ships (app source, rules, indexes, build config, dependencies, admin scripts), it needs a new version. Write the CHANGELOG bullets under `## Unreleased`, agree the bump with the owner, then run `npm run version:bump -- <major|minor|patch> --title "Plain title"`. [VERSIONING.md](sms-system/docs/VERSIONING.md) explains which bump to choose.
- The owner reviews and merges with **squash**, so the pull request title becomes the commit on `main`.
- Never create or move a `v*` tag; the Release workflow does that.

## Using AI tools

You may use AI tools, on these terms:

- Say in the pull request which tool you used and how you checked its output.
- You must understand every line you submit and be able to explain it in review. Work that looks unchecked may be closed without review.
- Write your own issue reports and review replies; don't paste them from an AI tool.
- Check any test an AI tool writes against what the code is meant to do, and don't let it change or delete existing tests without checking each change yourself.
- Coding agents follow [AGENTS.md](AGENTS.md).

## Sign-off and licence

This repository has no open-source licence. You can read the code, but you may not reuse it without the owner's permission.

When you sign off a commit, you certify the [Developer Certificate of Origin 1.1](https://developercertificate.org/): in short, that you wrote the change or have the right to submit it, and that you submit it to this project on those terms. Read the certificate before your first commit.

## Conduct and security

- Be respectful and assume good intent. The owner may hide comments, lock threads or block accounts that aren't. A full code of conduct will follow.
- Report security problems privately, as [SECURITY.md](SECURITY.md) explains.

## Changes to this guide

When you change this guide, update the **Last updated** date at the top and add a row here. The **Contribution checks** workflow fails a pull request that changes the guide without both.

| Date       | Change                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| 2026-11-28 | First version.                                                                                       |
| 2026-11-30 | Listed the dialog and landing page browser checks, which use no Firebase, under the scripts you run. |
| 2026-12-03 | Listed the people-list browser checks, which use no Firebase, under the scripts you run.             |
| 2026-12-22 | `npm run test:rules` now tests the Realtime Database rules as well as Firestore's.                   |
| 2026-12-23 | Added "Words we use": sign in and sign out, and "login" only as a noun.                              |
| 2026-12-25 | Linked the Design, Engineering and Security principle docs; added the UI and repo-data rules and the Fallow extension note. |
