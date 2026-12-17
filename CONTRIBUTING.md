# Contributing to DevCraft Frontend

## Branching & Pull Requests

1. Create a focused feature/fix branch from the active integration branch (`develop`, or `main` once reconciled).
2. Keep commits small and follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).
3. Verify local checks pass before requesting review:
   ```bash
   npm test
   npx tsc --noEmit
   npm run lint
   npm run build
   ```
4. Never commit `.env` secrets, private keys, or hardcode API credentials.
5. Every pull request requires at least one approving human review and designated Code Owner review.
