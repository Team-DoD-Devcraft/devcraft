export type CommunityTopic = 'Web Development' | 'AI & Machine Learning' | 'Career Growth' | 'Open Source' | 'Mobile Development';

export interface Community {
  id: string;
  slug: string;
  name: string;
  description: string;
  topic: CommunityTopic;
  members: number;
  initials: string;
  accent: string;
  ownerUsername?: string;
}

export const communityTopics: Array<'All topics' | CommunityTopic> = [
  'All topics', 'Web Development', 'AI & Machine Learning', 'Career Growth', 'Open Source', 'Mobile Development',
];

export const seedCommunities: Community[] = [
  { id: 'react-builders', slug: 'react-builders', name: 'React Builders', description: 'Share component patterns, review each other’s work, and build better React apps together.', topic: 'Web Development', members: 2840, initials: 'RB', accent: 'from-cyan-500 to-blue-600' },
  { id: 'ai-lab', slug: 'ai-lab', name: 'AI Builders Lab', description: 'A friendly space to explore machine learning, LLMs, and practical AI projects.', topic: 'AI & Machine Learning', members: 1920, initials: 'AI', accent: 'from-violet-500 to-fuchsia-600' },
  { id: 'open-source', slug: 'open-source', name: 'Open Source Circle', description: 'Find your first issue, meet maintainers, and make meaningful contributions.', topic: 'Open Source', members: 1460, initials: 'OS', accent: 'from-emerald-500 to-teal-600' },
  { id: 'career-launch', slug: 'career-launch', name: 'Career Launchpad', description: 'Prepare for interviews, share opportunities, and support your next career step.', topic: 'Career Growth', members: 3210, initials: 'CL', accent: 'from-orange-500 to-rose-600' },
  { id: 'mobile-makers', slug: 'mobile-makers', name: 'Mobile Makers', description: 'Talk mobile UX, app architecture, and shipping for iOS and Android.', topic: 'Mobile Development', members: 870, initials: 'MM', accent: 'from-indigo-500 to-sky-600' },
  { id: 'full-stack', slug: 'full-stack', name: 'Full Stack Studio', description: 'From database to deployment: learn by sharing the things you are building.', topic: 'Web Development', members: 2170, initials: 'FS', accent: 'from-amber-500 to-orange-600' },
];
