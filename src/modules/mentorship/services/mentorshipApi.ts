import { getAccessToken } from '../../../utils/accessToken';
import { restore } from '../../../utils/centralSession';

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL ||
  (typeof window !== 'undefined' &&
  window.location.hostname.endsWith('.up.railway.app')
    ? 'https://mentorship-backend-production-b1af54b9.up.railway.app/api'
    : 'http://localhost:5000/api');

export type MentorServiceItem = {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  priceLkr: number;
  isPrimary?: boolean;
};

export type Mentor = {
  id: string;
  name: string;
  email?: string;
  role: string;
  skills: string[];
  fee: number;
  durationMin: number;
  description: string;
  availabilitySlots?: string[];
  services?: MentorServiceItem[];
};

export type SessionStatus = 'Upcoming' | 'Completed' | 'Cancelled';

export type Session = {
  id: string;
  mentorId: string;
  mentorName?: string;
  mentorRole?: string;
  studentName?: string;
  studentEmail?: string;
  topic: string;
  date: string;
  time: string;
  duration: number;
  status: SessionStatus;
  fee: number;
  discountApplied: number;
  meetingLink?: string;
  exactStartTime?: string;
  cancellationReason?: string;
};

export type WalletSummary = {
  available: number;
  dailyFree: number;
  purchased: number;
  usedToday: number;
  usedThisWeek: number;
};

export type CoinPackage = {
  id: string;
  coins: number;
  price: number;
  note?: string;
};

export type CoinActivity = {
  id: string;
  date: string;
  type: 'allocation' | 'ai' | 'purchase';
  label: string;
  coins: number;
  description: string;
};

export type Reward = {
  id: string;
  title: string;
  meta: string[];
  description: string;
  originalPrice: number;
  discountPct: number;
  maxUses?: number;
  remainingUses?: number;
};

export type UsedReward = {
  id: string;
  title: string;
  usedOn: string;
  mentor: string;
  topic: string;
  saved: number;
};

export type AIMentorMode = 'explain' | 'debug' | 'review';

export type AIChatTurn = {
  role: 'user' | 'ai';
  text: string;
};

export type AiChatMessageItem = {
  id: string;
  role: 'user' | 'ai';
  text: string;
  provider?: 'gemini' | 'fallback';
  tokensUsed?: number;
  createdAt?: string;
};

export type AiChatSessionSummary = {
  chatId: string;
  title: string;
  mode: AIMentorMode;
  messageCount: number;
  updatedAt: string;
};

export type AiChatSession = {
  chatId: string;
  title: string;
  mode: AIMentorMode;
  messages: AiChatMessageItem[];
  updatedAt: string;
};

export type PayHereInitiateResponse =
  | {
      mode: 'payhere';
      checkoutUrl: string;
      payload: Record<string, string>;
    }
  | {
      mode: 'demo';
      orderId: string;
      amount: number;
      message: string;
    };

const inFlightGets = new Map<string, Promise<unknown>>();

async function request<T>(
  path: string,
  options?: RequestInit & { dedupe?: boolean },
): Promise<T> {
  const isGet = !options?.method || options.method.toUpperCase() === 'GET';
  const shouldDedupe = isGet && options?.dedupe !== false;
  if (shouldDedupe && inFlightGets.has(path)) {
    return inFlightGets.get(path) as Promise<T>;
  }

  const exec = (async (): Promise<T> => {
    let token = getAccessToken();
    if (!token) {
      await restore().catch(() => false);
      token = getAccessToken();
    }

    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (options?.body) {
      headers['Content-Type'] = 'application/json';
    }
    const { dedupe: _dedupe, ...fetchOptions } = options ?? {};
    const response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers: {
        ...headers,
        ...(fetchOptions.headers as Record<string, string> | undefined),
      },
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || `Request failed (HTTP ${response.status})`);
    }
    return data as T;
  })();

  if (shouldDedupe) {
    inFlightGets.set(path, exec);
    exec.finally(() => {
      inFlightGets.delete(path);
    });
  }

  return exec;
}

