export const communityTopics = [
  'Web Development',
  'AI & Machine Learning',
  'Career Growth',
  'Open Source',
  'Mobile Development',
] as const;

export type CommunityTopic = (typeof communityTopics)[number];

export interface Community {
  id: string;
  slug: string;
  name: string;
  description: string;
  topic: CommunityTopic;
  members: number;
  ownerName: string;
  initials: string;
  accent: string;
}

export interface CommunityMessage {
  id: string;
  communityId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export const communityAccentByTopic: Record<CommunityTopic, string> = {
  'Web Development': 'from-cyan-500 to-blue-600',
  'AI & Machine Learning': 'from-violet-500 to-fuchsia-600',
  'Career Growth': 'from-orange-500 to-rose-600',
  'Open Source': 'from-emerald-500 to-teal-600',
  'Mobile Development': 'from-indigo-500 to-sky-600',
};
