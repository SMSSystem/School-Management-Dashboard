# Security policy

The School Management System holds information about students, parents and staff, so security problems matter. Thank you for reporting them responsibly.

The principles behind the system's security are in [sms-system/docs/SECURITY_PRINCIPLES.md](sms-system/docs/SECURITY_PRINCIPLES.md), and how the current app implements them is in [sms-system/docs/ENGINEERING_PRINCIPLES.md](sms-system/docs/ENGINEERING_PRINCIPLES.md). **The repository is public: never put real student, parent or staff data, secrets or PII in issues, pull requests, tests, fixtures, logs or screenshots.**

## Reporting a problem

**Don't open a public issue.** Report it privately through GitHub instead:

1. Open the repository's [Security tab](https://github.com/SMSSystem/School-Management-Dashboard/security).
2. Choose **Report a vulnerability**.
3. Fill in the form.

Please include:

- what the problem is and what someone could do with it;
- the steps to reproduce it, and the role you were signed in as;
- the app version, from the app or [CHANGELOG.md](CHANGELOG.md);
- anything you have already tried.

Don't include real personal data, and don't access, change or delete data that isn't yours while you test.

## What happens next

- The owner aims to reply within 7 days.
- You'll hear whether the problem is confirmed, and when a fix ships.
- Please keep the problem private until a fix is released.

## Supported versions

Only the latest release is supported. Fixes ship in a new version; older versions aren't patched.
