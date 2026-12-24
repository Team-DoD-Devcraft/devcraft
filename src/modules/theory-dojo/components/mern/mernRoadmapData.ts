export type MernTrackId = 'mongodb' | 'expressjs' | 'reactjs' | 'nodejs';

export interface MernTrackDefinition {
  id: MernTrackId;
  step: number;
  name: string;
  tagline: string;
  description: string;
  matchCourseIds: string[];
  defaultLevel: string;
  prerequisiteLabel: string;
  roadmapPurpose: string;
  plannedTopics: string[];
}

export const CORE_TECHNOLOGY_TRACKS: MernTrackDefinition[] = [
  {
    id: 'mongodb',
    step: 1,
    name: 'MongoDB',
    tagline: 'Database Fundamentals',
    description: 'Learn how to store, organize and manage application data.',
    matchCourseIds: ['mongodb-fundamentals', 'mongodb', 'mongo-fundamentals'],
    defaultLevel: 'Beginner',
    prerequisiteLabel: 'Can be learned independently',
    roadmapPurpose: 'Store application documents, model schemas, and write efficient queries.',
    plannedTopics: [
      'Database fundamentals',
      'Databases and collections',
      'CRUD operations',
      'Queries and aggregation',
      'Mongoose and schema design',
    ],
  },
  {
    id: 'expressjs',
    step: 3,
    name: 'Express.js',
    tagline: 'Backend API Development',
    description: 'Build backend applications and REST APIs using Express.',
    matchCourseIds: ['expressjs-fundamentals', 'express-fundamentals', 'expressjs', 'express'],
    defaultLevel: 'Intermediate',
    prerequisiteLabel: 'Builds upon Node.js',
    roadmapPurpose: 'Create structured REST APIs with routing, middleware, and validation.',
    plannedTopics: [
      'Routing',
      'Middleware',
      'REST API development',
      'Validation',
      'Error handling',
    ],
  },
  {
    id: 'reactjs',
    step: 4,
    name: 'React.js',
    tagline: 'Frontend Development',
    description: 'Build interactive frontend applications using React.',
    matchCourseIds: ['react-fundamentals', 'react', 'reactjs-fundamentals'],
    defaultLevel: 'Beginner to Advanced',
    prerequisiteLabel: 'Develops full-stack frontend skills',
    roadmapPurpose: 'Build stateful UI components, handle routing, and consume REST APIs.',
    plannedTopics: [
      'Components and props',
      'Hooks and state',
      'Routing',
      'API integration',
    ],
  },
  {
    id: 'nodejs',
    step: 2,
    name: 'Node.js',
    tagline: 'Server-Side JavaScript',
    description: 'Understand server-side JavaScript and backend development.',
    matchCourseIds: ['nodejs-fundamentals', 'node-fundamentals', 'nodejs'],
    defaultLevel: 'Beginner',
    prerequisiteLabel: 'Foundation for Express.js',
    roadmapPurpose: 'Master the runtime, modules, async execution, and HTTP basics.',
    plannedTopics: [
      'Node.js runtime',
      'Modules and npm',
      'Asynchronous programming',
      'Event loop',
      'HTTP server',
    ],
  },
];

// Recommended advisory learning order: MongoDB -> Node.js -> Express.js -> React.js
export const MERN_ROADMAP_TRACKS: MernTrackDefinition[] = [
  CORE_TECHNOLOGY_TRACKS[0], // 1. MongoDB
  CORE_TECHNOLOGY_TRACKS[3], // 2. Node.js
  CORE_TECHNOLOGY_TRACKS[1], // 3. Express.js
  CORE_TECHNOLOGY_TRACKS[2], // 4. React.js
];
