# Mentor authentication (Phase 1)

Mentor onboarding reuses Central Auth and the existing DevCraft authentication layout. See the sibling [auth implementation report](../../devcraft-auth-backend/MENTOR_AUTH_PHASE1.md) for schemas, API endpoints, security controls, local mail testing, admin provisioning and verification results.

## Frontend integration

Central Auth owns the account IDs, roles, password sign-in, session issuance and rotation, sign-out, CV review, approval, and OTP activation for its workflow. The browser remounts protected Central Auth views when the account subject changes. Backend activation and administrator authorization operate independently of the frontend route guards.

| Route | Access and behavior |
| --- | --- |
| `/signup` and `/login` | Central Auth handles student registration and email/password sign-in. Login honors safe in-app destinations and defaults to Launchpad for students, the Central Auth workspace for mentors, and Central Auth review for administrators. The login page links to the Central Auth mentor application. |
| `/mentor/signup`, `/mentor/confirmation`, `/mentor/verify` | Public application with a private PDF CV, confirmation, and post-approval email verification. Application status is disclosed only after password authentication. |
| `/admin/central-auth/mentors` | Central Auth administrators review applications and download CVs. The backend API remains `/api/auth/admin/mentors`. |
| `/mentor` | Approved, verified Central Auth mentors see their account status and a link to the existing mentorship module. |
| `/dashboard`, `/arena/*`, `/leaderboard/*` | Launchpad, Debug Arena and leaderboard retain the feature's student-role guard. |
| `/mentorship/*`, `/guided/*`, `/theory-dojo/*`, `/blogs/*`, `/community/*` | Incoming develop routes and access behavior. Mentor Hub, availability, pricing, sessions, student mentorship and AI Mentor stay under their original module. |
| `/admin/mentors`, `/mentor/register`, `/mentor/profile/setup`, `/signup?type=mentor` | Incoming develop's separate application, invitation, review and profile flow. |
| `/auth/callback` | Incoming OAuth UI and callback are preserved. Live provider sign-in requires the corresponding backend endpoints. |

The two mentor workflows coexist at separate routes. The upstream application and invitation flow uses a separate service and does not grant a Central Auth role or satisfy its approval and OTP requirements. Coordinate which entry point to publish and how the existing service should integrate with Central Auth before consolidating the flows.

## Contracts and migration still required

- **Module authorization.** Each module owner is responsible for verifying Central Auth identity and enforcing ownership in their service. The scoped integration leaves their existing adapters and service contracts in place.
- **Invitations and accounts.** Review any future consolidation with the service owners. It requires an explicit mapping from existing identities and approvals to Central Auth, and a decision about outstanding invitations.
- **OAuth.** Central Auth at `1e9ae11` lacks the provider discovery, start and callback endpoints used by the upstream UI. Any future implementation must preserve the approval and verification gate when issuing mentor sessions.

Use the same `/api/auth` proxy and TLS trust setup as before. No additional frontend environment variables are required. Production ingress must allow the mentor application's JSON body (up to 7 MB, including a base64 PDF of at most 5 MB).

Use Node.js 24 for TypeScript, ESLint, tests and the production build. The lockfile matches incoming develop. Review development dependency audit findings separately from this authentication integration.

The scoped review uses Node.js 24.24.0. The Central Auth browser run uses captured test email and an isolated MongoDB replica set. Its browser assertions use `/admin/central-auth/mentors` and leave the backend's existing test source and API routes intact. Upstream invitation and mentorship screens surfaced failed-request console errors when their services were unavailable in the disposable run. Those screens and adapters remain unchanged. The operator previously confirmed real Gmail delivery through administrator resend, followed by link and OTP verification and successful mentor sign-in.

The controlled merge remains uncommitted on `integration/mentor-auth-onboarding`. It preserves the original feature tip `70dc895` and incorporates `origin/develop` at `6622f96`. Central Auth stays on `1e9ae11` with its existing API and database contracts.