export function getMentors(search = '') {
  const trimmed = search.trim();
  const query = trimmed ? `?search=${encodeURIComponent(trimmed)}` : '';
  return request<{ mentors: Mentor[] }>(`/mentors${query}`);
}

export function getOrCreateMyMentorProfile(payload: {
  email: string;
  name: string;
  role?: string;
  skills?: string[];
}) {
  const params = new URLSearchParams({
    email: payload.email,
    name: payload.name,
  });
  if (payload.role) params.set('role', payload.role);
  if (payload.skills?.length) params.set('skills', payload.skills.join(','));

  return request<{ mentor: Mentor }>(`/mentors/profile?${params.toString()}`, {
    dedupe: false,
  });
}

export function getMentorById(mentorId: string) {
  return request<{ mentor: Mentor }>(`/mentors/${encodeURIComponent(mentorId)}`);
}

export function getSessions(status = 'All') {
  const query =
    status && status !== 'All'
      ? `?status=${encodeURIComponent(status)}`
      : '';
  return request<{ sessions: Session[] }>(`/sessions${query}`);
}

export function bookMentor(payload: {
  mentorId: string;
  date: string;
  time: string;
  topic: string;
  serviceId?: string;
  studentName?: string;
  studentEmail?: string;
  applyDiscount?: boolean;
}) {
  const params = new URLSearchParams({
    mentorId: payload.mentorId,
    date: payload.date,
    time: payload.time,
    topic: payload.topic,
  });
  if (payload.serviceId) {
    params.set('serviceId', payload.serviceId);
  }
  if (payload.studentName) {
    params.set('studentName', payload.studentName);
  }
  if (payload.studentEmail) {
    params.set('studentEmail', payload.studentEmail);
    params.set('userId', payload.studentEmail);
  }
  if (payload.applyDiscount) {
    params.set('applyDiscount', 'true');
  }
  return request<{ message: string; session: Session }>(
    `/book-mentor?${params.toString()}`,
    { dedupe: false },
  );
}

export function getWalletBalance() {
  return request<{ wallet: WalletSummary }>('/wallet/balance');
}

export function getWallet() {
  return request<{
    wallet: WalletSummary;
    packages: CoinPackage[];
    activity: CoinActivity[];
  }>('/wallet');
}

export function topUpWallet(packageId: string) {
  const params = new URLSearchParams({ packageId });
  return request<{
    message: string;
    wallet: WalletSummary;
    activity: CoinActivity[];
  }>(`/wallet/topup?${params.toString()}`, { dedupe: false });
}

export function getBackendHealth() {
  return request<{
    status: string;
    database?: string;
    aiConfigured?: boolean;
    payhereConfigured?: boolean;
  }>('/health');
}

export function getAiChats() {
  return request<{ chats: AiChatSessionSummary[] }>('/ai-chats', {
    dedupe: false,
  });
}

export function getAiChatById(chatId: string) {
  return request<{ chat: AiChatSession }>(
    `/ai-chats/${encodeURIComponent(chatId)}`,
    { dedupe: false },
  );
}

export function deleteAiChat(chatId: string) {
  return request<{ message: string }>(
    `/ai-chats/${encodeURIComponent(chatId)}/delete`,
    { dedupe: false },
  );
}

export function sendAiQuery(
  message: string,
  options?: {
    chatId?: string;
    mode?: AIMentorMode;
    codeSnippet?: string;
    history?: AIChatTurn[];
  },
) {
  const params = new URLSearchParams({
    message,
    mode: options?.mode || 'explain',
  });
  if (options?.chatId) params.set('chatId', options.chatId);
  if (options?.codeSnippet) params.set('codeSnippet', options.codeSnippet);
  if (options?.history?.length) {
    params.set('history', JSON.stringify(options.history));
  }
  return request<{
    chatId?: string;
    chatTitle?: string;
    reply: string;
    provider?: 'gemini' | 'fallback';
    tokensUsed?: number;
    coinsDeducted: number;
    wallet: WalletSummary;
  }>(`/ai-query?${params.toString()}`, { dedupe: false });
}

