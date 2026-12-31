import {
  clearStoredUser,
  getStoredUser,
  primaryUserRole,
  resolveUserRoles,
  saveStoredUser,
  type UserRole,
} from "./auth";
import {
  clearAccessToken,
  getAccessToken,
  getAccessTokenExpiresAt,
  getAccessTokenSubject,
  setAccessToken,
} from "./accessToken";

const AUTH_REQUEST_TIMEOUT_MS = 15000;
const REFRESH_INTERVAL_MS = 240000;
const REFRESH_LEAD_MS = 30000;
const MIN_REFRESH_DELAY_MS = 1000;
const TRANSIENT_RETRY_MIN_MS = 5000;
const MAX_REFRESH_DELAY_MS = 2_147_483_647;
let verifiedToken: string | null = null;
let refreshTimer: number | undefined;
let refreshNotBeforeMs = 0;
let refreshNotBeforeSessionKey: string | null = null;

function clearRefreshCooldown() {
  refreshNotBeforeMs = 0;
  refreshNotBeforeSessionKey = null;
}

class AuthRequestError extends Error {
  readonly transient: boolean;
  readonly retryAfterMs?: number;
  readonly authStatus?: string;
  constructor(
    message: string,
    transient = false,
    retryAfterMs?: number,
    authStatus?: string,
  ) {
    super(message);
    this.transient = transient;
    this.retryAfterMs = retryAfterMs;
    this.authStatus = authStatus;
  }
}

export function authErrorStatus(err: unknown): string | undefined {
  return err instanceof AuthRequestError ? err.authStatus : undefined;
}

function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds)
      ? Math.min(seconds * 1000, MAX_REFRESH_DELAY_MS)
      : MAX_REFRESH_DELAY_MS;
  }
  const timestamp = Date.parse(trimmed);
  if (!Number.isFinite(timestamp)) return undefined;
  return Math.min(Math.max(0, timestamp - Date.now()), MAX_REFRESH_DELAY_MS);
}

function isTransientAuthError(err: unknown): boolean {
  return (
    (err instanceof AuthRequestError && err.transient) ||
    (err instanceof Error &&
      (err as { transient?: boolean }).transient === true)
  );
}

