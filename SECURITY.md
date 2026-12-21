# Security Policy

## Reporting a Vulnerability (Private Only)

**Never open a public GitHub Issue for security vulnerabilities, exposed tokens, or XSS/routing bugs.**

Report vulnerabilities privately through GitHub **Security → Advisories → Report a vulnerability** (Private Vulnerability Reporting) or contact the repository Owners privately.

## Dependency Security & Audit Policy

- **Production Gate:** `.github/workflows/security.yml` enforces `npm audit --omit=dev --audit-level=high` without `continue-on-error: true`.
- **Remediated Production Risks:**
  - Upgraded `react-router-dom` from `^6.26.2` (`6.30.6`) to `^7.18.8` (resolves `react-router` ReDoS and redirect/hydration advisories).
  - Pinned `overrides.dompurify: ^3.5.1` under `monaco-editor@0.58.0` (resolves `GHSA-qm7q-q8h9-jg8q` and `GHSA-hrxw-jjj6-2g2j`).
- **Documented Dev-Tooling Exception:** Remaining `vite@5.2.0` / `eslint@8.50.0` dev/build-time advisories (`esbuild`, `glob`, `cross-spawn`) do not ship in production client bundles and are scheduled for staged major tooling upgrades.
