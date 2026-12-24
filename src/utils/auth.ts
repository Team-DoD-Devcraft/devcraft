import { clearAccessToken, getAccessTokenSubject } from "./accessToken";

export interface DevCraftUser {
  subject?: string;
  role?: "student" | "mentor" | "admin";
  firstName: string;
  fullName: string;
  initials: string;
  email: string;
  username: string;
}

export const DEFAULT_USER: DevCraftUser = {
  firstName: "",
  fullName: "",
  initials: "",
  email: "",
  username: "",
};
let profile: DevCraftUser = DEFAULT_USER;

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
