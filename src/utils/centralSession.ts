import { clearStoredUser, saveStoredUser, type UserRole } from "./auth";
import { getAccessToken, setAccessToken } from "./accessToken";

let verifiedToken: string | null = null;
let refreshTimer: number | undefined;
export function authenticated() {
  return !!verifiedToken && getAccessToken() === verifiedToken;
}
export function roleHome(role?: UserRole) {
  if (role === "mentor") return "/mentor";
  if (role === "admin") return "/admin/central-auth/mentors";
  return role === "student" ? "/dashboard" : "/login";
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
async function serialize(work: () => Promise<void>): Promise<void> {
  await navigator.locks.request("devcraft-central-session", work);
}
export function establish(
  action: "login" | "register" | "refresh",
  body: object = {},
) {
  return serialize(async () => {
    const response = await request(action, body);
    const { accessToken, user } = await response.json();
    const parts = user.fullName.split(/\s+/);
    if (action !== "refresh")
      localStorage.setItem("devcraft_login", String(Date.now()));
    verifiedToken = accessToken;
    setAccessToken(accessToken);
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
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      void restore();
    }, 240000);
  });
}
let restoring: Promise<void> | undefined;
export function restore() {
  return (restoring ??= establish("refresh")
    .catch(() => {
      verifiedToken = null;
      clearStoredUser();
    })
    .finally(() => {
      restoring = undefined;
    }));
}
export function logout() {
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
    window.clearTimeout(refreshTimer);
    verifiedToken = null;
    clearStoredUser();
  }
});
