// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Typewriter } from '../../../components/ui/Typewriter';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});
import { CodePuzzle } from '../pages/CodePuzzle';
import { TheoryDojoHome } from '../pages/TheoryDojoHome';
import { PuzzleComplete } from '../pages/PuzzleComplete';
import {
  fetchUserProgress,
  getCachedUserProgressSnapshot,
  invalidateTheoryDojoCache,
} from '../services/theoryDojoApi';
import { isAnswerCorrect } from '../utils/puzzle';

let mockSubject: string | null = 'user-123';
const tokenListeners = new Set<() => void>();

vi.mock('../../../utils/accessToken', () => ({
  getAccessToken: () =>
    mockSubject ? `header.${btoa(JSON.stringify({ sub: mockSubject, exp: 9999999999 }))}.sig` : null,
  getAccessTokenSubject: () => mockSubject,
  getAccessTokenClaims: () => (mockSubject ? { sub: mockSubject } : null),
  rejectAccessToken: vi.fn(),
  subscribeAccessToken: (listener: () => void) => {
    tokenListeners.add(listener);
    return () => {
      tokenListeners.delete(listener);
    };
  },
  clearAccessToken: () => {
    mockSubject = null;
    tokenListeners.forEach((fn) => fn());
  },
  setAccessToken: vi.fn(),
}));

