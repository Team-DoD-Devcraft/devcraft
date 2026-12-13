import type { Challenge } from '../types/arena';

export const challenges: Challenge[] = [
{
  id: 'react-counter-bug',
  title: 'React Counter Bug',
  tech: 'React',
  difficulty: 'Beginner',
  xp: 100,
  minutes: 5,
  summary:
  'Clicking the +2 button only increments once instead of twice. Fix the batched state updates by using functional state updates.',
  problem: 'The +2 button only increases the counter by 1. Fix the state updates so one click adds 2.',
  shortProblem: 'Clicking +2 adds only 1. Make every click increase count by 2.',
  expected: ['0', '2', '4', '…'],
  practise: ['React state updates', 'Batched state updates', 'useState with functional updates'],
  fileName: 'Counter.jsx',
  language: 'JavaScript (React)',
  code: `import { useState } from 'react';

export default function Counter() {
  const [count, setCount] = useState(0);

  function addTwo() {
    setCount(count + 1);
    setCount(count + 1);
  }

  return (
    <button onClick={addTwo}>+2: {count}</button>
  );
}
`,
  bugLine: 'setCount(count + 1);',
  requiredPatterns: [
  'setCount\\(\\s*count\\s*\\+\\s*2\\s*\\)|setCount\\(\\s*\\(?\\s*\\w+\\s*\\)?\\s*=>\\s*\\w+\\s*\\+\\s*2\\s*\\)|setCount\\(\\s*\\(?\\s*\\w+\\s*\\)?\\s*=>\\s*\\w+\\s*\\+\\s*1\\s*\\)[\\s\\S]*setCount\\(\\s*\\(?\\s*\\w+\\s*\\)?\\s*=>\\s*\\w+\\s*\\+\\s*1\\s*\\)'],

  forbiddenPatterns: ['setCount\\(\\s*count\\s*\\+\\s*1\\s*\\)'],
  hint: 'Think about how React batches state updates. Both calls read the same `count` value from this render.',
  failure: {
    message: 'The counter still increases by 1 instead of 2.',
    expectedLabel: 'Expected after one click',
    expectedValue: '2',
    actualValue: '1'
  },
  checkMessage: 'Counter increases by 2 on each click.',
  insight: 'Functional state updates use the latest state when React batches updates.',
  tip: 'Trace how the state changes after each update before submitting.'
},
{
  id: 'missing-effect-dependency',
  title: 'Missing Effect Dependency',
  tech: 'React',
  difficulty: 'Intermediate',
  xp: 150,
  minutes: 8,
  summary:
  "A useEffect isn't re-running when a value changes, causing stale data to be shown. Find the missing dependency and fix it.",
  problem: 'The greeting never updates when the name prop changes. Make the effect re-run with the latest name.',
  shortProblem: 'The greeting stays stale when `name` changes. Make it always show the current name.',
  expected: ['Amaya', '→', 'Nethmi', '→', '“Hello, Nethmi!”'],
  practise: ['useEffect dependencies', 'Preventing stale state', 'Debugging re-renders'],
  fileName: 'Greeting.jsx',
  language: 'JavaScript (React)',
  code: `import { useEffect, useState } from 'react';

export default function Greeting({ name }) {
  const [message, setMessage] = useState('');

  useEffect(() => {
    setMessage(\`Hello, \${name}!\`);
  }, []);

  return <h1>{message}</h1>;
}
`,
  bugLine: '}, []);',
  requiredPatterns: ['\\}\\s*,\\s*\\[\\s*name\\s*\\]\\s*\\)'],
  forbiddenPatterns: [],
  hint: 'An empty dependency array means the effect runs once. Which value from props does the effect read?',
  failure: {
    message: 'The greeting still shows the first name after the prop changes.',
    expectedLabel: 'Expected after name → Nethmi',
    expectedValue: 'Hello, Nethmi!',
    actualValue: 'Hello, Amaya!'
  },
  checkMessage: 'Greeting updates whenever the name prop changes.',
  insight: 'Every value an effect reads from props or state belongs in its dependency array.',
  tip: 'List every prop and state value the effect reads, then compare it to the dependency array.'
},
{
  id: 'api-response-handling',
  title: 'API Response Handling',
  tech: 'Node.js',
  difficulty: 'Intermediate',
  xp: 150,
  minutes: 8,
  summary:
  'The app crashes when the API returns an error response. Handle different response statuses and show a user-friendly error message.',
  problem: 'A 404 from the users API crashes the app. Check the response status and throw a friendly error instead.',
  shortProblem: 'A 404 response crashes with a TypeError. Handle failed responses gracefully.',
  expected: ['200', '→', 'name', '·', '404', '→', 'friendly error'],
  practise: ['Error handling', 'Working with fetch/async-await', 'Handling different status codes'],
  fileName: 'getUserName.js',
  language: 'JavaScript (Node.js)',
  code: `async function getUserName(id) {
  const res = await fetch(\`https://api.devcraft.io/users/\${id}\`);
  const data = await res.json();

  return data.user.name;
}

export default getUserName;
`,
  bugLine: 'return data.user.name;',
  requiredPatterns: ['res\\.ok|res\\.status', 'throw|catch'],
  forbiddenPatterns: [],
  hint: 'fetch only rejects on network failure. Check `res.ok` before reading the body, and throw a clear error.',
  failure: {
    message: 'The app still crashes when the API returns a 404.',
    expectedLabel: 'Expected on a 404 response',
    expectedValue: 'Friendly error',
    actualValue: 'TypeError'
  },
  checkMessage: 'Failed responses return a readable error instead of crashing.',
  insight: 'fetch resolves on HTTP errors — always check res.ok before trusting the response body.',
  tip: 'Log the status code of every response before parsing the body.'
}];