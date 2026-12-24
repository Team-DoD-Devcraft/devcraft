export type BlogCategory =
  | 'MERN Stack'
  | 'React'
  | 'Node.js'
  | 'JavaScript'
  | 'AI & Machine Learning'
  | 'Robotics'
  | 'DevOps';

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  tags?: string[];
  author: string;
  initials: string;
  publishedAt: string;
  readMinutes: number;
  reads: number;
  verifiedMentor?: boolean;
  featured?: boolean;
  accent: string;
  content?: string;
  coverImage?: string;
  ownerUsername?: string;
  status?: 'published' | 'draft';
}

export const blogCategories: Array<'All Articles' | BlogCategory> = [
  'All Articles',
  'MERN Stack',
  'React',
  'Node.js',
  'JavaScript',
  'AI & Machine Learning',
  'Robotics',
  'DevOps',
];

export const blogArticles: BlogArticle[] = [
  {
    id: 'mern-from-scratch',
    slug: 'mern-from-scratch',
    title: 'Building a MERN Stack Application from Scratch',
    summary:
      'A step-by-step guide to building a complete MERN stack application with authentication, database integration, and deployment.',
    category: 'MERN Stack',
    author: 'Nisala Perera',
    initials: 'NP',
    publishedAt: 'Oct 20, 2026',
    readMinutes: 8,
    reads: 12400,
    verifiedMentor: true,
    featured: true,
    accent: 'from-blue-500/25 via-cyan-400/15 to-violet-500/25',
  },
  {
    id: 'react-component-architecture',
    slug: 'react-component-architecture',
    title: 'Understanding React Component Architecture',
    summary: 'Learn how to structure, design, and manage React components for scalable applications.',
    category: 'React',
    author: 'Tharindu Silva',
    initials: 'TS',
    publishedAt: 'Oct 18, 2026',
    readMinutes: 6,
    reads: 8420,
    accent: 'from-cyan-500/25 via-sky-400/15 to-blue-500/25',
  },
  {
    id: 'rest-api-express',
    slug: 'rest-api-express',
    title: 'REST API Design Best Practices with Express',
    summary: 'Practical ways to design clean, scalable, and secure APIs with Express.js and Node.js.',
    category: 'Node.js',
    author: 'Amaya Wijesinghe',
    initials: 'AW',
    publishedAt: 'Oct 16, 2026',
    readMinutes: 7,
    reads: 7910,
    verifiedMentor: true,
    accent: 'from-emerald-500/25 via-teal-400/15 to-cyan-500/25',
  },
  {
    id: 'ml-for-developers',
    slug: 'ml-for-developers',
    title: 'Introduction to Machine Learning for Developers',
    summary: 'A beginner-friendly introduction to machine learning concepts, tools, and real-world uses.',
    category: 'AI & Machine Learning',
    author: 'Ravindu Senarath',
    initials: 'RS',
    publishedAt: 'Oct 14, 2026',
    readMinutes: 9,
    reads: 6540,
    accent: 'from-fuchsia-500/25 via-violet-400/15 to-indigo-500/25',
  },
  {
    id: 'socket-io-realtime',
    slug: 'socket-io-realtime',
    title: 'Real-Time Communication Using Socket.IO',
    summary: 'Build a real-time chat experience using Socket.IO with a clear, practical workflow.',
    category: 'JavaScript',
    author: 'Kavindi Fernando',
    initials: 'KF',
    publishedAt: 'Oct 12, 2026',
    readMinutes: 6,
    reads: 5980,
    accent: 'from-amber-500/25 via-orange-400/15 to-rose-500/25',
  },
  {
    id: 'mongodb-schemas',
    slug: 'mongodb-schemas',
    title: 'Designing Efficient MongoDB Schemas',
    summary: 'Understand flexible MongoDB schema design with examples from real applications.',
    category: 'MERN Stack',
    author: 'Pasindu Kularathne',
    initials: 'PK',
    publishedAt: 'Oct 10, 2026',
    readMinutes: 8,
    reads: 4720,
    verifiedMentor: true,
    accent: 'from-lime-500/25 via-emerald-400/15 to-teal-500/25',
  },
  {
    id: 'cicd-github-actions',
    slug: 'cicd-github-actions',
    title: 'Setting Up a CI/CD Pipeline with GitHub Actions',
    summary: 'Automate your development workflow and ship changes with confidence.',
    category: 'DevOps',
    author: 'Dilshan Madushanka',
    initials: 'DM',
    publishedAt: 'Oct 8, 2026',
    readMinutes: 10,
    reads: 3910,
    accent: 'from-slate-500/25 via-blue-400/15 to-indigo-500/25',
  },
  {
    id: 'robotics-iot',
    slug: 'robotics-iot',
    title: 'Getting Started with Robotics and IoT',
    summary: 'A beginner’s guide to building smart hardware projects with microcontrollers and sensors.',
    category: 'Robotics',
    author: 'Tharindu Ranasinghe',
    initials: 'TR',
    publishedAt: 'Oct 5, 2026',
    readMinutes: 9,
    reads: 2480,
    accent: 'from-orange-500/25 via-amber-400/15 to-yellow-500/25',
  },
];
