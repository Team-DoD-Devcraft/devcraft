import { Community, seedCommunities } from '../data/communities';

const COMMUNITIES_KEY = 'devcraft-community-created';
const MEMBERSHIPS_KEY = 'devcraft-community-memberships';

function read<T>(key: string, fallback: T): T {
  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, value: T) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* keep the page usable without storage */ }
}

export function listCommunities(): Community[] {
  return [...read<Community[]>(COMMUNITIES_KEY, []), ...seedCommunities];
}

export function listMemberships(username: string): string[] {
  return read<Record<string, string[]>>(MEMBERSHIPS_KEY, {})[username] ?? [];
}

export function toggleMembership(username: string, communityId: string): string[] {
  const memberships = read<Record<string, string[]>>(MEMBERSHIPS_KEY, {});
  const current = memberships[username] ?? [];
  memberships[username] = current.includes(communityId)
    ? current.filter((id) => id !== communityId)
    : [...current, communityId];
  write(MEMBERSHIPS_KEY, memberships);
  return memberships[username];
}

export function createCommunity(community: Community): void {
  write(COMMUNITIES_KEY, [community, ...read<Community[]>(COMMUNITIES_KEY, [])]);
}
