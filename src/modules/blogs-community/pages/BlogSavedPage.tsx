import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRightIcon,
  BookmarkIcon,
  Clock3Icon,
  EyeIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react';
import { toast } from 'sonner';
import { BlogCategory, blogCategories } from '../data/blogs';
import { BlogSectionNav } from '../components/BlogSectionNav';
import { listBlogArticles, listSavedBlogIds, setBlogSaved } from '../services/blogService';

export function BlogSavedPage() {
  const [articles] = useState(listBlogArticles);
  const [savedIds, setSavedIds] = useState(listSavedBlogIds);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All Articles' | BlogCategory>('All Articles');

  const savedArticles = useMemo(() => {
    const search = query.trim().toLowerCase();
    return articles.filter((article) => {
      const isSaved = savedIds.includes(article.id);
      const matchesCategory = category === 'All Articles' || article.category === category;
      const matchesQuery = `${article.title} ${article.summary} ${article.author} ${article.category}`.toLowerCase().includes(search);
      return isSaved && matchesCategory && matchesQuery;
    });
  }, [articles, category, query, savedIds]);

  const removeSavedArticle = (id: string, title: string) => {
    const nextSavedIds = setBlogSaved(id, false);
    setSavedIds(nextSavedIds);
    toast.success(`Removed “${title}” from saved articles`);
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7 pb-12">
      <BlogSectionNav active="Saved Blogs" />

      <header>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand">Your reading list</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Saved Blogs</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Keep useful tutorials and ideas together so you can return to them later.</p>
      </header>

      <section aria-label="Search and filter saved articles" className="space-y-4 rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-ink-700">{savedArticles.length} {savedArticles.length === 1 ? 'saved article' : 'saved articles'}</p>
          <label className="relative block w-full sm:max-w-sm">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search saved articles" className="h-10 w-full rounded-xl border border-line bg-white pl-10 pr-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
          </label>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter saved articles by topic">
          {blogCategories.map((item) => (
            <button key={item} type="button" onClick={() => setCategory(item)} aria-pressed={category === item} className={`whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${category === item ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-600 hover:border-brand/40 hover:text-brand'}`}>
              {item}
            </button>
          ))}
        </div>
      </section>

      {savedArticles.length ? (
        <section aria-label="Saved articles" className="grid gap-4 md:grid-cols-2">
          {savedArticles.map((article) => (
            <article key={article.id} className="flex flex-col justify-between gap-5 rounded-2xl border border-line bg-white p-5 shadow-sm transition hover:shadow-md sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">{article.category}</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand"><BookmarkIcon className="h-4 w-4" fill="currentColor" /></span>
                </div>
                <h2 className="mt-4 text-xl font-bold leading-7 text-ink-900">
                  <Link to={`/blogs/${article.slug}`} className="transition-colors hover:text-brand focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-brand">{article.title}</Link>
                </h2>
                <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{article.summary}</p>
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
                  <span>{article.author}</span>
                  <span>{article.publishedAt}</span>
                  <span className="inline-flex items-center gap-1"><Clock3Icon className="h-3.5 w-3.5" /> {article.readMinutes} min</span>
                  <span className="inline-flex items-center gap-1"><EyeIcon className="h-3.5 w-3.5" /> {article.reads.toLocaleString()} reads</span>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-4">
                <Link to={`/blogs/${article.slug}`} className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-hover">Continue reading <ArrowUpRightIcon className="h-4 w-4" /></Link>
                <button type="button" onClick={() => removeSavedArticle(article.id, article.title)} aria-label={`Remove ${article.title} from saved`} className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-muted transition hover:bg-danger-soft hover:text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-danger"><Trash2Icon className="h-4 w-4" /> Remove</button>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <BookmarkIcon className="mx-auto h-9 w-9 text-ink-300" />
          <h2 className="mt-3 text-base font-bold text-ink-900">{savedIds.length ? 'No matching saved articles' : 'Your reading list is empty'}</h2>
          <p className="mt-1 text-sm text-muted">{savedIds.length ? 'Try a different search or topic filter.' : 'Save articles from Explore Blogs to keep them here.'}</p>
          {savedIds.length ? (
            <button type="button" onClick={() => { setQuery(''); setCategory('All Articles'); }} className="mt-4 text-sm font-semibold text-brand hover:text-brand-hover">Clear filters</button>
          ) : (
            <Link to="/blogs" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-hover">Explore Blogs <ArrowUpRightIcon className="h-4 w-4" /></Link>
          )}
        </div>
      )}
    </div>
  );
}

export default BlogSavedPage;
