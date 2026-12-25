# Security principles

The security principles the whole SMS system is built on. This document states the principles; how the current web app implements them is in [`ENGINEERING_PRINCIPLES.md`](ENGINEERING_PRINCIPLES.md) §8, and the reporting process is in [`../../SECURITY.md`](../../SECURITY.md). Nothing is stated in both places.

**Last updated:** 2026-12-25

The system has three parts at different stages: the **web client + Firestore rules** (live today), a **backend server** (planned, to be built from scratch), and a **mobile app** (in development by an outside developer, on the same Firebase). Each principle below says where it applies and whether that part is live or planned.

Specific current weaknesses, the hardening list, the living threat model and the supply-chain and crypto specifics are deliberately **not** in this public document. They live in a private `internal/` note; see §8.

---

## 1. Foundations

- **CIA.** Confidentiality (a school's data is seen only by its own members, by role), integrity (only valid, authorised writes land), availability (the app keeps working within the free tier and offline where it can).
- **Least privilege.** Every role, rule and service gets the narrowest access that does the job. Students and parents read their own records; a teacher reads their classes; an admin their school; the operator across schools.
- **Defence in depth.** No single control is the only thing standing between data and misuse. A browser check, App Check and the Firestore rules are layers; the rules are the one that counts.
- **Zero trust.** The client is never trusted. Every read and write is authorised server-side (by the rules today, by the backend tomorrow), regardless of what the UI allows.
- **Authenticate and manage sessions.** Every actor is authenticated through a trusted provider (Firebase Auth today). Sessions end: an idle session signs out, and a sensitive change may ask the person to sign in again.
- **Validate input, encode output.** Treat every input as hostile: validate it at the trust boundary (the rules today, the backend tomorrow), and lean on the framework's output escaping — the app adds no `dangerouslySetInnerHTML`, and anything that must inject HTML is sanitised first.
- **Accountability and detection.** Security-relevant actions are recorded in the audit log, without PII, so misuse can be noticed and reviewed. Recording is only half of it: the logs and the platform's own signals are meant to be looked at, so an incident is caught and acted on, not merely reconstructed afterwards. Being able to see what happened is itself a control.
- **Fail securely / secure defaults.** On error or doubt, deny. Rules deny by default and grant explicitly; a new collection is closed until its rules are written.
- **Minimise the attack surface.** Fewer public entry points, fewer permissions, fewer dependencies. Collections not in use are closed, not left open "just in case".
- **Resist abuse.** The free tier allows only so many reads and writes a day; exhausting them denies the service to everyone and runs up cost. App Check gates requests to genuine instances of the app, and the rules keep each request narrow in scope; the planned backend adds per-actor rate limiting and quotas.
- **Separation of duties.** Sensitive actions are split so no single actor completes one alone — relevant mostly to the future backend and to administrative workflows.
- **Open design.** Security rests on sound design and on secrets kept server-side, not on hiding the source. The web client is an open, public-source SPA; its safety does not depend on anyone not reading it.
- **Secure transport.** All traffic is over HTTPS, and the browser is told to keep it that way (HSTS). The response-header specifics live in the web app's config and the internal note (§8), not here.
- **Encryption at rest.** Data at rest is encrypted by the platform (Firebase and Vercel) by default; any keys the backend later holds are managed in a KMS (§7).
- **Third-party trust.** The system leans on outside providers (hosting, authentication, bot defence, email). Each is part of the trust boundary and the attack surface: use reputable providers, grant them the least access they need, and share the least personal data the feature requires.
- **Resilience and recovery.** Availability includes getting data back: it can be exported and restored, so a failure or a mistaken deletion is not final. The backup and data-portability plan is an internal, planned document.
- **Security in the lifecycle.** Security is part of normal work, not a final gate: it is weighed in code review, dependencies are watched, and changes to the rules carry rules tests (see [`ENGINEERING_PRINCIPLES.md`](ENGINEERING_PRINCIPLES.md) §8).

## 2. Where each part stands

**Web client + Firestore rules — live.**
- The rules are the trust boundary; both the client and each request are treated as untrusted until the rules verify them.
- Rules fail closed; App Check attests the app; no long-lived secrets sit in the client.
- The standing target is OWASP ASVS 5.0 Level 2 for the chapters the front end and the rules can meet.

**Backend server — planned (Layer 0).**
- Server-side authority for authentication, authorization, pricing/licensing and any proprietary logic.
- Short-lived, scoped tokens issued after a server-side check; separation of duties and least privilege for services; key management in a KMS.
- This is where logic that must not live in a distributed client belongs.

**Mobile app — in development (outside developer).**
- A distributed client. It must hold no long-lived secrets and must treat the rules and the backend as the trust boundary (Layer 0), exactly as the web client does.
- Client-side hardening for a distributed binary — obfuscation, anti-debug, anti-tamper, packing — is **reference** here; the detailed guidance lives in the mobile hand-off notes for the outside developer, not in the web-app docs.

## 3. Reverse engineering: explicitly not our model for the web

For the public-source web client we **keep Layer 0** (authority server-side) and **reject** client obfuscation, anti-debug and anti-tamper. The reason is on the record: the source is public, the design is open, and anything that must stay secret lives server-side. There is nothing in the client worth hiding, so spending effort hiding it would be wasted and would fight the open-source nature of the repository. The layered client-hardening model (layers 1–3) is noted only as reference for the distributed mobile binary, where the trade-off is different.

## 4. Operational security

Kept to what this system actually exposes:

- **Need to know / compartmentalisation.** Data is scoped by school and by role; access follows the task.
- **Deny inference.** Public materials — the repository, issues, docs — state principles and the general target, not a map of current weaknesses. The specifics are internal (§8).
- **Operational ephemerality.** Data minimisation and short retention reduce what a breach could expose; see §6.
- **Layered and iterative.** Security improves in passes as the system grows (rules, then App Check enforcement, then the backend), each pass building on the last.

Repository hygiene supports this and is stated for contributors in [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md) and [`../../SECURITY.md`](../../SECURITY.md): the public repository and its issues, tests, fixtures, logs and screenshots never carry real student, parent or staff data, secrets or PII.

## 5. Threat landscape — what we model, and what we do not

- **In model (software):** metadata and "deny inference"; correlation and re-identification risk; browser fingerprinting as a privacy concern.
- **Constant-time comparison.** Where our own code compares a secret, it compares in constant time. The client does none today — Firebase Auth handles credentials — so this binds the future backend rather than describing current client code.
- **Out of model:** physical side-channels (power, electromagnetic, acoustic, cold-boot) and Tor-style traffic-correlation or anonymity attacks. This is an authenticated school tool, not an anonymity system; those are noted here only so the choice is deliberate.
- **Threat-modelling method** (used when the backend work starts): STRIDE, attack trees, data-flow diagrams and adversary-capability modelling. The living threat model and risk register are internal (§8).

## 6. Privacy and data minimisation

- Collect and keep the least personal data the task needs; prefer pseudonymisation, and treat "anonymised" with care given re-identification and correlation risk.
- Retention limits are a target; the detail — and the full privacy position — live in [`compliance/`](compliance/) (the privacy notice and compliance reviews) and in [`backend/PII_SPLIT_DESIGN.md`](backend/PII_SPLIT_DESIGN.md). This document links them rather than restating them.

## 7. Cryptography

- Use well-reviewed platform primitives (the Web Crypto API, Firebase Auth, TLS). Never roll your own.
- Use `crypto.getRandomValues`/`crypto.randomUUID` for anything security-sensitive; `Math.random` is only for non-security IDs and shuffles.
- Key generation, storage, rotation and revocation belong to the backend, in a KMS, when it lands.

## 8. Public versus internal, and the private note

- **The split stands while the repository is public.** Principles and the general target (ASVS L2) are public; current weaknesses, the hardening list, the threat model and risk register, and the supply-chain and crypto specifics are **internal**.
- One **private `internal/` security note** (git-ignored, never committed) holds three things: the current weaknesses and hardening list, with any near-term items flagged; the living threat model and risk register; and the supply-chain and crypto specifics. The public backlog carries only neutrally-worded items.
- When the repository goes private (planned, with the paid GitHub plan), the split can be revisited — but defence in depth keeps the most sensitive specifics internal either way, so nothing has to be redone when it flips.

## 9. Reporting and incident response

- How to report a vulnerability, and what happens next, is in [`../../SECURITY.md`](../../SECURITY.md). Do not open a public issue for a security problem.
- If a security incident or data breach happens: contain it, assess what was exposed, notify the people and authorities our legal and privacy obligations require (see [`compliance/`](compliance/)), and record the lesson so the next pass is stronger.
