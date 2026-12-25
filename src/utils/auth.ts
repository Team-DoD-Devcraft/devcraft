import { clearAccessToken, getAccessTokenClaims, getAccessTokenSubject } from "./accessToken";

export type UserRole = "student" | "mentor" | "admin";

export interface DevCraftUser {
  subject?: string;
  firstName: string;
  fullName: string;
  initials: string;
  email: string;
  username: string;
  role?: UserRole;
  title?: string;
  skills?: string[];
}

export const DEFAULT_USER: DevCraftUser = {
  firstName: "",
  fullName: "",
  initials: "",
  email: "",
  username: "",
};
let profile: DevCraftUser = DEFAULT_USER;

export function subscribeStoredUser(listener: () => void): () => void {
  window.addEventListener("devcraft_user_changed", listener);
  return () => window.removeEventListener("devcraft_user_changed", listener);
}

function userFromTokenClaims(): DevCraftUser | null {
  const claims = getAccessTokenClaims();
  if (!claims) return null;
  const subject = typeof claims.sub === "string" ? claims.sub : undefined;
  const email = typeof claims.email === "string" ? claims.email : "";
  const rawName =
    (typeof claims.fullName === "string" && claims.fullName.trim()) ||
    (typeof claims.name === "string" && claims.name.trim()) ||
    (email ? email.split("@")[0] : "");
  if (!subject && !rawName && !email) return null;
  const parts = rawName.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || "";
  const initials = parts
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return {
    subject,
    firstName,
    fullName: rawName,
    initials,
    email,
    username:
      (typeof claims.username === "string" && claims.username) ||
      (email ? email.split("@")[0] : ""),
  };
}

export function getStoredUser(): DevCraftUser {
  const activeSubject = getAccessTokenSubject();
  if (profile.subject && profile.subject === activeSubject) {
    return profile;
  }
  return userFromTokenClaims() ?? DEFAULT_USER;
}

export function saveStoredUser(user: Partial<DevCraftUser>): DevCraftUser {
  profile = {
    ...(profile.subject === user.subject ? profile : DEFAULT_USER),
    ...user,
  };
  window.dispatchEvent(
    new CustomEvent("devcraft_user_changed", { detail: profile }),
  );
  return profile;
}

export function clearStoredUser(): void {
  profile = DEFAULT_USER;
  clearAccessToken();
  window.dispatchEvent(
    new CustomEvent("devcraft_user_changed", { detail: profile }),
  );
}
