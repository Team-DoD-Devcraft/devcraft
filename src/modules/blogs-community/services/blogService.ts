import { BlogArticle, blogArticles } from '../data/blogs';
import { blogCategories } from '../data/blogs';
import {
  ApiBlog,
  BlogListQuery,
  BlogPagination,
  fetchPublishedBlogBySlug,
  fetchRelatedBlogs,
  fetchPublishedBlogs,
} from './blogApi';

const ARTICLES_KEY = 'devcraft-user-blog-articles';
const SAVED_BLOGS_KEY = 'devcraft-saved-blogs';
const articleAccents = [
  'from-blue-500/25 via-cyan-400/15 to-violet-500/25',
  'from-cyan-500/25 via-sky-400/15 to-blue-500/25',
  'from-emerald-500/25 via-teal-400/15 to-cyan-500/25',
  'from-fuchsia-500/25 via-violet-400/15 to-indigo-500/25',
  'from-amber-500/25 via-orange-400/15 to-rose-500/25',
];

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 1
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
    : (parts[0]?.slice(0, 2) || 'CM').toUpperCase();
}

function formatPublishedDate(value?: string, fallback?: string): string {
  const dateValue = value || fallback;
  if (!dateValue) return 'Date unavailable';
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function readMinutes(content?: string): number {
  if (!content?.trim()) return 0;
  return Math.max(1, Math.ceil(content.trim().split(/\s+/).length / 220));
}

function accentFor(slug: string): string {
  const hash = [...slug].reduce((value, character) => value + character.charCodeAt(0), 0);
  return articleAccents[hash % articleAccents.length];
}

function categoryFor(tags?: string[]): string {
  const tag = tags?.find((value) => value.trim());
  if (!tag) return 'General';
  return blogCategories.find((category) => category !== 'All Articles' && category.toLowerCase() === tag.toLowerCase()) || tag;
}

export function mapApiBlogToArticle(blog: ApiBlog): BlogArticle {
  const id = blog._id || blog.id;
  if (!id) throw new Error('The Community API returned a blog without a MongoDB ID.');
  const author = blog.authorName?.trim() || 'Unknown author';
  const content = typeof blog.content === 'string' ? blog.content : undefined;

  return {
    id,
    slug: blog.slug,
    title: blog.title,
    summary: blog.excerpt,
    category: categoryFor(blog.tags),
    ...(blog.tags ? { tags: blog.tags } : {}),
    author,
    initials: initialsFor(author),
    publishedAt: formatPublishedDate(blog.publishedAt, blog.createdAt),
    readMinutes: readMinutes(content),
    reads: 0,
    verifiedMentor: false,
    featured: false,
    accent: accentFor(blog.slug),
    ...(content ? { content } : {}),
    ...(blog.coverImage ? { coverImage: blog.coverImage } : {}),
    status: blog.status ?? 'published',
  };
}

export async function listPublishedBlogArticles(
  query: BlogListQuery,
  signal?: AbortSignal,
): Promise<{ articles: BlogArticle[]; pagination: BlogPagination }> {
  const result = await fetchPublishedBlogs(query, signal);
  return { articles: result.data.map(mapApiBlogToArticle), pagination: result.pagination };
}

export async function getPublishedBlogArticle(slug: string, signal?: AbortSignal): Promise<BlogArticle> {
  return mapApiBlogToArticle(await fetchPublishedBlogBySlug(slug, signal));
}

export async function getRelatedBlogArticles(slug: string, signal?: AbortSignal): Promise<BlogArticle[]> {
  return (await fetchRelatedBlogs(slug, 3, signal)).map(mapApiBlogToArticle);
}

function readList<T>(key: string): T[] {
  try {
    const value = window.localStorage.getItem(key);
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function listSavedBlogIds(): string[] {
  return readList<string>(SAVED_BLOGS_KEY);
}

export function setBlogSaved(id: string, saved: boolean): string[] {
  const current = listSavedBlogIds();
  const next = saved ? Array.from(new Set([...current, id])) : current.filter((item) => item !== id);
  try {
    window.localStorage.setItem(SAVED_BLOGS_KEY, JSON.stringify(next));
  } catch {
    // The current frontend can still update in memory when browser storage is unavailable.
  }
  return next;
}

export function listBlogArticles(): BlogArticle[] {
  const authoredArticles = readList<BlogArticle>(ARTICLES_KEY);
  return [...authoredArticles.filter((article) => article.status !== 'draft'), ...blogArticles];
}

export function listAuthoredBlogArticles(username: string): BlogArticle[] {
  return readList<BlogArticle>(ARTICLES_KEY).filter((article) => article.ownerUsername === username);
}

export function findBlogArticle(slug: string): BlogArticle | undefined {
  return [...readList<BlogArticle>(ARTICLES_KEY), ...blogArticles].find((article) => article.slug === slug);
}

export function publishBlogArticle(article: BlogArticle): void {
  const current = readList<BlogArticle>(ARTICLES_KEY).filter((item) => item.id !== article.id);
  current.unshift({ ...article, status: 'published' });
  window.localStorage.setItem(ARTICLES_KEY, JSON.stringify(current));
}

export function deleteAuthoredBlogArticle(id: string, ownerUsername: string): boolean {
  const current = readList<BlogArticle>(ARTICLES_KEY);
  if (!current.some((article) => article.id === id && article.ownerUsername === ownerUsername)) return false;
  window.localStorage.setItem(
    ARTICLES_KEY,
    JSON.stringify(current.filter((article) => article.id !== id)),
  );
  return true;
}
