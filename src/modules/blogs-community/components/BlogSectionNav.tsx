import React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

const sections = [
  { label: 'Explore Blogs', to: '/blogs' },
  { label: 'Write Blog', to: '/blogs/write' },
  { label: 'My Blogs', to: '/blogs/mine' },
  { label: 'Saved Blogs', to: '/blogs/saved' },
  { label: 'Mentor Verification', to: '/blogs/mentor', available: false },
];

export function BlogSectionNav({ active }: { active: string }) {
  return (
    <nav aria-label="Blog sections" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      {sections.map((section) => {
        const isActive = active === section.label;
        const className = `whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
          isActive
            ? 'border-brand text-brand'
            : 'border-transparent text-muted hover:border-ink-200 hover:text-ink-800'
        }`;

        if (section.available === false) {
          return (
            <button
              key={section.label}
              type="button"
              onClick={() => toast('Mentor Verification is the next page we’ll build.')}
              className={className}
            >
              {section.label}
            </button>
          );
        }

        return (
          <Link key={section.label} to={section.to} aria-current={isActive ? 'page' : undefined} className={className}>
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}

export default BlogSectionNav;
