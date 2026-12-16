import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownWideNarrowIcon,
  ArrowUpRightIcon,
  BookmarkIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  Clock3Icon,
  EyeIcon,
  SearchIcon,
  SparklesIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { BlogSectionNav } from '../components/BlogSectionNav';
import {
  BlogArticle,
  BlogCategory,
  blogCategories,
} from '../data/blogs';
import { listBlogArticles, listSavedBlogIds, setBlogSaved } from '../services/blogService';

function formatReads(reads: number) {
  return reads >= 1000 ? `${(reads / 1000).toFixed(1)}K` : String(reads);
}

function ArticleArtwork({ article, featured = false }: { article: BlogArticle; featured?: boolean }) {
  return (
    <div
      className={`relative isolate overflow-hidden bg-gradient-to-br ${article.accent} ${
        featured ? 'min-h-[220px] sm:min-h-[300px]' : 'h-44'
      }`}
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-grid opacity-50" />
      <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full border border-white/30" />
      <div className="absolute -right-2 -top-8 h-40 w-40 rounded-full border border-white/25" />
      <div className="absolute -bottom-16 left-8 h-40 w-40 rounded-full border border-white/20" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/50 bg-white/30 text-ink-800 shadow-xl shadow-ink-900/10 backdrop-blur-sm">
          <BookOpenIcon className={featured ? 'h-10 w-10' : 'h-9 w-9'} strokeWidth={1.5} />
        </div>
      </div>
      <div className="absolute bottom-3 left-4 rounded-full border border-white/50 bg-white/75 px-3 py-1 text-xs font-semibold text-ink-800 backdrop-blur">
        {article.category}
      </div>
    </div>
  );
}

function AuthorLine({ article }: { article: BlogArticle }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
        {article.initials}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-sm font-semibold text-ink-800">
          <span className="truncate">{article.author}</span>
          {article.verifiedMentor && (
            <CheckCircle2Icon className="h-3.5 w-3.5 shrink-0 text-brand" aria-label="Verified mentor" />
          )}
        </span>
        <span className="block text-xs text-muted">{article.publishedAt}</span>
      </span>
    </div>
  );
}

