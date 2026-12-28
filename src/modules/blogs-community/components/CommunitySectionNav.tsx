import { Link } from 'react-router-dom';

const tabs = [
  { label: 'Explore Communities', to: '/community' },
  { label: 'My Communities', to: '/community/mine' },
  { label: 'Community Chat', to: '/community/chat' },
  { label: 'Create Community', to: '/community/create' },
];

export function CommunitySectionNav({ active }: { active: string }) {
  return (
    <nav aria-label="Community sections" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      {tabs.map((tab) => {
        const selected = tab.label === active;
        return (
          <Link key={tab.to} to={tab.to} aria-current={selected ? 'page' : undefined} className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${selected ? 'border-brand text-brand' : 'border-transparent text-muted hover:border-ink-200 hover:text-ink-800'}`}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