function scheduleRefresh(minDelayMs = MIN_REFRESH_DELAY_MS) {
  window.clearTimeout(refreshTimer);
  if (
    refreshNotBeforeSessionKey &&
    refreshNotBeforeSessionKey !== verifiedToken
  ) {
    clearRefreshCooldown();
  }
  const cooldownRemainingMs =
    refreshNotBeforeSessionKey === verifiedToken
      ? Math.max(0, refreshNotBeforeMs - Date.now())
      : 0;
  if (cooldownRemainingMs <= 0 && refreshNotBeforeSessionKey === verifiedToken) {
    clearRefreshCooldown();
  }
  const expiresAtMs = getAccessTokenExpiresAt();
  const remainingMs = expiresAtMs ? expiresAtMs - Date.now() : 0;
  if (remainingMs <= 0 && cooldownRemainingMs <= 0) return;
  let baseDelay = 0;
  if (remainingMs > 0) {
    const boundedMin = Math.min(
      minDelayMs,
      Math.max(MIN_REFRESH_DELAY_MS, Math.floor(remainingMs / 2)),
    );
    baseDelay = Math.min(
      REFRESH_INTERVAL_MS,
      Math.max(boundedMin, remainingMs - REFRESH_LEAD_MS),
    );
  }
  const delay =
    cooldownRemainingMs > 0
      ? Math.min(Math.max(baseDelay, cooldownRemainingMs), MAX_REFRESH_DELAY_MS)
      : baseDelay;
  refreshTimer = window.setTimeout(() => {
    void restore();
  }, delay);
}
export function authenticated() {
  const subject = getAccessTokenSubject();
  return (
    !!verifiedToken &&
    getAccessToken() === verifiedToken &&
    !!subject &&
    getStoredUser().subject === subject
  );
}
export function roleHome(role?: UserRole) {
  if (role === "mentor") return "/dashboard";
  if (role === "admin") return "/admin/central-auth/mentors";
  return role === "student" ? "/dashboard" : "/login";
}
export function resolvePostAuthRedirect(
  destination: string,
  role?: UserRole,
  roles?: readonly UserRole[],
): string {
  const isStudent = Array.isArray(roles) && roles.includes("student");
  if (isStudent) {
    return destination === "/dashboard" ? "/dashboard" : destination;
  }
  if (role === "mentor") return roleHome("mentor");
  return destination === "/dashboard" ? roleHome(role) : destination;
}
export function safeRedirect(value: string | null) {
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    Array.from(value).some((char) => char.charCodeAt(0) < 32)
  )
    return "/dashboard";
  const url = new URL(value, window.location.origin);
  return url.origin === window.location.origin && !url.pathname.startsWith("//")
    ? url.pathname + url.search + url.hash
    : "/dashboard";
}
async function readJsonWithSignal(response: Response, signal: AbortSignal) {
  if (signal.aborted) {
    throw new AuthRequestError(
      "Authentication request timed out. Please try again.",
      true,
    );
  }
  return new Promise<unknown>((resolve, reject) => {
    const onAbort = () => {
      reject(
        new AuthRequestError(
          "Authentication request timed out. Please try again.",
          true,
        ),
      );
    };
    signal.addEventListener("abort", onAbort, { once: true });
    response
      .json()
      .then(
        (data) => {
          signal.removeEventListener("abort", onAbort);
          resolve(data);
        },
        (err) => {
          signal.removeEventListener("abort", onAbort);
          reject(err);
        },
      );
  });
}
async function request(action: string, body: object, signal: AbortSignal) {
  const response = await fetch("/api/auth/" + action, {
    method: "POST",
    credentials: "same-origin",
    signal,
    headers: { "Content-Type": "application/json", "X-DevCraft-Request": "1" },
    body: JSON.stringify(body),
  }).catch((err: unknown) => {
    if (signal.aborted || (err instanceof Error && err.name === "AbortError")) {
      return Promise.reject(
        new AuthRequestError(
          "Authentication request timed out. Please try again.",
          true,
        ),
      );
    }
    if (err instanceof Error) {
      return Promise.reject(Object.assign(err, { transient: true }));
    }
    return Promise.reject(new AuthRequestError("Network error.", true));
  });
  if (action === "login" && response.status === 403) {
    const data = (await readJsonWithSignal(response, signal).catch((err) => {
      if (signal.aborted) throw err;
      return {};
    })) as {
      status?: string;
      reason?: string;
      error?: string;
    };
    throw new AuthRequestError(
      data.status === "unverified"
        ? "Verify your email address before logging in."
        : data.status === "suspended"
          ? "Your account is suspended. Contact an administrator."
          : data.status === "pending"
            ? "Your mentor application is pending administrator review."
            : data.status === "rejected"
              ? "Application rejected: " +
                (data.reason || "Contact the administrator.")
              : data.status === "approved"
                ? "Your application is approved. Verify your email before logging in."
                : "Access denied.",
      false,
      undefined,
      typeof data.status === "string" ? data.status : undefined,
    );
  }
  if (!response.ok) {
    const retryAfterMs =
      response.status === 429
        ? parseRetryAfterMs(response.headers.get("Retry-After"))
        : undefined;
    throw new AuthRequestError(
      response.status === 401
        ? "Invalid credentials or expired session."
        : response.status === 409
          ? "An account already uses this email."
          : "Authentication request failed. Please try again.",
      response.status >= 500 || response.status === 429,
      retryAfterMs,
    );
  }
  return response;
}
let fallbackLock: Promise<void> = Promise.resolve();
async function serialize(work: () => Promise<void>): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    await navigator.locks.request("devcraft-central-session", work);
    return;
  }
  const run = fallbackLock.then(work, work);
  fallbackLock = run.catch(() => undefined);
  await run;
}
let sessionEpoch = 0;
export function establish(
  action: "login" | "register" | "refresh",
  body: object = {},
) {
  const epoch = action === "refresh" ? sessionEpoch : ++sessionEpoch;
  return serialize(async () => {
    if (epoch !== sessionEpoch) {
      throw new Error("Authentication request was superseded.");
    }
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, AUTH_REQUEST_TIMEOUT_MS);
    try {
      const response = await request(action, body, controller.signal);
      const rawPayload = await readJsonWithSignal(response, controller.signal).catch(
        (err) => {
          if (controller.signal.aborted) throw err;
          if (err instanceof SyntaxError) return null;
          throw new AuthRequestError(
            "Authentication response was interrupted. Please try again.",
            true,
          );
        },
      );
      if (epoch !== sessionEpoch) {
        throw new Error("Authentication request was superseded.");
      }
      const payload = rawPayload as {
        accessToken?: unknown;
        user?: {
          subject?: unknown;
          fullName?: unknown;
          email?: unknown;
          username?: unknown;
          role?: unknown;
          roles?: unknown;
          title?: string;
          skills?: string[];
        } | null;
      } | null;
      const accessToken =
        payload && typeof payload.accessToken === "string"
          ? payload.accessToken
          : "";
      const user = payload && typeof payload.user === "object" ? payload.user : null;
      const resolvedRoles = user ? resolveUserRoles(user) : [];
      if (
        !accessToken ||
        !user ||
        typeof user.subject !== "string" ||
        !user.subject ||
        typeof user.fullName !== "string" ||
        !user.fullName.trim() ||
        typeof user.email !== "string" ||
        !user.email.includes("@") ||
        resolvedRoles.length === 0
      ) {
        throw new Error("Invalid authentication session response.");
      }
      const parts = user.fullName.trim().split(/\s+/);
      if (action !== "refresh")
        localStorage.setItem("devcraft_login", String(Date.now()));
      verifiedToken = accessToken;
      saveStoredUser({
        subject: user.subject,
        fullName: user.fullName,
        email: user.email,
        role: primaryUserRole(resolvedRoles),
        roles: resolvedRoles,
        title: user.title,
        skills: user.skills,
        firstName: parts[0],
        username:
          typeof user.username === "string" && user.username.trim()
            ? user.username.trim()
            : "",
        initials: parts
          .map((s: string) => s[0])
          .slice(0, 2)
          .join("")
          .toUpperCase(),
      });
      setAccessToken(accessToken);
      if (
        getAccessToken() !== accessToken ||
        getAccessTokenSubject() !== user.subject
      ) {
        verifiedToken = null;
        clearRefreshCooldown();
        clearStoredUser();
        throw new Error("Invalid or mismatched authentication token.");
      }
      clearRefreshCooldown();
      scheduleRefresh();
    } catch (err) {
      if (action !== "refresh" && epoch === sessionEpoch && authenticated()) {
        scheduleRefresh();
      }
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
    }
  });
}
let restoring: Promise<void> | undefined;
export function restore() {
  if (restoring) return restoring;
  if (
    refreshNotBeforeSessionKey &&
    refreshNotBeforeSessionKey === verifiedToken &&
    refreshNotBeforeMs > Date.now()
  ) {
    scheduleRefresh(TRANSIENT_RETRY_MIN_MS);
    return Promise.resolve();
  }
  const epoch = sessionEpoch;
  return (restoring = establish("refresh")
    .catch((err) => {
      if (epoch !== sessionEpoch) return;
      if (isTransientAuthError(err) && authenticated()) {
        if (
          err instanceof AuthRequestError &&
          typeof err.retryAfterMs === "number" &&
          Number.isFinite(err.retryAfterMs) &&
          err.retryAfterMs > 0
        ) {
          const deadline =
            Date.now() + Math.min(err.retryAfterMs, MAX_REFRESH_DELAY_MS);
          const previousDeadline =
            refreshNotBeforeSessionKey === verifiedToken
              ? refreshNotBeforeMs
              : 0;
          refreshNotBeforeMs = Math.max(previousDeadline, deadline);
          refreshNotBeforeSessionKey = verifiedToken;
        }
        scheduleRefresh(TRANSIENT_RETRY_MIN_MS);
        return;
      }
      window.clearTimeout(refreshTimer);
      verifiedToken = null;
      clearRefreshCooldown();
      clearStoredUser();
    })
    .finally(() => {
      restoring = undefined;
    }));
}
export function logout() {
  const epoch = ++sessionEpoch;
  if (!verifiedToken) {
    clearRefreshCooldown();
    clearStoredUser();
  }
  return serialize(async () => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, AUTH_REQUEST_TIMEOUT_MS);
    try {
      await request("logout", {}, controller.signal);
      window.clearTimeout(refreshTimer);
      verifiedToken = null;
      clearRefreshCooldown();
      clearAccessToken();
      clearStoredUser();
      localStorage.setItem("devcraft_logout", String(Date.now()));
    } catch (err) {
      if (epoch === sessionEpoch && authenticated()) {
        scheduleRefresh();
      }
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
    }
  });
}
window.addEventListener("storage", (event) => {
  if (event.key === "devcraft_login" && verifiedToken) {
    void restore();
  }
  if (event.key === "devcraft_logout") {
    sessionEpoch += 1;
    window.clearTimeout(refreshTimer);
    verifiedToken = null;
    clearRefreshCooldown();
    clearStoredUser();
  }
});

