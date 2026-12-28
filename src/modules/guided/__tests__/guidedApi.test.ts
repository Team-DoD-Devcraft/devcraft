// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken, rejectAccessToken } from '../../../utils/accessToken';
import { fetchAllUserProgress, fetchGuidedProjects } from '../services/guidedApi';

vi.mock('../../../utils/accessToken', () => ({
  getAccessToken: vi.fn(),
  rejectAccessToken: vi.fn(),
}));

const fetchMock = vi.fn<typeof fetch>();
const getAccessTokenMock = vi.mocked(getAccessToken);
const rejectAccessTokenMock = vi.mocked(rejectAccessToken);

beforeEach(() => {
  fetchMock.mockReset();
  getAccessTokenMock.mockReset();
  rejectAccessTokenMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('guidedApi Central Auth integration', () => {
  it('uses Central Auth Bearer token for authenticated requests without calling /api/auth/session', async () => {
    getAccessTokenMock.mockReturnValue('central-auth-jwt');
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: [
          {
            projectSlug: 'mern-task-manager',
            currentStepIndex: 1,
            completedSteps: ['step-1'],
            clearedConceptChecks: ['step-1'],
            totalXpEarned: 60,
            status: 'in_progress',
          },
        ],
      })
    );

    const rows = await fetchAllUserProgress();

    expect(rows).toHaveLength(1);
    expect(getAccessTokenMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/guided/progress');
    expect(String(url)).not.toContain('/auth/session');
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer central-auth-jwt');
    expect(headers['X-DevCraft-Request']).toBe('1');
  });

  it('rejects the Central Auth token on 401 and returns fallback without minting a dev session', async () => {
    getAccessTokenMock.mockReturnValue('expired-central-jwt');
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Expired' }), { status: 401 })
    );

    const rows = await fetchAllUserProgress();

    expect(rows).toEqual([]);
    expect(rejectAccessTokenMock).toHaveBeenCalledWith('expired-central-jwt');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('/auth/session');
  });

  it('does not read Central Auth token for public catalog requests', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ data: [] }));

    await fetchGuidedProjects();

    expect(getAccessTokenMock).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
