import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRightIcon,
  Clock3Icon,
  EyeIcon,
  FileTextIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react';
import { toast } from 'sonner';
import { BlogArticle } from '../data/blogs';
import { BlogSectionNav } from '../components/BlogSectionNav';
import { mapApiBlogToArticle } from '../services/blogService';
import { BlogPagination, deleteBlog, fetchMyBlogs } from '../services/blogApi';

export function BlogMyPage() {
  const [articles, setArticles] = useState<BlogArticle[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | 'draft' | 'published'>('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<BlogPagination | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    void fetchMyBlogs(undefined, { page, limit: 10, status, ...(query.trim() ? { q: query.trim() } : {}) }, controller.signal)
      .then((result) => {
        setArticles(result.data.map(mapApiBlogToArticle));
        setPagination(result.pagination);
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof Error && requestError.name === 'AbortError') return;
        setError(requestError instanceof Error ? requestError.message : 'Could not load your blogs.');
      });
    return () => controller.abort();
  }, [page, query, retry, status]);

  const visibleArticles = useMemo(() => {
    const search = query.trim().toLowerCase();
    return articles.filter((article) =>
      `${article.title} ${article.summary} ${article.category}`.toLowerCase().includes(search),
    );
  }, [articles, query]);

  const totalReads = articles.reduce((sum, article) => sum + article.reads, 0);
  const categoryCount = new Set(articles.map((article) => article.category)).size;

  const removeArticle = (article: BlogArticle) => {
    const confirmed = window.confirm(`Delete “${article.title}” from your published blogs?`);
    if (!confirmed) return;
    void deleteBlog(undefined, article.id).then(() => {
      setArticles((current) => current.filter((item) => item.id !== article.id));
      toast.success('Article deleted');
    }).catch((deleteError: unknown) => toast.error(deleteError instanceof Error ? deleteError.message : 'Could not delete this article.'));
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7 pb-12">
      <BlogSectionNav active="My Blogs" />

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand">Your writing workspace</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">My Blogs</h1>
          <p className="mt-2 text-sm leading-6 text-muted">Manage the articles you have published to the community.</p>
        </div>
        <Link to="/blogs/write" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2">
          <PlusIcon className="h-4 w-4" /> Write a Blog
        </Link>
      </header>

      <section aria-label="Blog writing statistics" className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-sm text-muted"><span>Published articles</span><FileTextIcon className="h-4 w-4 text-brand" /></div>
          <p className="mt-3 text-3xl font-extrabold text-ink-900">{articles.filter((article) => article.status === 'published').length}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-sm text-muted"><span>Total reads</span><EyeIcon className="h-4 w-4 text-brand" /></div>
          <p className="mt-3 text-3xl font-extrabold text-ink-900">{totalReads.toLocaleString()}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-sm text-muted"><span>Topics covered</span><Clock3Icon className="h-4 w-4 text-brand" /></div>
          <p className="mt-3 text-3xl font-extrabold text-ink-900">{categoryCount}</p>
        </div>
      </section>

      <section aria-labelledby="my-articles-heading">
        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="my-articles-heading" className="text-xl font-bold tracking-tight text-ink-900">Published articles</h2>
            <p className="mt-1 text-sm text-muted">{articles.length} {articles.length === 1 ? 'article' : 'articles'} in your account</p>
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search your articles" className="h-10 w-full rounded-xl border border-line bg-white pl-10 pr-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
          </label>
          <label className="text-sm text-muted">Status <select aria-label="Filter your blogs by status" value={status} onChange={(event) => { setStatus(event.target.value as 'all' | 'draft' | 'published'); setPage(1); }} className="ml-2 h-10 rounded-xl border border-line bg-white px-3 font-semibold text-ink-700"><option value="all">All</option><option value="draft">Drafts</option><option value="published">Published</option></select></label>
        </div>

        {error ? (
          <div role="alert" className="rounded-2xl border border-danger/20 bg-white px-6 py-10 text-center">
            <h3 className="text-base font-bold text-ink-900">Your blogs could not be loaded</h3>
            <p className="mt-2 text-sm text-muted">{error}</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">Try again</button>
          </div>
        ) : visibleArticles.length ? (
          <div className="space-y-3">
            {visibleArticles.map((article) => (
              <article key={article.id} className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">{article.category}</span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${article.status === 'draft' ? 'bg-amber-50 text-amber-700' : 'bg-success-50 text-success-700'}`}>{article.status === 'draft' ? 'Draft' : 'Published'}</span>
                  </div>
                  <h3 className="mt-3 truncate text-lg font-bold text-ink-900">{article.title}</h3>
                  <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted">{article.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
                    <span>{article.publishedAt}</span>
                    <span className="inline-flex items-center gap-1"><EyeIcon className="h-3.5 w-3.5" /> Reads not tracked</span>
                    <span>{article.readMinutes} min read</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link to={`/blogs/write?edit=${encodeURIComponent(article.id)}`} className="inline-flex h-10 items-center rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink-700 transition hover:border-brand hover:text-brand">Edit</Link>
                  <Link to={`/blogs/${article.slug}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-ink-700 transition hover:border-brand hover:text-brand">
                    View <ArrowUpRightIcon className="h-4 w-4" />
                  </Link>
                  <button type="button" onClick={() => removeArticle(article)} aria-label={`Delete ${article.title}`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line text-ink-500 transition hover:border-danger hover:bg-danger-soft hover:text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-danger">
                    <Trash2Icon className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
            <FileTextIcon className="mx-auto h-9 w-9 text-ink-300" />
            <h3 className="mt-3 text-base font-bold text-ink-900">{query ? 'No matching articles' : 'Your published articles will appear here'}</h3>
            <p className="mt-1 text-sm text-muted">{query ? 'Try a different title or topic.' : 'Share your first tutorial or development idea with the community.'}</p>
            {query ? (
              <button type="button" onClick={() => setQuery('')} className="mt-4 text-sm font-semibold text-brand hover:text-brand-hover">Clear search</button>
            ) : (
              <Link to="/blogs/write" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-hover">Write your first blog <ArrowUpRightIcon className="h-4 w-4" /></Link>
            )}
          </div>
        )}
        {!error && pagination && pagination.pages > 1 && <nav aria-label="Your blog pages" className="mt-5 flex items-center justify-center gap-3">
          <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-ink-700 disabled:opacity-50">Previous</button>
          <span className="text-sm text-muted">Page {pagination.page} of {pagination.pages}</span>
          <button type="button" disabled={page >= pagination.pages} onClick={() => setPage((value) => value + 1)} className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold text-ink-700 disabled:opacity-50">Next</button>
        </nav>}
      </section>
    </div>
  );
}

export default BlogMyPage;
