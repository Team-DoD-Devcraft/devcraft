import { clearStoredUser, getStoredUser, saveStoredUser, type UserRole } from "./auth";
import { getAccessToken, getAccessTokenSubject, setAccessToken } from "./accessToken";

let verifiedToken: string | null = null;
let refreshTimer: number | undefined;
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
  if (role === "mentor") return "/mentor";
  if (role === "admin") return "/admin/central-auth/mentors";
  return role === "student" ? "/dashboard" : "/login";
}
export function resolvePostAuthRedirect(
  destination: string,
  role?: UserRole,
): string {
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
async function request(action: string, body: object) {
  const response = await fetch("/api/auth/" + action, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-DevCraft-Request": "1" },
    body: JSON.stringify(body),
  });
  if (action === "login" && response.status === 403) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.status === "pending" ? "Your mentor application is pending administrator review." : data.status === "rejected" ? "Application rejected: " + (data.reason || "Contact the administrator.") : data.status === "approved" ? "Your application is approved. Verify your email before logging in." : "Access denied.");
  }
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Invalid credentials or expired session."
        : response.status === 409
          ? "An account already uses this email."
          : "Authentication request failed. Please try again.",
    );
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
    const response = await request(action, body);
    const payload = await response.json().catch(() => null);
    if (epoch !== sessionEpoch) {
      throw new Error("Authentication request was superseded.");
    }
    const accessToken =
      payload && typeof payload.accessToken === "string"
        ? payload.accessToken
        : "";
    const user = payload && typeof payload.user === "object" ? payload.user : null;
    if (
      !accessToken ||
      !user ||
      typeof user.subject !== "string" ||
      !user.subject ||
      typeof user.fullName !== "string" ||
      !user.fullName.trim() ||
      typeof user.email !== "string" ||
      !user.email.includes("@")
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
      role: user.role,
      title: user.title,
      skills: user.skills,
      firstName: parts[0],
      username: user.email.split("@")[0],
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
      clearStoredUser();
      throw new Error("Invalid or mismatched authentication token.");
    }
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      void restore();
    }, 240000);
  });
}
let restoring: Promise<void> | undefined;
export function restore() {
  if (restoring) return restoring;
  const epoch = sessionEpoch;
  return (restoring = establish("refresh")
    .catch(() => {
      if (epoch === sessionEpoch) {
        verifiedToken = null;
        clearStoredUser();
      }
    })
    .finally(() => {
      restoring = undefined;
    }));
}
export function logout() {
  sessionEpoch += 1;
  if (!verifiedToken) clearStoredUser();
  return serialize(async () => {
    await request("logout", {});
    window.clearTimeout(refreshTimer);
    verifiedToken = null;
    clearStoredUser();
    localStorage.setItem("devcraft_logout", String(Date.now()));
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
    clearStoredUser();
  }
});
