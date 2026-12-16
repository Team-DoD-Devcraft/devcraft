export interface BlogArticleSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  code?: string;
}

export const articleDetails: Record<string, BlogArticleSection[]> = {
  'mern-from-scratch': [
    {
      heading: 'Start with the shape of the app',
      paragraphs: [
        'Before writing components, decide what the application stores and what a learner needs to do. A small task tracker is a useful example: users can create an account, add tasks, and update their progress.',
        'Sketch the main screens and the data each screen needs. This gives the frontend and API a shared plan.',
      ],
      bullets: ['List the main user actions', 'Choose the fields each record needs', 'Write down which pages use each piece of data'],
    },
    {
      heading: 'Connect the four parts',
      paragraphs: [
        'React renders the interface, Express defines the API, Node.js runs the server, and MongoDB stores application data. Keep these responsibilities separate so each part is easier to change.',
        'Start with one complete path through the app, such as creating and displaying a task. Add authentication and deployment after that path works locally.',
      ],
      code: 'React form → Express route → MongoDB document → JSON response → updated React view',
    },
    {
      heading: 'Build, check, and deploy in small steps',
      paragraphs: [
        'Test each API route with sample data before connecting the interface. Then verify the full user flow in the browser, including loading, empty, and error states.',
        'Keep environment variables such as database URLs out of source control. When the app is ready, deploy the frontend and API and confirm that both use the correct production settings.',
      ],
    },
  ],
  'react-component-architecture': [
    {
      heading: 'Give each component one clear job',
      paragraphs: ['A component is a reusable piece of interface. A page can compose smaller components such as a search bar, article card, and filter row.'],
      bullets: ['Keep page-level state near the page that uses it', 'Extract repeated UI into components', 'Pass data and event handlers through props'],
    },
    {
      heading: 'Organize around features',
      paragraphs: ['Group components that change together. Feature folders make it easier to find the page, its data, and its smaller UI pieces without searching the whole app.'],
      code: 'src/modules/blogs-community/\n  pages/\n  components/\n  data/',
    },
    {
      heading: 'Keep state understandable',
      paragraphs: ['Use local state for interactions that belong to one page. Move state higher only when several parts of the interface need to share it.'],
    },
  ],
  'rest-api-express': [
    {
      heading: 'Use routes that describe resources',
      paragraphs: ['A predictable API uses nouns for resources and HTTP methods for actions. For example, a collection of articles can be listed with GET and created with POST.'],
      code: 'GET    /api/articles\nPOST   /api/articles\nGET    /api/articles/:id',
    },
    {
      heading: 'Validate input at the boundary',
      paragraphs: ['Treat incoming request data as untrusted. Check required fields and types before calling database code, and return clear status codes when a request is invalid.'],
      bullets: ['Use 400 for invalid input', 'Use 404 when a resource does not exist', 'Avoid returning private implementation details'],
    },
    {
      heading: 'Keep route handlers focused',
      paragraphs: ['Separate request parsing, business rules, and persistence as the API grows. Small handlers are easier to review and maintain.'],
    },
  ],
  'ml-for-developers': [
    {
      heading: 'Think in examples and patterns',
      paragraphs: ['Machine learning uses examples to find patterns that can help make predictions. A model is trained with data and then evaluated on examples it has not seen.'],
      bullets: ['Define the question before choosing a model', 'Check that the training data represents the real problem', 'Measure results on separate evaluation data'],
    },
    {
      heading: 'Prepare data carefully',
      paragraphs: ['Missing values, inconsistent labels, and duplicated examples can distort results. Data preparation is often a larger part of a project than choosing an algorithm.'],
    },
    {
      heading: 'Start with a simple baseline',
      paragraphs: ['A basic model gives you something to compare against. Improve it only after you understand where it succeeds and where it makes mistakes.'],
    },
  ],
  'socket-io-realtime': [
    {
      heading: 'Choose events around user actions',
      paragraphs: ['Real-time apps send named events between a browser and a server. A chat screen might emit a message event and listen for messages from other members.'],
      code: "socket.emit('message:send', message);\nsocket.on('message:new', handleNewMessage);",
    },
    {
      heading: 'Handle connection state',
      paragraphs: ['Show users when they are connecting, connected, or offline. A reconnect may also require loading messages sent while the browser was disconnected.'],
    },
    {
      heading: 'Validate and authorize events',
      paragraphs: ['Check the event payload on the server and verify that the sender can post to the requested room before broadcasting anything.'],
    },
  ],
  'mongodb-schemas': [
    {
      heading: 'Model around the queries you need',
      paragraphs: ['A useful document shape depends on how the application reads and updates data. Start by listing common queries, then decide which fields belong together.'],
      bullets: ['Embed small data that is usually read together', 'Reference data that grows independently', 'Add indexes for frequent filters and sorts'],
    },
    {
      heading: 'Keep documents focused',
      paragraphs: ['Embedding can reduce extra lookups, but large or unbounded arrays can make documents difficult to update. Use references when related records need their own lifecycle.'],
    },
    {
      heading: 'Review the model with real examples',
      paragraphs: ['Test your schema with realistic records and queries. This reveals whether a field is missing or a relationship needs a different shape.'],
    },
  ],
  'cicd-github-actions': [
    {
      heading: 'Automate the checks you already run',
      paragraphs: ['A CI workflow can install dependencies, lint the project, and create a production build whenever code is pushed. Begin with the same commands you use locally.'],
      bullets: ['Choose the Node version used by the project', 'Install dependencies from the lockfile', 'Run lint and build steps'],
    },
    {
      heading: 'Keep secrets out of workflow files',
      paragraphs: ['Store deployment credentials in the repository or organization secret settings. Reference them by name in the workflow rather than writing their values into code.'],
    },
    {
      heading: 'Make failures easy to understand',
      paragraphs: ['Use separate workflow steps with clear names. When a step fails, its logs should make it obvious which command needs attention.'],
    },
  ],
  'robotics-iot': [
    {
      heading: 'Begin with a small sensor project',
      paragraphs: ['A first project can read a sensor and show its value. This teaches how the hardware, firmware, and software communicate without needing a complicated design.'],
      bullets: ['Check the board and sensor voltage requirements', 'Wire one sensor and verify its readings', 'Add one output such as an LED or display'],
    },
    {
      heading: 'Read the data before adding features',
      paragraphs: ['Print measurements to a serial monitor and compare them with expected values. This helps separate wiring issues from code issues.'],
    },
    {
      heading: 'Design for safe iteration',
      paragraphs: ['Disconnect power before changing wiring, and make one change at a time. Keep a note of pin assignments so the setup is easy to reproduce.'],
    },
  ],
};
