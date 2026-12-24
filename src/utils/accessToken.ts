export const TOKEN_STORAGE_KEY = import.meta.env?.VITE_ARENA_TOKEN_STORAGE_KEY?.trim() || 'devcraft_access_token';
const TOKEN_CHANGED = 'devcraft_auth_token_changed';

function readToken(storage: 'sessionStorage' | 'localStorage'): string | null {
  try {
    return window[storage].getItem(TOKEN_STORAGE_KEY)?.trim() || null;
  } catch {
    return null;
  }
}

function storedToken(): string | null {
  return readToken('sessionStorage') ?? readToken('localStorage');
}

function readClaims(token: string): { exp?: unknown; sub?: unknown } | null {
  try {
    const [, payload] = token.split('.');
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
}

function expiresAt(token: string): number {
  const exp = readClaims(token)?.exp;
  return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : 0;
}

export function getAccessToken(): string | null {
  const token = storedToken();
  return token && expiresAt(token) > Date.now() ? token : null;
}

export function getAccessTokenExpiresAt(): number {
  const token = getAccessToken();
  return token ? expiresAt(token) : 0;
}

export function getAccessTokenSubject(): string | null {
  const token = getAccessToken();
  const subject = token ? readClaims(token)?.sub : null;
  return typeof subject === 'string' ? subject : null;
}

export function getAccessTokenClaims(): Record<string, unknown> | null {
  const token = getAccessToken();
  if (!token) return null;
  const claims = readClaims(token);
  return claims && typeof claims === 'object' ? (claims as Record<string, unknown>) : null;
}

export function clearAccessToken(): void {
  if (typeof window === 'undefined') return;
  for (const storage of ['sessionStorage', 'localStorage'] as const) {
    try {
      window[storage].removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Try both stores even if the browser blocks one of them.
    }
  }
  window.dispatchEvent(new window.Event(TOKEN_CHANGED));
}

export function setAccessToken(token: string): void {
  const value = token.trim();
  if (expiresAt(value) <= Date.now()) {
    clearAccessToken();
    return;
  }
  window.sessionStorage.setItem(TOKEN_STORAGE_KEY, value);
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } finally {
    window.dispatchEvent(new window.Event(TOKEN_CHANGED));
  }
}

export function rejectAccessToken(token: string): void {
  if (storedToken() === token) clearAccessToken();
}

export function subscribeAccessToken(listener: () => void): () => void {
  let timer: number | undefined;
  const schedule = () => {
    window.clearTimeout(timer);
    const token = getAccessToken();
    if (token) timer = window.setTimeout(sync, Math.min(2_147_483_647, expiresAt(token) - Date.now()));
  };
  const sync = () => {
    schedule();
    listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === TOKEN_STORAGE_KEY) sync();
  };
  window.addEventListener(TOKEN_CHANGED, sync);
  window.addEventListener('storage', onStorage);
  window.addEventListener('focus', sync);
  schedule();
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener(TOKEN_CHANGED, sync);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', sync);
  };
}
