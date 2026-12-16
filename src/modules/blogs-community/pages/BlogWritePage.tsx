import React, { FormEvent, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, ArrowUpRightIcon, EyeIcon, FileTextIcon, SendIcon } from 'lucide-react';
import { toast } from 'sonner';
import { getStoredUser } from '../../../utils/auth';
import { BlogArticle, BlogCategory, blogCategories } from '../data/blogs';
import { BlogSectionNav } from '../components/BlogSectionNav';
import { publishBlogArticle } from '../services/blogService';

const accents = [
  'from-blue-500/25 via-cyan-400/15 to-violet-500/25',
  'from-cyan-500/25 via-sky-400/15 to-blue-500/25',
  'from-emerald-500/25 via-teal-400/15 to-cyan-500/25',
  'from-fuchsia-500/25 via-violet-400/15 to-indigo-500/25',
  'from-amber-500/25 via-orange-400/15 to-rose-500/25',
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function BlogWritePage() {
  const navigate = useNavigate();
  const user = getStoredUser();
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<BlogCategory | ''>('');
  const [content, setContent] = useState('');

  const readMinutes = useMemo(() => {
    const words = content.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 220));
  }, [content]);

  const handlePublish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!category) {
      toast.error('Choose a topic for your article');
      return;
    }

    const createdAt = new Date();
    const baseSlug = slugify(title);
    const article: BlogArticle = {
      id: `author-${createdAt.getTime()}`,
      slug: `${baseSlug}-${createdAt.getTime().toString().slice(-5)}`,
      title: title.trim(),
      summary: summary.trim(),
      category,
      author: user.fullName,
      initials: user.initials,
      publishedAt: createdAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      readMinutes,
      reads: 0,
      accent: accents[createdAt.getTime() % accents.length],
      content: content.trim(),
      ownerUsername: user.username,
      status: 'published',
    };

    try {
      publishBlogArticle(article);
      toast.success('Your article is published');
      navigate(`/blogs/${article.slug}`);
    } catch {
      toast.error('Could not save this article in the browser. Check available storage and try again.');
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7 pb-12">
      <BlogSectionNav active="Write Blog" />

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/blogs" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-brand">
            <ArrowLeftIcon className="h-4 w-4" /> Back to Explore Blogs
          </Link>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Write a Blog</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Share a practical lesson, project walkthrough, or idea with the DevCraft community.</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm text-muted">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{user.initials}</span>
          Writing as <span className="font-semibold text-ink-800">{user.fullName}</span>
        </div>
      </header>

      <form onSubmit={handlePublish} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="space-y-5 rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-7">
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-ink-800">Article title <span className="text-danger">*</span></span>
            <input
              required
              minLength={8}
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Write a clear, useful title"
              className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
            <span className="mt-1 block text-right text-xs text-muted">{title.length}/120</span>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-ink-800">Short summary <span className="text-danger">*</span></span>
            <textarea
              required
              minLength={20}
              maxLength={240}
              rows={3}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="Tell readers what they will learn in this article"
              className="w-full resize-y rounded-xl border border-line bg-white px-4 py-3 text-sm leading-6 text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
            <span className="mt-1 block text-right text-xs text-muted">{summary.length}/240</span>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-ink-800">Topic <span className="text-danger">*</span></span>
            <select
              required
              value={category}
              onChange={(event) => setCategory(event.target.value as BlogCategory | '')}
              className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm text-ink-800 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
            >
              <option value="" disabled>Choose a topic</option>
              {blogCategories.filter((item) => item !== 'All Articles').map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-ink-800">Article content <span className="text-danger">*</span></span>
            <textarea
              required
              minLength={80}
              rows={18}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder={'Start writing your article here...\n\nUse a blank line to start a new paragraph.'}
              className="w-full resize-y rounded-xl border border-line bg-white px-4 py-3 text-sm leading-7 text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
            <span className="mt-1 block text-xs text-muted">Separate paragraphs with a blank line. Your article needs at least 80 characters.</span>
          </label>

          <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted">Review your title and content before publishing.</p>
            <button type="submit" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2">
              Publish article <SendIcon className="h-4 w-4" />
            </button>
          </div>
        </section>

        <aside className="space-y-4 xl:sticky xl:top-6">
          <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink-900">Live preview</h2>
              <EyeIcon className="h-4 w-4 text-muted" />
            </div>
            <div className="mt-4 rounded-xl bg-gradient-to-br from-brand-100 via-cyan-50 to-violet-100 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/80 text-brand shadow-sm"><FileTextIcon className="h-5 w-5" /></div>
              <p className="mt-5 text-xs font-semibold text-brand-700">{category || 'Your topic'}</p>
              <h3 className="mt-2 break-words text-xl font-bold leading-7 text-ink-900">{title || 'Your article title will appear here'}</h3>
              <p className="mt-2 line-clamp-4 text-sm leading-6 text-ink-600">{summary || 'Add a short summary to help readers decide whether this article is for them.'}</p>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-muted">
              <span>{user.fullName}</span>
              <span>{readMinutes} min read</span>
            </div>
          </div>
          <div className="rounded-2xl border border-brand/15 bg-brand-50 p-5">
            <h2 className="text-sm font-bold text-ink-900">A few writing tips</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-ink-700">
              <li>• Use a specific title that explains the outcome.</li>
              <li>• Break long ideas into short paragraphs.</li>
              <li>• Include the steps and examples that helped you.</li>
            </ul>
            <Link to="/blogs" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover">
              Browse published articles <ArrowUpRightIcon className="h-4 w-4" />
            </Link>
          </div>
        </aside>
      </form>
    </div>
  );
}

export default BlogWritePage;
