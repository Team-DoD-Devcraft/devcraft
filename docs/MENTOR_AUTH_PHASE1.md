# Mentor authentication (Phase 1)

Mentor onboarding reuses Central Auth and the existing DevCraft authentication layout. See the [Central Auth backend implementation report](https://github.com/Team-DoD-Devcraft/devcraft-auth-backend/blob/1e9ae11/MENTOR_AUTH_PHASE1.md) for schemas, API endpoints, security controls, local mail testing, admin provisioning and verification results.

## Corrected mentor onboarding flow and temporary verified mentor account page

1. **Application (`/mentor/signup` -> `/mentor/confirmation`)**: Prospective mentors submit their profile details and a private PDF CV (up to 5 MB). The account remains pending administrator review.
2. **Administrator review (`/admin/central-auth/mentors`)**: Central Auth administrators search, filter, paginate, inspect applicant details, and download private CVs using bearer-token authorization with sanitized, applicant-specific filenames (for example `<sanitized-name>-<id>-cv.pdf`).
   - Application list loading, per-applicant decisions (approve/reject), verification email resends, and CV downloads are tracked independently, with duplicate/overlapping mutation and download guards per applicant.
   - Approval, rejection, resend, and error feedback remain bound to the originating applicant ID and preserve applicant identity (`fullName` and `email`), without clearing another applicant's selection or rejection draft.
   - Administrator approval is distinguished from email delivery: if approval succeeds (`status: "approved"`) while email delivery fails or is rate-limited, the notice reports that approval succeeded and provides applicant-specific recovery instructions to check mail configuration and use **Resend verification email** for that applicant.
3. **Email verification (`/mentor/verify`)**: After approval, the mentor submits the six-digit OTP from their email (with duplicate-submission protection and a 60-second resend cooldown), then continues to `/login`.
4. **Login and temporary mentor account page (`/login`, `/auth/callback`, `/mentor`)**: Upon successful mentor login or OAuth callback, Central Auth always redirects mentors to the protected `/mentor` account page regardless of any `?redirect=` parameter. The `/mentor` page displays the authenticated mentor's **Approved & Verified** status and explains that direct Mentor Hub handoff is temporarily unavailable.

### Why direct Mentor Hub handoff is unavailable

Central Auth does not currently share verified account-to-profile ownership mapping with the mentorship service, and the mentorship module is owned by a separate teammate. Removing the direct `/mentorship` link and redirecting mentor login/callback flows to `/mentor` prevents Central Auth from handing verified mentors into an unverified integration or exposing another mentor's profile/session state during account switching. **Note:** This frontend redirect restriction is not backend authorization and does not secure direct navigation to the existing `/mentorship/*` routes.

## Frontend integration

Central Auth owns the account IDs, roles, password sign-in, session issuance and rotation, sign-out, CV review, approval, and OTP activation for its workflow. Protected Central Auth routes (`AuthenticatedRoute` and `RoleRoute`) remount views when the authenticated subject changes, and `MentorAdmin` / `Workspace` / `centralSession` reset account-specific state and discard stale asynchronous responses across subject transitions. Backend activation and administrator authorization operate independently of the frontend route guards.

| Route | Access and behavior |
| --- | --- |
| `/signup` and `/login` | Central Auth handles student registration and email/password sign-in. Login honors safe in-app destinations and defaults to Launchpad for students, `/mentor` for mentors, and `/admin/central-auth/mentors` for administrators. Mentors are kept on `/mentor` and are not redirected into `/mentorship/*` or `/mentor-dashboard/*`. |
| `/mentor/signup`, `/mentor/confirmation`, `/mentor/verify` | Public application with a private PDF CV, confirmation, and post-approval email verification. Application status is disclosed only after password authentication. |
| `/admin/central-auth/mentors` | Central Auth administrators review applications, download CVs, and resend verification emails. The backend API remains `/api/auth/admin/mentors`. |
| `/mentor` | Temporary protected account page for approved, verified Central Auth mentors. Displays verified account status without a direct Mentor Hub handoff link. |
| `/dashboard`, `/arena/*`, `/leaderboard/*` | Launchpad, Debug Arena and leaderboard retain the feature's student-role guard. |
| `/mentorship/*`, `/guided/*`, `/theory-dojo/*`, `/blogs/*`, `/community/*` | Incoming develop routes and access behavior. Mentor Hub, availability, pricing, sessions, student mentorship and AI Mentor stay under their original module. |
| `/admin/mentors`, `/mentor/register`, `/signup?type=mentor` | Retired legacy mentor registration and approval routes; redirected to Central Auth (`/admin/central-auth/mentors` and `/mentor/signup`). |
| `/mentor/profile/setup` | Preserved mentor profile setup page. |
| `/auth/callback` | Incoming OAuth UI and callback are preserved, with mentor role redirect protection matching `/login`. Live provider sign-in requires the corresponding backend endpoints. |

### Intentional retirement of the legacy mentor authentication workflow

DevCraft is an unreleased university project under active development with development/test accounts rather than real production users. With explicit authorization from the team member who implemented the previous mentor authentication and invitation-based email verification workflow, that legacy authentication flow has been intentionally retired in favor of Central Auth as the single authentication system for students, mentors, and administrators:

- `/signup` retains Student and Mentor account type selection; selecting Mentor or visiting `/signup?type=mentor` redirects to `/mentor/signup`.
- `/mentor/register` (legacy invitation-token registration) redirects to `/mentor/signup` so no second independent registration workflow remains exposed.
- `/admin/mentors` (legacy administrator approval UI) redirects to `/admin/central-auth/mentors`, enforcing Central Auth authentication and `admin` role guards.
- Verified mentors continue to land on `/mentor`; direct handoff to Mentor Hub remains disabled until its owner implements Central Auth JWT identity mapping and backend ownership authorization.

## Contracts and migration still required

- **Mentorship service identity and ownership.** The Mentor Hub and mentorship service owner must implement Central Auth token/identity verification, server-side account-to-mentor-profile ownership binding, authorization checks, and subject-change session/state isolation before re-enabling any Central Auth-to-Mentor-Hub handoff.
- **Module authorization.** Each module owner is responsible for verifying Central Auth identity and enforcing ownership in their service. The scoped integration leaves their existing adapters and service contracts in place.
- **Invitations and accounts.** Review any future consolidation with the service owners. It requires an explicit mapping from existing identities and approvals to Central Auth, and a decision about outstanding invitations.
- **OAuth.** Central Auth at `1e9ae11` lacks the provider discovery, start and callback endpoints used by the upstream UI. Any future implementation must preserve the approval and verification gate when issuing mentor sessions.

## Production deployment requirements and verification limitations

- **Proxy and ingress:** Use the same `/api/auth` proxy and TLS trust setup as before. No additional frontend environment variables are required. Production ingress must allow the mentor application's JSON body (up to 7 MB, including a base64 PDF of at most 5 MB), and SMTP/mail credentials must be configured on the Central Auth backend for approval/OTP emails.
- **Runtime baseline:** Use Node.js 24 (baseline `24.24.0`) for TypeScript, ESLint, Vitest, and the production Vite build. Review `npm audit --omit=dev` separately from development-only tooling.
- **Verification limitations:** Automated frontend regression tests run in jsdom with mocked `/api/auth` responses rather than a live Central Auth backend, MongoDB instance, or SMTP server. Full end-to-end verification against live Central Auth, MongoDB, real email delivery, and any future Mentor Hub ownership integration must be completed in a staging environment before production release.
