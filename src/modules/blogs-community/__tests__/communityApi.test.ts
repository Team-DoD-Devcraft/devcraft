import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken } from '../../../utils/accessToken';

vi.mock('../../../utils/accessToken', () => ({
  getAccessToken: vi.fn(),
}));

type CommunityApi = typeof import('../services/communityApi');

const community = {
  _id: '6650aaf01234567890123456',
  slug: 'frontend-builders',
  name: 'Frontend Builders',
  description: 'A group for frontend developers.',
  topic: 'Web Development',
  ownerName: 'Community Owner',
  members: 12,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-02T00:00:00.000Z',
};

const message = {
  _id: '6650aaf01234567890123457',
  communityId: community._id,
  authorId: 'central-auth-subject',
  authorName: 'Community Owner',
  body: 'Hello, Community!',
  createdAt: '2025-01-03T00:00:00.000Z',
};

const fetchMock = vi.fn<typeof fetch>();
const accessTokenMock = vi.mocked(getAccessToken);
let api: CommunityApi;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function lastRequest(): { url: URL; init: RequestInit } {
  const [input, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] ?? [];
  if (input === undefined) throw new Error('Expected a fetch request.');
  return { url: new URL(String(input)), init: init ?? {} };
}

function requestHeaders(init: RequestInit): Headers {
  return new Headers(init.headers);
}

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('VITE_COMMUNITY_API_URL', 'http://localhost:5004/api');
  fetchMock.mockReset();
  accessTokenMock.mockReset();
  accessTokenMock.mockReturnValue('central-auth-access-token');
  vi.stubGlobal('fetch', fetchMock);
  api = await import('../services/communityApi');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Community API service', () => {
  it('requests the filtered Community page with search and pagination parameters', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({
      success: true,
      data: [community],
      pagination: { page: 2, limit: 5, total: 6, pages: 2 },
    }));

    const result = await api.listCommunities({
      q: 'react hooks',
      topic: 'Web Development',
      page: 2,
      limit: 5,
    });

    const { url, init } = lastRequest();
    expect(url.pathname).toBe('/api/communities');
    expect(url.searchParams.get('q')).toBe('react hooks');
    expect(url.searchParams.get('topic')).toBe('Web Development');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('limit')).toBe('5');
    expect(init.method).toBe('GET');
    expect(result.communities[0]).toMatchObject({ id: community._id, slug: community.slug });
    expect(result.pagination).toEqual({ page: 2, limit: 5, total: 6, pages: 2 });
    expect(accessTokenMock).not.toHaveBeenCalled();
  });

  it('loads My Communities from the authenticated endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: [community] }));

    const result = await api.listMyCommunities();

    const { url, init } = lastRequest();
    expect(url.pathname).toBe('/api/communities/mine');
    expect(requestHeaders(init).get('Authorization')).toBe('Bearer central-auth-access-token');
    expect(accessTokenMock).toHaveBeenCalledOnce();
    expect(result[0]?.id).toBe(community._id);
  });

  it('creates a Community with the expected authenticated POST request', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: community }, 201));
    const payload = {
      name: community.name,
      description: community.description,
      topic: 'Web Development' as const,
    };

    await api.createCommunity(payload);

    const { url, init } = lastRequest();
    expect(url.pathname).toBe('/api/communities');
    expect(init.method).toBe('POST');
    expect(requestHeaders(init).get('Authorization')).toBe('Bearer central-auth-access-token');
    expect(requestHeaders(init).get('Content-Type')).toBe('application/json');
    expect(init.body).toBe(JSON.stringify(payload));
  });

  it('uses PUT to join and DELETE to leave the requested Community', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ success: true, data: community }))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: community }));

    await api.setMembership(community._id, true);
    const joinRequest = lastRequest();
    expect(joinRequest.url.pathname).toBe(`/api/communities/${community._id}/membership`);
    expect(joinRequest.init.method).toBe('PUT');

    await api.setMembership(community._id, false);
    const leaveRequest = lastRequest();
    expect(leaveRequest.url.pathname).toBe(`/api/communities/${community._id}/membership`);
    expect(leaveRequest.init.method).toBe('DELETE');
    expect(requestHeaders(leaveRequest.init).get('Authorization')).toBe('Bearer central-auth-access-token');
  });

  it('loads cursor-paginated message history and maps MongoDB IDs', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({
      success: true,
      data: [message],
      pagination: { limit: 7, hasMore: true, nextCursor: 'opaque-cursor' },
    }));

    const result = await api.listCommunityMessages(community._id, {
      before: 'previous-page-cursor',
      limit: 7,
    });

    const { url, init } = lastRequest();
    expect(url.pathname).toBe(`/api/communities/${community._id}/messages`);
    expect(url.searchParams.get('before')).toBe('previous-page-cursor');
    expect(url.searchParams.get('limit')).toBe('7');
    expect(requestHeaders(init).get('Authorization')).toBe('Bearer central-auth-access-token');
    expect(result.messages).toEqual([{ ...message, id: message._id }]);
    expect(result.pagination).toEqual({ hasMore: true, nextCursor: 'opaque-cursor', limit: 7 });
  });

  it('preserves API error messages and HTTP status codes', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: false, message: 'Membership required.' }, 403));

    await expect(api.listMyCommunities()).rejects.toMatchObject({
      name: 'CommunityApiError',
      message: 'Membership required.',
      status: 403,
    });
  });

  it('reports an unreadable response when the API returns invalid JSON', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not-json', { status: 502 }));

    await expect(api.listCommunities({})).rejects.toMatchObject({
      name: 'CommunityApiError',
      message: 'The Community API returned an unreadable response (502).',
      status: 502,
    });
  });

  it('reports network failures without making another request', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('network unavailable'));

    await expect(api.listCommunities({})).rejects.toMatchObject({
      name: 'CommunityApiError',
      message: 'Could not connect to the Community API. Check that the backend is running and try again.',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects a Community list response with missing or malformed data', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));

    await expect(api.listCommunities({})).rejects.toMatchObject({
      name: 'CommunityApiError',
      message: 'The Community API returned an invalid community list.',
    });
  });

  it('rejects message history with malformed cursor pagination data', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({
      success: true,
      data: [message],
      pagination: { limit: 5, hasMore: 'yes', nextCursor: null },
    }));

    await expect(api.listCommunityMessages(community._id)).rejects.toMatchObject({
      name: 'CommunityApiError',
      message: 'The Community API returned an invalid message page.',
    });
  });

  it('does not send authenticated requests when the Central Auth token is missing', async () => {
    accessTokenMock.mockReturnValueOnce(null);

    await expect(api.listMyCommunities()).rejects.toMatchObject({
      name: 'CommunityApiError',
      message: 'Sign in with Central Auth to use Community features.',
      status: 401,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
