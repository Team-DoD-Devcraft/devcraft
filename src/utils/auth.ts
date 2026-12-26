import {
  clearAccessToken,
  getAccessToken,
  getAccessTokenClaims,
  getAccessTokenSubject,
  subscribeAccessToken,
} from "./accessToken";

export const SUPPORTED_ROLES = ["student", "mentor", "admin"] as const;
export type UserRole = (typeof SUPPORTED_ROLES)[number];

export interface DevCraftUser {
  subject?: string;
  firstName: string;
  fullName: string;
  initials: string;
  email: string;
  username: string;
  role?: UserRole;
  roles?: UserRole[];
  title?: string;
  skills?: string[];
}

export function isValidRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    (SUPPORTED_ROLES as readonly string[]).includes(value)
  );
}

export function resolveUserRoles(user: {
  roles?: unknown;
  role?: unknown;
}): UserRole[] {
  // Never fall back to legacy `role` when `roles` is explicitly present (even empty).
  if (user.roles !== undefined && user.roles !== null) {
    if (!Array.isArray(user.roles)) return [];
    const seen = new Set<UserRole>();
    const resolved: UserRole[] = [];
    for (const entry of user.roles) {
      if (!isValidRole(entry)) return [];
      if (!seen.has(entry)) {
        seen.add(entry);
        resolved.push(entry);
      }
    }
    return resolved;
  }
  return isValidRole(user.role) ? [user.role] : [];
}

export function primaryUserRole(
  roles: readonly UserRole[],
): UserRole | undefined {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("mentor")) return "mentor";
  return roles[0];
}

export function userHasRole(
  user: { roles?: unknown; role?: unknown },
  role: UserRole,
): boolean {
  return resolveUserRoles(user).includes(role);
}

export const DEFAULT_USER: DevCraftUser = {
  firstName: "",
  fullName: "",
  initials: "",
  email: "",
  username: "",
};
let profile: DevCraftUser = DEFAULT_USER;
let cachedToken: string | null = null;
let cachedTokenUser: DevCraftUser | null = null;

export function subscribeStoredUser(listener: () => void): () => void {
  window.addEventListener("devcraft_user_changed", listener);
  const stopToken = subscribeAccessToken(listener);
  return () => {
    window.removeEventListener("devcraft_user_changed", listener);
    stopToken();
  };
}

function userFromTokenClaims(): DevCraftUser | null {
  const claims = getAccessTokenClaims();
  if (!claims) return null;
  const subject = typeof claims.sub === "string" ? claims.sub : undefined;
  const email = typeof claims.email === "string" ? claims.email : "";
  const rawName =
    (typeof claims.fullName === "string" && claims.fullName.trim()) ||
    (typeof claims.name === "string" && claims.name.trim()) ||
    "";
  if (!subject && !rawName && !email) return null;
  const parts = rawName.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || "";
  const initials = parts
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const roles = resolveUserRoles({ roles: claims.roles, role: claims.role });
  const role = primaryUserRole(roles);
  return {
    subject,
    firstName,
    fullName: rawName,
    initials,
    email,
    username:
      typeof claims.username === "string" && claims.username.trim()
        ? claims.username.trim()
        : "",
    role,
    roles,
  };
}

export function getStoredUser(): DevCraftUser {
  const activeSubject = getAccessTokenSubject();
  if (profile.subject && profile.subject === activeSubject) {
    return profile;
  }
  const token = getAccessToken();
  if (!token) {
    cachedToken = null;
    cachedTokenUser = null;
    return DEFAULT_USER;
  }
  if (token === cachedToken && cachedTokenUser) {
    return cachedTokenUser;
  }
  const derived = userFromTokenClaims();
  if (!derived) {
    cachedToken = null;
    cachedTokenUser = null;
    return DEFAULT_USER;
  }
  cachedToken = token;
  cachedTokenUser = derived;
  return derived;
}

export function saveStoredUser(user: Partial<DevCraftUser>): DevCraftUser {
  cachedToken = null;
  cachedTokenUser = null;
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
  cachedToken = null;
  cachedTokenUser = null;
  profile = DEFAULT_USER;
  clearAccessToken();
  window.dispatchEvent(
    new CustomEvent("devcraft_user_changed", { detail: profile }),
  );
}
