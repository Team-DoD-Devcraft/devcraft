import { getAccessToken } from '../../../utils/accessToken';
import { communityAccentByTopic, type CommunityMessage, type CommunityTopic } from '../data/communities';

export class CommunityApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'CommunityApiError';
  }
}

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data?: T;
  pagination?: {
    page?: number;
    limit: number;
    total?: number;
    pages?: number;
    hasMore?: boolean;
    nextCursor?: string | null;
  };
}

export interface ApiCommunity {
  _id: string;
  slug: string;
  name: string;
  description: string;
  topic: CommunityTopic;
  ownerName: string;
  members: number;
  createdAt: string;
  updatedAt: string;
}

const baseUrl = import.meta.env.VITE_COMMUNITY_API_URL?.trim().replace(/\/+$/, '');

async function request<T>(path: string, options: { method?: string; body?: unknown; auth?: boolean; signal?: AbortSignal } = {}): Promise<ApiEnvelope<T>> {
  if (!baseUrl) throw new CommunityApiError('VITE_COMMUNITY_API_URL is not configured.');
  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.auth) {
    const token = getAccessToken();
    if (!token) throw new CommunityApiError('Sign in with Central Auth to use Community features.', 401);
    headers.set('Authorization', `Bearer ${token}`);
  }
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new CommunityApiError('Could not connect to the Community API. Check that the backend is running and try again.');
  }
  const envelope = await response.json().catch(() => {
    throw new CommunityApiError(`The Community API returned an unreadable response (${response.status}).`, response.status);
  }) as ApiEnvelope<T>;
  if (!response.ok || !envelope?.success) {
    throw new CommunityApiError(envelope?.message || `The Community API request failed (${response.status}).`, response.status);
  }
  return envelope;
}

function mapCommunity(value: ApiCommunity) {
  if (!value._id) throw new CommunityApiError('The Community API returned a community without an ID.');
  const parts = value.name.trim().split(/\s+/).filter(Boolean);
  const initials = parts.length > 1
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
    : (parts[0]?.slice(0, 2) || 'CM').toUpperCase();
  return {
    id: value._id,
    slug: value.slug,
    name: value.name,
    description: value.description,
    topic: value.topic,
    members: value.members,
    ownerName: value.ownerName,
    initials,
    accent: communityAccentByTopic[value.topic],
  };
}

export async function listCommunities(query: { q?: string; topic?: CommunityTopic; page?: number; limit?: number }, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(query.page ?? 1), limit: String(query.limit ?? 12) });
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.topic) params.set('topic', query.topic);
  const result = await request<ApiCommunity[]>(`/communities?${params}`, { signal });
  if (!Array.isArray(result.data) || !result.pagination || typeof result.pagination.pages !== 'number') {
    throw new CommunityApiError('The Community API returned an invalid community list.');
  }
  return {
    communities: result.data.map(mapCommunity),
    pagination: {
      page: result.pagination.page ?? query.page ?? 1,
      limit: result.pagination.limit,
      total: result.pagination.total ?? 0,
      pages: result.pagination.pages,
    },
  };
}

export async function getCommunityBySlug(slug: string, signal?: AbortSignal) {
  const result = await request<ApiCommunity>(`/communities/${encodeURIComponent(slug)}`, { signal });
  if (!result.data) throw new CommunityApiError('The Community API returned an invalid community.');
  return mapCommunity(result.data);
}

export async function listMyCommunities(signal?: AbortSignal) {
  const result = await request<ApiCommunity[]>('/communities/mine', { auth: true, signal });
  if (!Array.isArray(result.data)) throw new CommunityApiError('The Community API returned an invalid membership list.');
  return result.data.map(mapCommunity);
}

export async function setMembership(id: string, joined: boolean) {
  const result = await request<ApiCommunity>(`/communities/${encodeURIComponent(id)}/membership`, {
    method: joined ? 'PUT' : 'DELETE',
    auth: true,
  });
  if (!result.data) throw new CommunityApiError('The Community API returned an invalid membership result.');
  return mapCommunity(result.data);
}

export async function createCommunity(input: { name: string; description: string; topic: CommunityTopic }) {
  const result = await request<ApiCommunity>('/communities', { method: 'POST', auth: true, body: input });
  if (!result.data) throw new CommunityApiError('The Community API returned an invalid created community.');
  return mapCommunity(result.data);
}

export async function listCommunityMessages(
  id: string,
  options: { before?: string; limit?: number } = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ limit: String(options.limit ?? 50) });
  if (options.before) params.set('before', options.before);
  const result = await request<Array<Omit<CommunityMessage, 'id'> & { _id: string }>>(
    `/communities/${encodeURIComponent(id)}/messages?${params}`,
    { auth: true, signal },
  );
  if (!Array.isArray(result.data) || !result.pagination ||
      typeof result.pagination.hasMore !== 'boolean' ||
      !(typeof result.pagination.nextCursor === 'string' || result.pagination.nextCursor === null)) {
    throw new CommunityApiError('The Community API returned an invalid message page.');
  }
  return {
    messages: result.data.map((message) => ({ ...message, id: message._id })),
    pagination: {
      hasMore: result.pagination.hasMore,
      nextCursor: result.pagination.nextCursor ?? null,
      limit: result.pagination.limit,
    },
  };
}

export async function createCommunityMessage(id: string, body: string) {
  const result = await request<Omit<CommunityMessage, 'id'> & { _id: string }>(
    `/communities/${encodeURIComponent(id)}/messages`,
    { method: 'POST', auth: true, body: { body } },
  );
  if (!result.data) throw new CommunityApiError('The Community API returned an invalid message.');
  return { ...result.data, id: result.data._id };
}
