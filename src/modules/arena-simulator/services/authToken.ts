const TOKEN_STORAGE_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ARENA_TOKEN_STORAGE_KEY) ||
  'devcraft_access_token';

let inMemoryToken: string | null = null;

export function getArenaAccessToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  if (typeof window === 'undefined') return null;
  try {
    const fromSession = window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (fromSession && fromSession.trim()) return fromSession.trim();
    const fromLocal = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (fromLocal && fromLocal.trim()) return fromLocal.trim();
  } catch {
    // Storage access may be restricted in sandboxed contexts.
  }
  return null;
}

export function setArenaAccessToken(token: string | null, persist = false): void {
  inMemoryToken = token && token.trim() ? token.trim() : null;
  if (typeof window !== 'undefined') {
    try {
      if (inMemoryToken && persist) {
        window.sessionStorage.setItem(TOKEN_STORAGE_KEY, inMemoryToken);
      } else if (!inMemoryToken) {
        window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage failure
    }
    window.dispatchEvent(new CustomEvent('devcraft_auth_token_changed'));
  }
}

export { TOKEN_STORAGE_KEY };
