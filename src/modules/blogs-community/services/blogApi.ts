type ApiEnvelope<T> = {
  success: boolean;
  data?: T;
  message?: string;
  pagination?: BlogPagination;
};

export interface BlogPagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface ApiBlog {
  _id?: string;
  id?: string;
  slug: string;
  title: string;
  excerpt: string;
  content?: string;
  coverImage?: string;
  tags?: string[];
  authorId?: string;
  authorName?: string;
  status?: 'draft' | 'published';
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BlogListQuery {
  page: number;
  limit: number;
  q?: string;
  tag?: string;
  sort?: 'newest' | 'oldest';
}

export interface BlogWriteInput {
  title: string;
  slug?: string;
  excerpt: string;
  content: string;
  coverImage?: string;
  tags: string[];
  status: 'draft' | 'published';
}

export interface BlogInteractionState {
  liked: boolean;
  bookmarked: boolean;
  likeCount: number;
}

export class BlogApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'BlogApiError';
  }
}

function getApiBaseUrl(): string {
  const configured = (import.meta as ImportMeta & { env?: Record<string, string | undefined> })
    .env?.VITE_COMMUNITY_API_URL?.trim();
  if (!configured) throw new BlogApiError('VITE_COMMUNITY_API_URL is not configured.');
  return configured.replace(/\/+$/, '');
}

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    accessToken?: string;
    signal?: AbortSignal;
  } = {},
): Promise<ApiEnvelope<T>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: options.method ?? 'GET',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new BlogApiError('Could not connect to the Community API. Check the server and try again.');
  }

  const body = response.status === 204
    ? { success: true } as ApiEnvelope<T>
    : await response.json().catch(() => null) as ApiEnvelope<T> | null;
  const expectsData = options.method !== 'DELETE' && response.status !== 204;
  if (!response.ok || !body?.success || (expectsData && body.data === undefined)) {
    throw new BlogApiError(body?.message || `The Community API request failed (${response.status}).`, response.status);
  }
  return body;
}

export async function fetchPublishedBlogs(
  query: BlogListQuery,
  signal?: AbortSignal,
): Promise<{ data: ApiBlog[]; pagination: BlogPagination }> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.tag?.trim()) params.set('tag', query.tag.trim());
  if (query.sort && query.sort !== 'newest') params.set('sort', query.sort);
  const body = await request<ApiBlog[]>(`/blogs?${params}`, { signal });
  if (!Array.isArray(body.data) || !body.pagination) throw new BlogApiError('The Community API returned an invalid blog list.');
  return { data: body.data, pagination: body.pagination };
}

export async function fetchPublishedBlogBySlug(slug: string, signal?: AbortSignal): Promise<ApiBlog> {
  const body = await request<ApiBlog>(`/blogs/${encodeURIComponent(slug)}`, { signal });
  if (!body.data) throw new BlogApiError('The Community API returned an invalid blog detail.');
  return body.data;
}

export async function fetchRelatedBlogs(slug: string, limit = 3, signal?: AbortSignal): Promise<ApiBlog[]> {
  const body = await request<ApiBlog[]>(`/blogs/${encodeURIComponent(slug)}/related?limit=${limit}`, { signal });
  if (!Array.isArray(body.data)) throw new BlogApiError('The Community API returned an invalid related blog list.');
  return body.data;
}

function requireToken(accessToken: string | undefined): string {
  if (!accessToken?.trim()) throw new BlogApiError('Sign in with Central Auth to use blog management.');
  return accessToken.trim();
}

export async function fetchMyBlogs(
  accessToken: string | undefined,
  query: BlogListQuery & { status?: 'draft' | 'published' | 'all' },
  signal?: AbortSignal,
): Promise<{ data: ApiBlog[]; pagination: BlogPagination }> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.status && query.status !== 'all') params.set('status', query.status);
  const body = await request<ApiBlog[]>(`/blogs/mine?${params}`, { accessToken: requireToken(accessToken), signal });
  if (!Array.isArray(body.data) || !body.pagination) throw new BlogApiError('The Community API returned an invalid author blog list.');
  return { data: body.data, pagination: body.pagination };
}

export async function fetchMyBlogById(accessToken: string | undefined, id: string, signal?: AbortSignal): Promise<ApiBlog> {
  const body = await request<ApiBlog>(`/blogs/mine/${encodeURIComponent(id)}`, { accessToken: requireToken(accessToken), signal });
  if (!body.data) throw new BlogApiError('The Community API returned an invalid author blog.');
  return body.data;
}

export async function createBlog(accessToken: string | undefined, input: BlogWriteInput): Promise<ApiBlog> {
  const body = await request<ApiBlog>('/blogs', { method: 'POST', accessToken: requireToken(accessToken), body: input });
  if (!body.data) throw new BlogApiError('The Community API returned an invalid created blog.');
  return body.data;
}

export async function updateBlog(accessToken: string | undefined, id: string, input: Partial<BlogWriteInput>): Promise<ApiBlog> {
  const body = await request<ApiBlog>(`/blogs/${encodeURIComponent(id)}`, { method: 'PATCH', accessToken: requireToken(accessToken), body: input });
  if (!body.data) throw new BlogApiError('The Community API returned an invalid updated blog.');
  return body.data;
}

export async function deleteBlog(accessToken: string | undefined, id: string): Promise<void> {
  await request<never>(`/blogs/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken: requireToken(accessToken) });
}

export async function fetchBlogInteraction(accessToken: string | undefined, id: string): Promise<BlogInteractionState> {
  const body = await request<BlogInteractionState>(`/blogs/${encodeURIComponent(id)}/interaction`, { accessToken: requireToken(accessToken) });
  if (!body.data) throw new BlogApiError('The Community API returned invalid interaction state.');
  return body.data;
}

export async function setBlogInteraction(
  accessToken: string | undefined,
  id: string,
  kind: 'like' | 'bookmark',
  active: boolean,
): Promise<{ active: boolean; likeCount?: number }> {
  const body = await request<{ active: boolean; likeCount?: number }>(`/blogs/${encodeURIComponent(id)}/${kind}`, {
    method: active ? 'PUT' : 'DELETE',
    accessToken: requireToken(accessToken),
  });
  if (!body.data) throw new BlogApiError('The Community API returned invalid interaction state.');
  return body.data;
}

export async function fetchBookmarkedBlogs(
  accessToken: string | undefined,
  page = 1,
  limit = 10,
  signal?: AbortSignal,
): Promise<{ data: ApiBlog[]; pagination: BlogPagination }> {
  const body = await request<ApiBlog[]>(`/blogs/bookmarks/mine?page=${page}&limit=${limit}`, { accessToken: requireToken(accessToken), signal });
  if (!Array.isArray(body.data) || !body.pagination) throw new BlogApiError('The Community API returned an invalid bookmark list.');
  return { data: body.data, pagination: body.pagination };
}
