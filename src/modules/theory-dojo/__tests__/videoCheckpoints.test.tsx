// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VideoPlayer } from '../components/lesson/VideoPlayer';
import { LessonContentPanel, type LessonTab } from '../components/lesson/LessonContentPanel';
import { CheckpointModal } from '../components/lesson/CheckpointModal';
import type { VideoLessonData } from '../types/learning';

let mockSubject: string | null = 'student-1';
const tokenListeners = new Set<() => void>();

vi.mock('../../../utils/accessToken', () => ({
  getAccessToken: () =>
    mockSubject ? `h.${btoa(JSON.stringify({ sub: mockSubject, exp: 9999999999 }))}.s` : null,
  getAccessTokenSubject: () => mockSubject,
  getAccessTokenClaims: () => (mockSubject ? { sub: mockSubject } : null),
  rejectAccessToken: vi.fn(),
  subscribeAccessToken: (listener: () => void) => {
    tokenListeners.add(listener);
    return () => {
      tokenListeners.delete(listener);
    };
  },
}));

const sampleVideo: VideoLessonData = {
  title: 'Passing data with props',
  durationSec: 15,
  startSec: 0,
  caption: 'Learn how React components pass data via props.',
  code: 'function Greeting({ name }) {\n  return <h1>Hello, {name}!</h1>;\n}',
  videoUrl: 'https://cdn.example.com/props.mp4',
  thumbnailUrl: 'https://cdn.example.com/props-poster.jpg',
  captions: ['Parent passes props down to child components.'],
  markers: [
    { sec: 5, label: 'Checkpoint · Props parameter', checkpoint: true },
    { sec: 11, label: 'Checkpoint · Reading props', checkpoint: true },
  ],
  checkpoints: [
    {
      sec: 5,
      prompt: 'Name the parameter that receives data in a React component.',
      label: 'Greeting.jsx',
      code: 'function Greeting(__BLANK__) {\n  return <h2>Hello, {props.name}!</h2>;\n}',
    },
    {
      sec: 11,
      prompt: 'Complete the property name to render name.',
      label: 'Greeting.jsx',
      code: 'function Greeting(props) {\n  return <h2>{props.__BLANK__}</h2>;\n}',
    },
  ],
};

function stubMediaElementMethods(videoEl: HTMLVideoElement, initialDuration = 15) {
  let time = 0;
  let paused = true;
  const playSpy = vi.fn(async () => {
    paused = false;
    videoEl.dispatchEvent(new Event('play'));
    videoEl.dispatchEvent(new Event('playing'));
  });
  const pauseSpy = vi.fn(() => {
    paused = true;
    videoEl.dispatchEvent(new Event('pause'));
  });
  const loadSpy = vi.fn();

  Object.defineProperty(videoEl, 'duration', { configurable: true, get: () => initialDuration });
  Object.defineProperty(videoEl, 'currentTime', {
    configurable: true,
    get: () => time,
    set: (val: number) => {
      time = val;
    },
  });
  Object.defineProperty(videoEl, 'paused', { configurable: true, get: () => paused });
  videoEl.play = playSpy;
  videoEl.pause = pauseSpy;
  videoEl.load = loadSpy;

  return {
    playSpy,
    pauseSpy,
    loadSpy,
    setTime: (next: number) => {
      time = next;
    },
  };
}