export function getRewards(params?: {
  userId?: string;
  xp?: number;
  rank?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.userId) qs.set('userId', params.userId);
  if (params?.xp !== undefined && Number.isFinite(params.xp)) {
    qs.set('xp', String(params.xp));
  }
  if (params?.rank !== undefined && Number.isFinite(params.rank)) {
    qs.set('rank', String(params.rank));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return request<{
    xp: number;
    rank: number;
    tierDiscountPct?: number;
    availableRewards: Reward[];
    usedRewards: UsedReward[];
  }>(`/rewards${suffix}`, { dedupe: false });
}

export function getMentorAvailability(mentorId: string, date: string) {
  return request<{
    mentorId: string;
    date: string;
    allSlots: string[];
    bookedTimes: string[];
    availableSlots: string[];
  }>(
    `/mentors/${encodeURIComponent(mentorId)}/availability?date=${encodeURIComponent(date)}`,
  );
}

export function cancelSession(
  sessionId: string,
  cancelledBy?: 'student' | 'mentor' | 'expired',
) {
  const qs = cancelledBy
    ? `?${new URLSearchParams({ cancelledBy }).toString()}`
    : '';
  return request<{ message: string; session: Session }>(
    `/sessions/${encodeURIComponent(sessionId)}/cancel${qs}`,
    { dedupe: false },
  );
}

export function completeSession(sessionId: string) {
  return request<{ message: string; session: Session }>(
    `/sessions/${encodeURIComponent(sessionId)}/complete`,
    { dedupe: false },
  );
}

export function updateMentorSlots(mentorId: string, slots: string[]) {
  const params = new URLSearchParams({ slots: slots.join(',') });
  return request<{ message: string; mentor: Mentor }>(
    `/mentors/${encodeURIComponent(mentorId)}/slots?${params.toString()}`,
    { dedupe: false },
  );
}

export function updateMentorProfile(
  mentorId: string,
  payload: {
    fee?: number;
    durationMin?: number;
    role?: string;
    description?: string;
    skills?: string[];
    services?: MentorServiceItem[];
  },
) {
  const params = new URLSearchParams();
  if (payload.fee !== undefined) params.set('fee', String(payload.fee));
  if (payload.durationMin !== undefined) {
    params.set('durationMin', String(payload.durationMin));
  }
  if (payload.role !== undefined) params.set('role', payload.role);
  if (payload.description !== undefined) {
    params.set('description', payload.description);
  }
  if (payload.skills !== undefined) {
    params.set('skills', payload.skills.join(','));
  }
  if (payload.services !== undefined) {
    params.set('services', JSON.stringify(payload.services));
  }
  return request<{ message: string; mentor: Mentor }>(
    `/mentors/${encodeURIComponent(mentorId)}/update?${params.toString()}`,
    { dedupe: false },
  );
}

export function updateSessionMeetingLink(
  sessionId: string,
  meetingLink: string,
  exactStartTime?: string,
) {
  const params = new URLSearchParams({ meetingLink });
  if (exactStartTime) {
    params.set('exactStartTime', exactStartTime);
  }
  return request<{ message: string; session: Session }>(
    `/sessions/${encodeURIComponent(sessionId)}/meeting-link?${params.toString()}`,
    { dedupe: false },
  );
}

export function initiatePayment(payload: {
  type: 'coin_topup' | 'mentor_booking';
  packageId?: string;
  sessionId?: string;
  amount: number;
  itemTitle: string;
}) {
  const params = new URLSearchParams({
    type: payload.type,
    amount: String(payload.amount),
    itemTitle: payload.itemTitle,
  });
  if (payload.packageId) params.set('packageId', payload.packageId);
  if (payload.sessionId) params.set('sessionId', payload.sessionId);
  return request<PayHereInitiateResponse>(
    `/payment/initiate?${params.toString()}`,
    { dedupe: false },
  );
}

export function submitPayHereForm(
  checkoutUrl: string,
  payload: Record<string, string>,
) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = checkoutUrl;

  Object.entries(payload).forEach(([key, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value;
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
}
