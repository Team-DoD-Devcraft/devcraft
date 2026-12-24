import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeftIcon, ArrowUpRightIcon, EyeIcon, FileTextIcon, SendIcon } from 'lucide-react';
import { toast } from 'sonner';
import { BlogCategory, blogCategories } from '../data/blogs';
import { BlogSectionNav } from '../components/BlogSectionNav';
import { BlogWriteInput, createBlog, fetchMyBlogById, updateBlog } from '../services/blogApi';

export function BlogWritePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [category, setCategory] = useState<BlogCategory | ''>('');
  const [content, setContent] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!editId) return;
    const controller = new AbortController();
    void fetchMyBlogById(undefined, editId, controller.signal)
      .then((article) => {
        setTitle(article.title);
        setSummary(article.excerpt);
        setCoverImage(article.coverImage ?? '');
        setContent(article.content ?? '');
        const tag = article.tags?.[0];
        setCategory((blogCategories.find((item) => item !== 'All Articles' && item.toLowerCase() === tag?.toLowerCase()) as BlogCategory | undefined) ?? '');
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return;
        setLoadError(error instanceof Error ? error.message : 'Could not load this blog.');
      });
    return () => controller.abort();
  }, [editId]);

  const readMinutes = useMemo(() => {
    const words = content.trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 220));
  }, [content]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!category) {
      toast.error('Choose a topic for your article');
      return;
    }

    try {
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      const status = submitter instanceof HTMLButtonElement && submitter.value === 'draft' ? 'draft' : 'published';
      const input: BlogWriteInput = {
        title: title.trim(),
        excerpt: summary.trim(),
        content: content.trim(),
        ...(coverImage.trim() ? { coverImage: coverImage.trim() } : {}),
        tags: [category],
        status,
      };
      const article = editId
        ? await updateBlog(undefined, editId, input)
        : await createBlog(undefined, input);
      toast.success(status === 'draft' ? 'Your draft was saved' : 'Your article is published');
      navigate(status === 'draft' ? '/blogs/mine' : `/blogs/${article.slug}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not publish this article.');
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
          <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">{editId ? 'Edit Blog' : 'Write a Blog'}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Share a practical lesson, project walkthrough, or idea with the DevCraft community.</p>
        </div>
        <div role="status" className="rounded-xl border border-brand/20 bg-brand-50 px-4 py-3 text-sm text-ink-700">
          Publishing requires a verified Central Auth access token. The API will not accept a local profile as identity.
        </div>
      </header>

      {loadError && <div role="alert" className="rounded-xl border border-danger/20 bg-white px-4 py-3 text-sm text-danger">{loadError}</div>}
      <form onSubmit={handleSubmit} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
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
            <span className="mb-2 block text-sm font-semibold text-ink-800">Cover image URL <span className="text-xs font-normal text-muted">optional</span></span>
            <input type="url" maxLength={2048} value={coverImage} onChange={(event) => setCoverImage(event.target.value)} placeholder="https://example.com/cover.jpg" className="h-12 w-full rounded-xl border border-line bg-white px-4 text-sm text-ink-900 outline-none transition placeholder:text-ink-400 focus:border-brand focus:ring-2 focus:ring-brand/15" />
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
            <div className="flex flex-wrap gap-2">
              <button type="submit" name="status" value="draft" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink-700 hover:border-brand hover:text-brand">Save draft</button>
              <button type="submit" name="status" value="published" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2">
                Publish article <SendIcon className="h-4 w-4" />
              </button>
            </div>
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
              <span>Signed-in author</span>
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
