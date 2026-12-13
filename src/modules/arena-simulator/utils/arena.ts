import type { Challenge } from '../types/arena';

export const MAX_LIVES = 3;
export const XP_PER_LEVEL = 500;

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export function levelInfo(xp: number) {
  const level = Math.max(1, Math.floor(xp / XP_PER_LEVEL) + 2);
  const into = xp % XP_PER_LEVEL;
  return {
    level,
    next: level + 1,
    into,
    needed: XP_PER_LEVEL,
    remaining: XP_PER_LEVEL - into,
    percent: Math.round(into / XP_PER_LEVEL * 100)
  };
}

export function validateFix(challenge: Challenge, code: string): boolean {
  const passesRequired = challenge.requiredPatterns.every((p) => new RegExp(p).test(code));
  const hitsForbidden = challenge.forbiddenPatterns.some((p) => new RegExp(p).test(code));
  return passesRequired && !hitsForbidden;
}
