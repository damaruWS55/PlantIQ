# ADR 004 · Pilot authentication, scope and runtime

**Recovery revision, 28 December 2026.** The owner approved email recovery for existing local passwords only. Keep invitations and Google subjects separate. Add one expiring challenge per account and a restricted database operation to rotate a local password and revoke sessions. Use optional Gmail SMTP with a server-side app password. The owner deferred sender configuration. Limit this integration to the pilot until delivery reliability, abuse monitoring and secret management are reviewed.

27 December 2026 · Implemented for the local foundation

**Context.** The owner approved Phase 1 and requested Google sign-in alongside local accounts. No Google Web client ID or live tenant records were supplied. Local Docker was unavailable. The pilot needs repeatable access control tests on PostgreSQL with PostGIS.

**Google revision.** Use the official Google Identity Services popup and server-side ID token verification. This login-only flow requires a public Web client ID. It does not request Google API access or store a Google password. Separate local accounts from Google-only invitations. Bind the Google subject on first verified login using a one-time browser challenge. [Local setup](../phases/google-sign-in.md) grants analyst access to the two synthetic tenants only for an explicitly invited address.

**Decision.** Use isolated Node 24 and Python 3.12 environments. A separate bootstrap role applies migrations and provisions synthetic accounts. The API accepts only a restricted plantiq_app role. Use local passwords with Argon2id, random opaque cookies backed by server-side sessions, exact origin checks and a session-bound logout token. Serve the Next.js client and API through a single browser origin.

| Demo login | Lampung | Bengkulu |
| --- | --- | --- |
| admin@example.test | Administrator | Analyst |
| audit@example.test | Auditor | No membership |
| analyst@example.test | No membership | Analyst |

Analysts may view the selected workspace. Auditors also inspect access history. Administrators also see the member directory. No role can apply financial or operational decisions. Memberships come from the database on each request. Transaction-local actor and tenant settings scope PostgreSQL policies. A fixed-search-path directory function verifies the administrator relationship before returning email and role.

**Consequences.** Organization data uses row security. The trusted authentication code has global access to the identity and session tables, so the database credential must stay server-side. SQL access to the runtime account is a trust boundary. Restrict identity operations further before handling real credentials. The local proxy shares an IP rate limit across demo clients. Review trusted forwarding, TLS, account recovery, MFA or OIDC, secret storage and audit retention before production. Re-evaluate identity integration when a provider is supplied.