beforeEach(() => {
  mockSubject = 'student-1';
  tokenListeners.clear();
  window.sessionStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Video lessons & interactive checkpoint lifecycle', () => {
  it('defers video element mounting until the Video tab is selected and renders poster/metadata preload', async () => {
    function Harness() {
      const [tab, setTab] = React.useState<LessonTab>('notes');
      return (
        <MemoryRouter>
          <LessonContentPanel
            tab={tab}
            onTabChange={setTab}
                lessonId={4}
            sections={[
              {
                id: 'sec-1',
                title: 'Props basics',
                body: 'Props pass read-only inputs.',
                label: 'App.jsx',
                code: '<Greeting name="Dev" />',
              },
            ]}
            video={sampleVideo}
            hasTranscript
            onOpenTranscript={vi.fn()}
            learningOutcomes={['Pass data using props']}
          />
        </MemoryRouter>
      );
    }

    const { container } = render(<Harness />);
    expect(container.querySelector('video')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /video lesson/i }));
    await waitFor(() => {
      const videoEl = container.querySelector('video') as HTMLVideoElement | null;
      expect(videoEl).not.toBeNull();
      expect(videoEl?.getAttribute('preload')).toBe('metadata');
      expect(videoEl?.getAttribute('poster')).toBe(sampleVideo.thumbnailUrl);
    });
    screen.getByRole('button', { name: /view transcript/i });
  });

  it('pauses at checkpoints, handles wrong answer retry, network failure retry, backend verification, resume, and refresh persistence', async () => {
    let failSecondOnce = true;
    const onVerifyCheckpoint = vi.fn(async (sec: number, answer: string) => {
      if (sec === 5) {
        return {
          isCorrect: answer.trim() === 'props',
          explanation: answer.trim() === 'props' ? 'React passes data via props.' : '',
        };
      }
      if (sec === 11) {
        if (failSecondOnce) {
          failSecondOnce = false;
          throw new Error('Network timeout while verifying.');
        }
        return {
          isCorrect: answer.trim() === 'name',
          explanation: answer.trim() === 'name' ? 'Access props.name cleanly.' : '',
        };
      }
      return { isCorrect: false };
    });

    const { container, unmount } = render(
      <VideoPlayer
        lessonId={4}
        video={sampleVideo}
        onVerifyCheckpoint={onVerifyCheckpoint}
      />
    );

    const videoEl = container.querySelector('video') as HTMLVideoElement;
    const media = stubMediaElementMethods(videoEl, 15);
    fireEvent.loadedMetadata(videoEl);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play video' }));
    });
    expect(media.playSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Pause' }).getAttribute('aria-pressed')).toBe('true');

    // Clicking Pause stops playback and switches control back to Play
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(media.pauseSpy).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play' }).getAttribute('aria-pressed')).toBe('false');

    // Click Play again before crossing Checkpoint 1
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    });

    // Reach Checkpoint 1 at 5s
    media.setTime(5.1);
    fireEvent.timeUpdate(videoEl);

    expect(media.pauseSpy).toHaveBeenCalled();
    await screen.findByText(/Question 1 of 2/i);
    within(screen.getByRole('dialog')).getByText(/· 00:05/i);

    const input1 = screen.getByLabelText('Checkpoint answer');
    fireEvent.change(input1, { target: { value: 'data' } });
    fireEvent.click(screen.getByRole('button', { name: /check answer/i }));

    await screen.findByText(/Not quite\. Check your syntax and try again\./i);
    expect(screen.getByText('0 / 2 checkpoints verified')).toBeTruthy();
    screen.getByRole('button', { name: /try again/i });

    fireEvent.change(input1, { target: { value: 'props' } });
    fireEvent.click(screen.getByRole('button', { name: /check answer/i }));

    await screen.findByText(/React passes data via props\./i);
    expect(screen.getByText('1 / 2 checkpoints verified')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /continue video/i }));
    });
    expect(media.playSpy).toHaveBeenCalledTimes(3);

    // Reach Checkpoint 2 at 11s
    media.setTime(11.1);
    fireEvent.timeUpdate(videoEl);
    await screen.findByText(/Question 2 of 2/i);

    // Native play event fired while modal is active must immediately re-pause
    const pauseCallsBeforeSpoof = media.pauseSpy.mock.calls.length;
    fireEvent(videoEl, new Event('play'));
    expect(media.pauseSpy.mock.calls.length).toBeGreaterThan(pauseCallsBeforeSpoof);

    const input2 = screen.getByLabelText('Checkpoint answer');
    fireEvent.change(input2, { target: { value: 'name' } });
    fireEvent.click(screen.getByRole('button', { name: /check answer/i }));

    await screen.findByText(/Network timeout while verifying\./i);
    expect((screen.getByLabelText('Checkpoint answer') as HTMLInputElement).value).toBe('name');

    fireEvent.click(screen.getByRole('button', { name: /retry check/i }));
    await screen.findByText(/Access props\.name cleanly\./i);
    expect(screen.getByText('2 / 2 checkpoints verified')).toBeTruthy();

    // Simulated browser refresh for same student preserves verified checkpoints
    unmount();
    render(
      <VideoPlayer
        lessonId={4}
        video={sampleVideo}
        onVerifyCheckpoint={onVerifyCheckpoint}
      />
    );
    expect(screen.getByText('2 / 2 checkpoints verified')).toBeTruthy();

    // Account switch resets checkpoint completion state for the new user
    act(() => {
      mockSubject = 'student-2';
      tokenListeners.forEach((fn) => fn());
    });
    expect(screen.getByText('0 / 2 checkpoints verified')).toBeTruthy();
  });

  it('keeps skipped or scrubbed-past checkpoints incomplete and allows re-triggering on backward seek', async () => {
    const onVerifyCheckpoint = vi.fn(async () => ({ isCorrect: true, explanation: 'Good!' }));

    const { container } = render(
      <VideoPlayer
        lessonId={4}
        video={sampleVideo}
        onVerifyCheckpoint={onVerifyCheckpoint}
      />
    );

    const videoEl = container.querySelector('video') as HTMLVideoElement;
    const media = stubMediaElementMethods(videoEl, 15);
    fireEvent.loadedMetadata(videoEl);

    // Seek forward past checkpoint 1 (to 8s) using +5s controls: stays unverified & shows Needs answer
    fireEvent.click(screen.getByRole('button', { name: /seek forward 5 seconds/i }));
    fireEvent.click(screen.getByRole('button', { name: /seek forward 5 seconds/i }));
    expect(media.setTime).toBeDefined();
    expect(videoEl.currentTime).toBe(10);
    expect(screen.getByText('Needs answer')).toBeTruthy();
    expect(screen.getByText('0 / 2 checkpoints verified')).toBeTruthy();

    // Seek backward before 5s and play across 5s: checkpoint 1 opens cleanly
    fireEvent.click(screen.getByRole('button', { name: /seek backward 5 seconds/i }));
    fireEvent.click(screen.getByRole('button', { name: /seek backward 5 seconds/i }));
    expect(videoEl.currentTime).toBe(0);

    media.setTime(5.1);
    fireEvent.timeUpdate(videoEl);
    await screen.findByText(/Question 1 of 2/i);

    fireEvent.click(screen.getByRole('button', { name: /skip for now/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByText('0 / 2 checkpoints verified')).toBeTruthy();

    // Volume slider updates HTMLVideoElement volume cleanly
    const volumeSlider = screen.getByLabelText('Volume');
    fireEvent.change(volumeSlider, { target: { value: '0.4' } });
    expect(videoEl.volume).toBeCloseTo(0.4, 2);
  });

  it('displays clear fallback error UI on invalid MP4 URL without blank black void and supports retry', async () => {
    const { container } = render(
      <VideoPlayer
        lessonId={4}
        video={{ ...sampleVideo, checkpoints: [] }}
      />
    );

    const videoEl = container.querySelector('video') as HTMLVideoElement;
    Object.defineProperty(videoEl, 'error', {
      configurable: true,
      get: () => ({ code: 4, message: '' }),
    });
    stubMediaElementMethods(videoEl, 15);
    fireEvent.error(videoEl);

    screen.getByText(/Video stream unavailable/i);
    screen.getByText(/Media error 4:/i);
    expect(container.querySelector('video')).toBeNull();
    const retryBtn = screen.getByRole('button', { name: /retry loading video/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByText(/Video stream unavailable/i)).toBeNull();
      expect(container.querySelector('video')?.getAttribute('src')).toBe(sampleVideo.videoUrl);
    });
  });

  it('supports CheckpointModal questions without __BLANK__ placeholders', async () => {
    const onVerify = vi.fn(async () => ({ isCorrect: true, explanation: 'Correct!' }));

    render(
      <CheckpointModal
        open
        timeLabel="01:30"
        checkpointNumber={1}
        totalCheckpoints={1}
        question={{
          sec: 90,
          prompt: 'Which hook stores local component state?',
          label: 'Concept check',
          code: 'const count = ...;',
        }}
        onVerify={onVerify}
        onClose={vi.fn()}
        onContinue={vi.fn()}
      />
    );

    const answerInput = await screen.findByLabelText(/your answer/i);
    fireEvent.change(answerInput, { target: { value: 'useState' } });
    fireEvent.click(screen.getByRole('button', { name: /check answer/i }));

    await screen.findByText(/Correct!/i);
    expect(onVerify).toHaveBeenCalledWith(90, 'useState');
  });

  it('handles rapid Pause during an in-flight play promise and reports NotAllowedError cleanly', async () => {
    const { container } = render(
      <VideoPlayer
        lessonId={4}
        video={{ ...sampleVideo, checkpoints: [], code: '' }}
      />
    );

    const videoEl = container.querySelector('video') as HTMLVideoElement;
    let resolvePlay!: () => void;
    const playSpy = vi.fn(
      () =>
        new Promise<void>((res) => {
          resolvePlay = res;
        })
    );
    const pauseSpy = vi.fn();
    Object.defineProperty(videoEl, 'paused', { configurable: true, get: () => true });
    videoEl.play = playSpy;
    videoEl.pause = pauseSpy;

    // Click Play (in-flight promise) -> browser fires 'play', repeated Play ignored, immediate Pause cancels cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Play video' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(playSpy).toHaveBeenCalledTimes(1);

    fireEvent(videoEl, new Event('play'));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));

    await act(async () => {
      resolvePlay();
    });
    expect(pauseSpy).toHaveBeenCalled();

    // Autoplay block shows an actionable message
    const err = new Error('Autoplay prevented');
    err.name = 'NotAllowedError';
    videoEl.play = vi.fn().mockRejectedValueOnce(err);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    });
    await screen.findByText(/Browser autoplay rules blocked playback/i);
    expect(container.querySelector('.bg-dots')).toBeNull();
  });
});