afterEach(() => {
  cleanup();
  mockSubject = 'user-123';
  invalidateTheoryDojoCache();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('Theory Dojo student flows & crash regressions', () => {
  it('guards stripped server puzzle DTOs without answers crashing isAnswerCorrect', () => {
    expect(
      isAnswerCorrect(
        {
          id: 201,
          topic: 'JSX attributes',
          prompt: 'Fill in className',
          instruction: 'Type className',
          fileName: 'App.js',
          code: '<h1 __BLANK__="hero" />',
          hint: 'Use camelCase',
        },
        'className'
      )
    ).toBe(false);
  });

  it('loads puzzle without answers field, handles typing without crashing, and submits with X-Idempotency-Key', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/courses/react-fundamentals')) {
        return Response.json({
          success: true,
          data: {
            courseId: 'react-fundamentals',
            title: 'React Fundamentals',
            description: 'Learn core React',
            level: 'Beginner',
            totalLessons: 8,
          },
        });
      }
      if (url.includes('/progress?courseId=react-fundamentals')) {
        return Response.json({
          success: true,
          data: {
            userEmail: '',
            courseId: 'react-fundamentals',
            completedLessons: [1],
            currentLessonId: 2,
            totalXp: 75,
            stats: { lessonsCompleted: 1, streakDays: 1, week: [] },
            insight: null,
            lessons: [],
          },
        });
      }
      if (url.endsWith('/lessons/2')) {
        return Response.json({
          success: true,
          data: {
            lessonId: 2,
            courseId: 'react-fundamentals',
            title: 'JSX basics',
            level: 'Beginner',
            minutes: 3,
            order: 2,
            sections: [],
            keyTakeaway: 'Use className in JSX.',
            learningOutcomes: [],
            resources: [],
            nextLesson: { lessonId: 3, title: 'Your first component', minutes: 4, order: 3 },
          },
        });
      }
      if (url.includes('/puzzles?courseId=react-fundamentals&lessonId=2')) {
        return Response.json({
          success: true,
          data: [
            {
              puzzleId: 201,
              courseId: 'react-fundamentals',
              lessonId: 2,
              order: 1,
              topic: 'JSX attributes',
              prompt: 'Use React JSX class attribute',
              instruction: 'Replace __BLANK__ with className',
              fileName: 'Greeting.js',
              code: '<h1 __BLANK__="title">Hi</h1>',
              hint: 'React uses className',
              xpReward: 25,
            },
          ],
        });
      }
      if (url.endsWith('/puzzles/submit') && init?.method === 'POST') {
        const headers = init.headers as Record<string, string>;
        expect(headers['X-Idempotency-Key']).toBeTruthy();
        expect(headers.Authorization).toContain('Bearer ');
        return Response.json(
          {
            success: true,
            data: {
              attemptId: 'attempt-999',
              attempt: 1,
              score: 1,
              total: 1,
              passed: true,
              xpAwarded: 75,
              missedTopics: [],
              results: [
                {
                  puzzleId: 201,
                  topic: 'JSX attributes',
                  userAnswer: 'className',
                  correctAnswer: 'className',
                  explanation: 'JSX uses className.',
                  isCorrect: true,
                },
              ],
              streakDays: 2,
              totalXp: 150,
              completedLessons: [1, 2],
            },
          },
          { status: 201 }
        );
      }
      return Response.json({ success: false, message: `Unhandled ${url}` }, { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/theory-dojo/puzzle?course=react-fundamentals&lesson=2']}>
        <Routes>
          <Route path="/theory-dojo/puzzle" element={<CodePuzzle />} />
          <Route path="/theory-dojo/result/complete" element={<PuzzleComplete />} />
        </Routes>
      </MemoryRouter>
    );

    const input = await screen.findByLabelText('Answer for question 1');
    screen.getByText(/\+25 XP for this puzzle/i);

    fireEvent.change(input, { target: { value: 'className' } });
    fireEvent.click(screen.getByRole('button', { name: /submit answers/i }));

    await screen.findByText(/Lesson completed!/i);
    screen.getByText(/1 \/ 1 correct/i);
    screen.getByText(/\+75 XP/);
  });

  it('renders clean MERN hub with 4 core cards, removes unwanted sections, and links to Guided Workspace', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/courses?limit=100')) {
          return Response.json({
            success: true,
            data: [
              {
                courseId: 'react-fundamentals',
                title: 'React Fundamentals',
                description: 'Learn core React.',
                level: 'Beginner',
                totalLessons: 8,
              },
            ],
          });
        }
        if (url.includes('/lessons?courseId=react-fundamentals&view=summary')) {
          return Response.json({
            success: true,
            data: [
              {
                lessonId: 1,
                courseId: 'react-fundamentals',
                title: 'Introduction',
                level: 'Beginner',
                minutes: 2,
                order: 1,
              },
              {
                lessonId: 2,
                courseId: 'react-fundamentals',
                title: 'JSX basics',
                level: 'Beginner',
                minutes: 3,
                order: 2,
              },
            ],
          });
        }
        if (url.includes('/progress?courseId=react-fundamentals')) {
          return Response.json({
            success: true,
            data: {
              userEmail: '',
              courseId: 'react-fundamentals',
              completedLessons: [1],
              currentLessonId: 2,
              totalXp: 75,
              stats: { lessonsCompleted: 1, streakDays: 1, week: [] },
              insight: null,
              lessons: [],
            },
          });
        }
        return Response.json({ success: false }, { status: 404 });
      })
    );

    render(
      <MemoryRouter initialEntries={['/theory-dojo']}>
        <Routes>
          <Route path="/theory-dojo" element={<TheoryDojoHome />} />
        </Routes>
      </MemoryRouter>
    );

    await screen.findByRole('heading', { name: 'Master the MERN Stack.' });
    screen.getByRole('heading', { name: 'Choose What You Want to Learn' });
    screen.getByRole('heading', { name: 'Your Learning Progress' });
    screen.getByRole('heading', { name: 'Guided MERN Learning Roadmap' });
    screen.getByRole('heading', { name: 'Recently Completed Lessons' });
    screen.getByRole('heading', { name: "Ready to Apply What You've Learned?" });
    expect(screen.getByRole('link', { name: /Explore Guided Projects/i }).getAttribute('href')).toBe(
      '/guided'
    );

    await screen.findByText('JSX basics');
    screen.getByText('In Progress');
    // 3 unavailable cards x (Coming Soon badge + disabled Coming Soon button) = 6
    expect(screen.getAllByText('Coming Soon')).toHaveLength(6);

    // Ensure removed sections stay completely absent
    expect(screen.queryByText(/Already Know React\?/i)).toBeNull();
    expect(screen.queryByText(/Assess My React Knowledge/i)).toBeNull();
    expect(screen.queryByText(/Bring Everything Together/i)).toBeNull();
    expect(screen.queryByText(/How XP Works/i)).toBeNull();
    expect(screen.queryByText(/Total XP/i)).toBeNull();
  });

  it('isolates progress cache per authenticated user and clears on account switch or logout', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          success: true,
          data: {
            userEmail: '',
            courseId: 'react-fundamentals',
            completedLessons: mockSubject === 'user-123' ? [1] : [1, 2],
            currentLessonId: mockSubject === 'user-123' ? 2 : 3,
            totalXp: mockSubject === 'user-123' ? 75 : 150,
            stats: { lessonsCompleted: mockSubject === 'user-123' ? 1 : 2, streakDays: 1, week: [] },
            insight: null,
            lessons: [],
          },
        })
      )
    );

    const first = await fetchUserProgress('react-fundamentals');
    expect(first.totalXp).toBe(75);
    expect(getCachedUserProgressSnapshot('react-fundamentals')?.totalXp).toBe(75);

    // Switching account invalidates previous user's progress snapshot immediately
    mockSubject = 'user-456';
    tokenListeners.forEach((fn) => fn());
    expect(getCachedUserProgressSnapshot('react-fundamentals')).toBeNull();

    const second = await fetchUserProgress('react-fundamentals');
    expect(second.totalXp).toBe(150);

    // Logout clears cached snapshot cleanly
    mockSubject = null;
    tokenListeners.forEach((fn) => fn());
    expect(getCachedUserProgressSnapshot('react-fundamentals')).toBeNull();
  });

  it('cycles shared Typewriter phrases character by character with pause and delete cadence', () => {
    vi.useFakeTimers();
    try {
      const { container } = render(
        <Typewriter
          words={['Alpha.', 'Beta.']}
          typeSpeedMs={50}
          deleteSpeedMs={25}
          pauseMs={500}
          hideCursorOnReducedMotion
        />
      );

      expect(screen.getByText('Alpha.', { selector: '.sr-only' })).toBeTruthy();

      // Type "Alpha." (6 chars * 50ms)
      for (let i = 0; i < 6; i++) {
        act(() => {
          vi.advanceTimersByTime(50);
        });
      }
      expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe('Alpha.');

      // Hold pause + delete 6 chars (500ms + 6 * 25ms) + switch to second phrase
      act(() => {
        vi.advanceTimersByTime(500);
      });
      for (let i = 0; i < 7; i++) {
        act(() => {
          vi.advanceTimersByTime(25);
        });
      }
      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe('B');
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders static Typewriter text fallback without cursor when prefers-reduced-motion is reduce', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }))
    );

    const { container } = render(
      <Typewriter
        words={['Learn one technology at a time.', 'Build stronger programming fundamentals.']}
        hideCursorOnReducedMotion
      />
    );

    const visibleSpan = container.querySelector('[aria-hidden="true"]');
    expect(visibleSpan?.textContent).toBe('Learn one technology at a time.');
    expect(container.querySelector('.caret-blink')).toBeNull();
  });
});