export function BlogExplorePage() {
  const [articles] = useState<BlogArticle[]>(listBlogArticles);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All Articles' | BlogCategory>('All Articles');
  const [sortBy, setSortBy] = useState<'Latest' | 'Most read' | 'Quick reads'>('Latest');
  const [savedIds, setSavedIds] = useState<string[]>(listSavedBlogIds);

  const featuredArticle = articles.find((article) => article.featured) ?? articles[0];
  const showFeatured = category === 'All Articles' && !query;

  const visibleArticles = useMemo(() => {
    const search = query.trim().toLowerCase();
    const matchingArticles = articles.filter((article) => {
      if (article.featured && showFeatured) return false;
      const matchesCategory = category === 'All Articles' || article.category === category;
      const searchable = `${article.title} ${article.summary} ${article.author} ${article.category}`.toLowerCase();
      return matchesCategory && (!search || searchable.includes(search));
    });

    if (sortBy === 'Most read') return matchingArticles.sort((a, b) => b.reads - a.reads);
    if (sortBy === 'Quick reads') return matchingArticles.sort((a, b) => a.readMinutes - b.readMinutes);
    return matchingArticles;
  }, [articles, category, query, showFeatured, sortBy]);

  const toggleSaved = (id: string) => {
    const nextSaved = setBlogSaved(id, !savedIds.includes(id));
    setSavedIds(nextSaved);
    toast.success(nextSaved.includes(id) ? 'Article saved' : 'Article removed from saved');
  };

  const notifyComingSoon = (name: string) => toast(`${name} is the next blog page we’ll build.`);

  const renderSaveButton = (article: BlogArticle, featured = false) => {
    const isSaved = savedIds.includes(article.id);
    return (
      <button
        type="button"
        onClick={() => toggleSaved(article.id)}
        aria-label={isSaved ? `Remove ${article.title} from saved` : `Save ${article.title}`}
        aria-pressed={isSaved}
        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
          featured
            ? 'border-line bg-white text-ink-600 hover:border-brand hover:text-brand'
            : 'border-line bg-white text-ink-500 hover:border-brand hover:text-brand'
        }`}
      >
        <BookmarkIcon className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
      </button>
    );
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7 pb-12">
      <BlogSectionNav active="Explore Blogs" />

      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand">
            <SparklesIcon className="h-4 w-4" /> Learn from the community
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Explore Blogs</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">
            Discover practical tutorials, technical insights, and ideas from the developer community.
          </p>
        </div>
        <Link
          to="/blogs/write"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          Write a Blog <ArrowUpRightIcon className="h-4 w-4" />
        </Link>
      </header>

      <section aria-label="Search and filter blogs" className="space-y-4">
        <label className="relative block max-w-2xl">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search articles, topics, or authors..."
            className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm text-ink-900 shadow-sm outline-none transition placeholder:text-ink-400 focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </label>
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter by topic">
          {blogCategories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              aria-pressed={category === item}
              className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                category === item
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-white text-ink-600 hover:border-brand/40 hover:text-brand'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      {featuredArticle && showFeatured && (
        <section aria-label="Featured article" className="grid overflow-hidden rounded-2xl border border-line bg-white shadow-sm lg:grid-cols-[1.05fr_0.95fr]">
          <ArticleArtwork article={featuredArticle} featured />
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
            <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand">
              <SparklesIcon className="h-4 w-4" /> Featured article
            </div>
            <h2 className="text-2xl font-bold leading-tight tracking-tight text-ink-900 sm:text-3xl">{featuredArticle.title}</h2>
            <p className="mt-3 text-sm leading-6 text-muted sm:text-base">{featuredArticle.summary}</p>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
              <AuthorLine article={featuredArticle} />
              <div className="flex items-center gap-2">
                <span className="mr-1 inline-flex items-center gap-1.5 text-xs text-muted">
                  <Clock3Icon className="h-3.5 w-3.5" /> {featuredArticle.readMinutes} min read
                </span>
                {renderSaveButton(featuredArticle, true)}
                <Link
                  to={`/blogs/${featuredArticle.slug}`}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink-900 px-4 text-sm font-semibold text-white transition hover:bg-ink-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                >
                  Read article <ArrowUpRightIcon className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="latest-articles-heading">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="latest-articles-heading" className="text-xl font-bold tracking-tight text-ink-900">Latest Articles</h2>
            <p className="mt-1 text-sm text-muted">Find your next idea to learn or build.</p>
          </div>
          <label className="flex h-10 items-center gap-2 self-start rounded-xl border border-line bg-white px-3 text-sm text-muted sm:self-auto">
            <ArrowDownWideNarrowIcon className="h-4 w-4" />
            <span className="sr-only">Sort articles</span>
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as typeof sortBy)}
              className="max-w-[150px] bg-transparent font-medium text-ink-700 outline-none"
            >
              <option>Latest</option>
              <option>Most read</option>
              <option>Quick reads</option>
            </select>
          </label>
        </div>

        {visibleArticles.length ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visibleArticles.map((article) => (
              <article key={article.id} className="group overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg hover:shadow-ink-900/5">
                <ArticleArtwork article={article} />
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <span>{article.category}</span>
                    <span className="inline-flex items-center gap-1"><EyeIcon className="h-3.5 w-3.5" /> {formatReads(article.reads)} reads</span>
                  </div>
                  <h3 className="mt-3 min-h-[3.5rem] text-lg font-bold leading-6 text-ink-900 transition-colors group-hover:text-brand"><Link to={`/blogs/${article.slug}`} className="focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-brand">{article.title}</Link></h3>
                  <p className="mt-2 min-h-[3rem] text-sm leading-6 text-muted">{article.summary}</p>
                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
                    <AuthorLine article={article} />
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="hidden items-center gap-1 text-xs text-muted sm:inline-flex"><Clock3Icon className="h-3.5 w-3.5" /> {article.readMinutes} min</span>
                      {renderSaveButton(article)}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
            <SearchIcon className="mx-auto h-8 w-8 text-ink-300" />
            <h3 className="mt-3 text-base font-bold text-ink-900">No articles found</h3>
            <p className="mt-1 text-sm text-muted">Try another search or choose a different topic.</p>
            <button
              type="button"
              onClick={() => { setQuery(''); setCategory('All Articles'); }}
              className="mt-4 text-sm font-semibold text-brand hover:text-brand-hover"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

export default BlogExplorePage;
