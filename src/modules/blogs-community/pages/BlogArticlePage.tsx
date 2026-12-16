import React, { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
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
import { articleDetails } from '../data/articleDetails';
import { findBlogArticle, listBlogArticles, listSavedBlogIds, setBlogSaved } from '../services/blogService';

function ArticleArtwork({ article }: { article: BlogArticle }) {
  return (
    <div className={`relative isolate h-56 overflow-hidden rounded-2xl bg-gradient-to-br ${article.accent} sm:h-80`} aria-hidden="true">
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
  const [articles] = useState<BlogArticle[]>(listBlogArticles);
  const article = findBlogArticle(slug) ?? articles.find((item) => item.slug === slug);
  const [savedIds, setSavedIds] = useState<string[]>(listSavedBlogIds);

  if (!article) return <Navigate to="/blogs" replace />;

  const isSaved = savedIds.includes(article.id);
  const sections = articleDetails[article.slug] ?? [];
  const relatedArticles = articles.filter((item) => item.id !== article.id && item.category === article.category).slice(0, 2);

  const toggleSaved = () => {
    const nextSaved = setBlogSaved(article.id, !isSaved);
    setSavedIds(nextSaved);
    toast.success(isSaved ? 'Article removed from saved' : 'Article saved');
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
            <span className="inline-flex items-center gap-1.5"><Clock3Icon className="h-4 w-4" /> {article.readMinutes} min read</span>
            <span className="inline-flex items-center gap-1.5"><EyeIcon className="h-4 w-4" /> {article.reads.toLocaleString()} reads</span>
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
          {article.content && article.content.split(/\n{2,}/).map((paragraph, index) => (
            <p key={`${index}-${paragraph.slice(0, 16)}`} className="text-base leading-8 text-ink-600">{paragraph}</p>
          ))}
          {sections.map((section, index) => (
            <section key={section.heading} className="space-y-3">
              <h2 className="text-2xl font-bold tracking-tight text-ink-900">{section.heading}</h2>
              {section.paragraphs.map((paragraph) => <p key={paragraph} className="text-base leading-8 text-ink-600">{paragraph}</p>)}
              {section.bullets && (
                <ul className="list-disc space-y-2 pl-6 text-base leading-7 text-ink-600 marker:text-brand">
                  {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                </ul>
              )}
              {section.code && (
                <pre className="overflow-x-auto rounded-2xl bg-navy-900 p-5 text-sm leading-7 text-emerald-100"><code>{section.code}</code></pre>
              )}
              {index === 0 && <div className="h-px bg-line" />}
            </section>
          ))}
          <div className="rounded-2xl border border-brand/15 bg-brand-50 p-5 sm:p-6">
            <h2 className="text-lg font-bold text-ink-900">Keep learning</h2>
            <p className="mt-1 text-sm leading-6 text-muted">Browse more community articles and save the ones you want to revisit.</p>
            <Link to="/blogs" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand hover:text-brand-hover">
              Explore more articles <ArrowUpRightIcon className="h-4 w-4" />
            </Link>
          </div>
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
          {relatedArticles.length > 0 && (
            <div className="mt-6 border-t border-line pt-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">More in {article.category}</h3>
              <ul className="mt-3 space-y-3">
                {relatedArticles.map((related) => (
                  <li key={related.id}>
                    <Link to={`/blogs/${related.slug}`} className="text-sm font-semibold leading-5 text-ink-800 hover:text-brand">{related.title}</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default BlogArticlePage;
