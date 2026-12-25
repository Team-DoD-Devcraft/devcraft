import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  BookmarkIcon,
  CheckCircle2Icon,
  Clock3Icon,
  CopyIcon,
  EyeIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { BlogArticle } from '../data/blogs';
import { getPublishedBlogArticle, getRelatedBlogArticles, listSavedBlogIds, setBlogSaved } from '../services/blogService';
import { BlogApiError } from '../services/blogApi';

function ArticleArtwork({ article }: { article: BlogArticle }) {
  return (
    <div className={`relative isolate h-56 overflow-hidden rounded-2xl bg-gradient-to-br ${article.accent} sm:h-80`} aria-hidden="true">
      {article.coverImage && <img src={article.coverImage} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-grid opacity-50" />
      <div className="absolute -right-12 -top-20 h-72 w-72 rounded-full border border-white/30" />
      <div className="absolute -right-3 -top-10 h-52 w-52 rounded-full border border-white/25" />
      <div className="absolute -bottom-24 left-12 h-56 w-56 rounded-full border border-white/20" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="rounded-3xl border border-white/50 bg-white/30 px-6 py-5 text-sm font-bold tracking-wide text-ink-800 shadow-xl backdrop-blur-sm">
          {article.category}
        </div>
      </div>
    </div>
  );
}

export function BlogArticlePage() {
  const { slug = '' } = useParams();
  const [article, setArticle] = useState<BlogArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<BlogApiError | Error | null>(null);
  const [relatedArticles, setRelatedArticles] = useState<BlogArticle[]>([]);
  const [retry, setRetry] = useState(0);
  const [savedIds, setSavedIds] = useState<string[]>(listSavedBlogIds);

  useEffect(() => {
    const controller = new AbortController();
    setArticle(null);
    setError(null);
    setLoading(true);

    void getPublishedBlogArticle(slug, controller.signal)
      .then((result) => {
        setArticle(result);
        void getRelatedBlogArticles(slug, controller.signal).then(setRelatedArticles).catch(() => setRelatedArticles([]));
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof Error && requestError.name === 'AbortError') return;
        setError(requestError instanceof Error ? requestError : new Error('Could not load this article.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [slug, retry]);

  if (loading) {
    return <div role="status" className="mx-auto w-full max-w-5xl rounded-2xl border border-line bg-white px-6 py-14 text-center text-sm text-muted">Loading article…</div>;
  }

  if (error || !article) {
    const notFound = error instanceof BlogApiError && error.status === 404;
    return (
      <div className="mx-auto w-full max-w-5xl rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
        <h1 className="text-xl font-bold text-ink-900">{notFound ? 'Article not found' : 'Article could not be loaded'}</h1>
        <p role={notFound ? undefined : 'alert'} className="mt-2 text-sm text-muted">
          {notFound ? 'This published article may have been removed or is no longer available.' : error?.message || 'The requested article is unavailable.'}
        </p>
        {!notFound && <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">Try again</button>}
        <div><Link to="/blogs" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-hover"><ArrowLeftIcon className="h-4 w-4" /> Back to Explore Blogs</Link></div>
      </div>
    );
  }

  const isSaved = savedIds.includes(article.id);
  const contentParagraphs = article.content?.split(/\n{2,}/).map((paragraph) => paragraph.trim()).filter(Boolean) ?? [];

  const toggleSaved = () => {
    const next = setBlogSaved(article.id, !isSaved);
    setSavedIds(next);
    toast.success(isSaved ? 'Article removed from this browser' : 'Article saved in this browser');
  };

  const copyArticleLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Article link copied');
    } catch {
      toast.error('Could not copy the link in this browser');
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 pb-12">
      <Link to="/blogs" className="inline-flex items-center gap-2 text-sm font-semibold text-muted transition hover:text-brand">
        <ArrowLeftIcon className="h-4 w-4" /> Back to Explore Blogs
      </Link>

      <header className="space-y-5">
        <span className="inline-flex rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700">{article.category}</span>
        <h1 className="max-w-4xl text-3xl font-extrabold leading-tight tracking-tight text-ink-900 sm:text-5xl">{article.title}</h1>
        <p className="max-w-3xl text-base leading-7 text-muted sm:text-lg">{article.summary}</p>

        <div className="flex flex-col gap-4 border-y border-line py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{article.initials}</span>
            <div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-ink-800">
                {article.author}
                {article.verifiedMentor && <CheckCircle2Icon className="h-4 w-4 text-brand" aria-label="Verified mentor" />}
              </div>
              <p className="mt-0.5 text-xs text-muted">{article.publishedAt}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
            {article.readMinutes > 0 && <span className="inline-flex items-center gap-1.5"><Clock3Icon className="h-4 w-4" /> {article.readMinutes} min read</span>}
            <span className="inline-flex items-center gap-1.5"><EyeIcon className="h-4 w-4" /> Reads not tracked</span>
            <button type="button" onClick={toggleSaved} aria-pressed={isSaved} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 font-semibold text-ink-700 transition hover:border-brand hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <BookmarkIcon className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} /> {isSaved ? 'Saved' : 'Save'}
            </button>
            <button type="button" onClick={copyArticleLink} className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 font-semibold text-ink-700 transition hover:border-brand hover:text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              <CopyIcon className="h-4 w-4" /> Share
            </button>
          </div>
        </div>
      </header>

      <ArticleArtwork article={article} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_250px]">
        <article className="min-w-0 space-y-8">
          <p className="border-l-4 border-brand pl-5 text-lg leading-8 text-ink-700">{article.summary}</p>
          {contentParagraphs.length ? contentParagraphs.map((paragraph, index) => (
            <p key={`${index}-${paragraph.slice(0, 16)}`} className="text-base leading-8 text-ink-600">{paragraph}</p>
          )) : <p className="text-base leading-8 text-muted">This article does not include body content.</p>}
          <div className="rounded-2xl border border-brand/15 bg-brand-50 p-5 sm:p-6">
            <h2 className="text-lg font-bold text-ink-900">Keep learning</h2>
            <p className="mt-1 text-sm leading-6 text-muted">Browse more community articles and save the ones you want to revisit.</p>
            <Link to="/blogs" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand hover:text-brand-hover">
              Explore more articles <ArrowUpRightIcon className="h-4 w-4" />
            </Link>
          </div>
          {relatedArticles.length > 0 && <section aria-label="Related articles" className="space-y-3">
            <h2 className="text-xl font-bold text-ink-900">Related articles</h2>
            {relatedArticles.map((related) => <Link key={related.id} to={`/blogs/${related.slug}`} className="block rounded-xl border border-line bg-white p-4 text-sm font-semibold text-ink-800 hover:border-brand hover:text-brand">{related.title}<span className="mt-1 block text-xs font-normal text-muted">{related.category} · {related.author}</span></Link>)}
          </section>}
        </article>

        <aside className="h-fit rounded-2xl border border-line bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-ink-900">About the author</h2>
          <div className="mt-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{article.initials}</span>
            <div>
              <p className="text-sm font-semibold text-ink-800">{article.author}</p>
              {article.verifiedMentor && <p className="mt-0.5 text-xs font-medium text-brand">Verified mentor</p>}
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted">A DevCraft community author sharing practical ideas and lessons with fellow developers.</p>
        </aside>
      </div>
    </div>
  );
}

export default BlogArticlePage;
