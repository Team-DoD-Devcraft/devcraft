import { BlogArticle, blogArticles } from '../data/blogs';

const ARTICLES_KEY = 'devcraft-user-blog-articles';
const SAVED_BLOGS_KEY = 'devcraft-saved-blogs';

function readList<T>(key: string): T[] {
  try {
    const value = window.localStorage.getItem(key);
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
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
