import { clearAccessToken, getAccessTokenSubject } from "./accessToken";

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

export function getStoredUser(): DevCraftUser {
  return profile.subject && profile.subject === getAccessTokenSubject()
    ? profile
    : DEFAULT_USER;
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
