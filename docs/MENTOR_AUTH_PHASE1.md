# Mentor authentication (Phase 1)

Mentor onboarding reuses Central Auth and the existing DevCraft authentication layout. See the sibling [auth implementation report](../../devcraft-auth-backend/MENTOR_AUTH_PHASE1.md) for schemas, API endpoints, security controls, local mail testing, admin provisioning and verification results.

Routes: `/mentor/signup`, `/mentor/confirmation`, `/mentor/verify`, `/mentor` (mentor only), `/admin/mentors` (admin only). Common `/login` redirects by the role returned by Central Auth. Pending/rejected/unverified application status is shown only after password authentication. Existing student routes remain behind the student guard and retain the Launchpad integration.

Use the same `/api/auth` proxy and TLS trust setup as before. No additional frontend environment variables are required. Production ingress must allow the mentor application's JSON body (up to 7 MB, including a base64 PDF of at most 5 MB).

Frontend checks: `npx tsc --noEmit`, `npm run lint`, `npm test` (22 tests) and `npm run build` pass. Production audit is clean; full audit reports three pre-existing development-tool findings in jsdom/parse5 and postcss-selector-parser. Build retains the existing large-bundle warning.

The automated browser lifecycle runs from `devcraft-auth-backend` with `npm test`, using disposable local services and captured email. Screenshots are in that repository's ignored `test-artifacts/` directory. The operator also completed the local browser lifecycle with real Gmail delivery through administrator resend, followed by link and OTP verification and successful sign-in to the protected mentor workspace.

Changes remain uncommitted on `feature/mentor-auth-onboarding`. The branch preserves Launchpad at `abb4095`. The current `origin/develop` includes Launchpad and overlapping mentor and OAuth flows. Reconcile the auth and routing changes and rerun the browser lifecycle before merge.