async function postPublicAuth(
  path: string,
  body: object,
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => {
    controller.abort();
  }, AUTH_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch("/api/auth/" + path, {
      method: "POST",
      credentials: "same-origin",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "X-DevCraft-Request": "1",
      },
      body: JSON.stringify(body),
    }).catch((err: unknown) => {
      if (
        controller.signal.aborted ||
        (err instanceof Error && err.name === "AbortError")
      ) {
        throw new AuthRequestError(
          "Authentication request timed out. Please try again.",
          true,
        );
      }
      throw err;
    });
    const data = (await readJsonWithSignal(response, controller.signal).catch(
      (err) => {
        if (controller.signal.aborted) throw err;
        return {};
      },
    )) as Record<string, unknown>;
    if (!response.ok) {
      const serverError = typeof data.error === "string" ? data.error : "";
      throw new AuthRequestError(
        serverError ||
          (response.status === 409
            ? "An account already uses this email."
            : response.status === 429
              ? "Please wait before trying again."
              : "Authentication request failed. Please try again."),
        response.status >= 500 || response.status === 429,
      );
    }
    return data;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function registerStudent(input: {
  email: string;
  password: string;
  confirmPassword: string;
  terms: boolean;
  fullName: string;
  contactNumber?: string;
  username?: string;
}): Promise<{ status: string; email: string; delivery?: string }> {
  const trimmedUsername = input.username?.trim();
  const payload = {
    email: input.email,
    password: input.password,
    confirmPassword: input.confirmPassword,
    terms: input.terms,
    fullName: input.fullName,
    ...(input.contactNumber !== undefined ? { contactNumber: input.contactNumber } : {}),
    ...(trimmedUsername ? { username: trimmedUsername } : {}),
  };
  const data = await postPublicAuth("register", payload);
  return {
    status: typeof data.status === "string" ? data.status : "pending_verification",
    email: typeof data.email === "string" ? data.email : input.email,
    delivery: typeof data.delivery === "string" ? data.delivery : undefined,
  };
}

export async function verifyStudentEmail(
  email: string,
  code: string,
): Promise<{ status: string }> {
  const data = await postPublicAuth("verify-email", { email, code });
  return { status: typeof data.status === "string" ? data.status : "active" };
}

export async function resendStudentVerification(
  email: string,
): Promise<{ message: string }> {
  const data = await postPublicAuth("resend-verification", { email });
  return {
    message:
      typeof data.message === "string"
        ? data.message
        : "If your account is pending verification and eligible, a code will arrive shortly.",
  };
}

export async function requestPasswordReset(
  email: string,
): Promise<{ message: string }> {
  const data = await postPublicAuth("forgot-password", { email });
  return {
    message:
      typeof data.message === "string"
        ? data.message
        : "If an eligible account exists for that email, password reset instructions will arrive shortly.",
  };
}

export async function confirmPasswordReset(input: {
  email: string;
  token: string;
  password: string;
}): Promise<{ status: string }> {
  const data = await postPublicAuth("reset-password", input);
  return {
    status:
      typeof data.status === "string" ? data.status : "password_reset",
  };
}
