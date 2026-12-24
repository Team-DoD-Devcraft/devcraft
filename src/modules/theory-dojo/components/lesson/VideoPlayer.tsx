import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  CaptionsIcon,
  CheckCircle2Icon,
  CircleDotIcon,
  FileTextIcon,
  Loader2Icon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  RotateCwIcon,
  Volume1Icon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react';
import { CodeBlock } from '../code/CodeBlock';
import { CheckpointModal } from './CheckpointModal';
import { Button } from '../../../../components/ui/Button';
import { formatTime, clamp } from '../../utils/math';
import { getAccessTokenSubject, subscribeAccessToken } from '../../../../utils/accessToken';
import type { CheckpointQuestion, VideoLessonData } from '../../types/learning';

const RATES = [1, 1.25, 1.5, 2];

function getCheckpointStorageKey(lessonId?: number): string | null {
  if (!lessonId || typeof window === 'undefined') return null;
  const sub = getAccessTokenSubject() || 'anon';
  return `theoryDojo:verifiedCheckpoints:${sub}:${lessonId}`;
}

function loadVerifiedCheckpoints(lessonId?: number): Set<number> {
  const key = getCheckpointStorageKey(lessonId);
  if (!key) return new Set();
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)));
  } catch {
    return new Set();
  }
}

function saveVerifiedCheckpoints(lessonId: number | undefined, secs: Set<number>): void {
  const key = getCheckpointStorageKey(lessonId);
  if (!key) return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(Array.from(secs)));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function describeMediaError(mediaError: MediaError | null | undefined): string | null {
  if (!mediaError) return null;
  switch (mediaError.code) {
    case 1:
      return 'Media error 1: video loading was aborted before completing.';
    case 2:
      return 'Media error 2: network error interrupted video download.';
    case 3:
      return 'Media error 3: video decoding failed or file stream is corrupted.';
    case 4:
      return 'Media error 4: video source unavailable, access denied (for example HTTP 403/404), or format unsupported.';
    default:
      return `Media error ${mediaError.code}: unable to load video source.`;
  }
}

interface VideoPlayerProps {
  lessonId?: number;
  video?: VideoLessonData | null;
  hasTranscript?: boolean;
  onOpenTranscript?: () => void;
  onVerifyCheckpoint?: (sec: number, answer: string) => Promise<{ isCorrect: boolean; explanation?: string }>;
}

export function VideoPlayer({
  lessonId,
  video,
  hasTranscript = false,
  onOpenTranscript,
  onVerifyCheckpoint,
}: VideoPlayerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [activeQuestion, setActiveQuestion] = useState<CheckpointQuestion | null>(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [time, setTime] = useState(video?.startSec ?? 0);
  const [duration, setDuration] = useState(video?.durationSec ?? 0);
  const [rate, setRate] = useState(1);
  const [videoError, setVideoError] = useState(false);
  const [mediaErrorDetail, setMediaErrorDetail] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [verifiedSecs, setVerifiedSecs] = useState<Set<number>>(() =>
    loadVerifiedCheckpoints(lessonId)
  );

  const wrapperRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const dismissedThisPassRef = useRef(new Set<number>());
  const lastUiTickRef = useRef(-1);
  const prevTimeRef = useRef(video?.startSec ?? 0);
  const modalOpenRef = useRef(false);
  modalOpenRef.current = modalOpen;

  const playInFlightRef = useRef(false);
  const pendingPauseRef = useRef(false);

  const markers = useMemo(
    () => [...(video?.markers ?? [])].sort((a, b) => a.sec - b.sec),
    [video?.markers]
  );
  const captions = video?.captions ?? [];
  const orderedCheckpoints = useMemo(
    () => [...(video?.checkpoints ?? [])].sort((a, b) => a.sec - b.sec),
    [video?.checkpoints]
  );
  const hasCodeSnippet = Boolean(video?.code && video.code.trim().length > 0);
  const codeLines = hasCodeSnippet ? video!.code!.split('\n').length : 0;

  useEffect(() => {
    playInFlightRef.current = false;
    pendingPauseRef.current = false;
    setPlaying(false);
    setBuffering(false);
    setModalOpen(false);
    setActiveQuestion(null);
    const start = video?.startSec ?? 0;
    setTime(start);
    setDuration(video?.durationSec ?? 0);
    setVideoError(false);
    setMediaErrorDetail(null);
    setRetryKey(0);
    setPlaybackError(null);
    setVerifiedSecs(loadVerifiedCheckpoints(lessonId));
    dismissedThisPassRef.current.clear();
    lastUiTickRef.current = -1;
    prevTimeRef.current = start;
  }, [lessonId, video?.videoUrl, video?.startSec, video?.durationSec]);

  useEffect(() => {
    return subscribeAccessToken(() => {
      setVerifiedSecs(loadVerifiedCheckpoints(lessonId));
    });
  }, [lessonId]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = muted ? 0 : volume;
      videoRef.current.muted = muted;
    }
  }, [muted, volume]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  }, [rate]);

  const pct = duration > 0 ? clamp((time / duration) * 100, 0, 100) : 0;
  const activeLine = playing && codeLines > 0 ? Math.floor(time / 3) % codeLines : undefined;
  const caption = captions.length > 0 ? captions[Math.floor(time / 6) % captions.length] : undefined;
  const hasPlayableSource = Boolean(video?.videoUrl && !videoError);

  const pause = useCallback(() => {
    pendingPauseRef.current = true;
    const el = videoRef.current;
    if (el && !playInFlightRef.current) {
      el.pause();
    }
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    const el = videoRef.current;
    if (!video?.videoUrl || !el || modalOpenRef.current || videoError) return;

    pendingPauseRef.current = false;
    setPlaybackError(null);

    if (playInFlightRef.current) return;

    let playResult: Promise<void> | undefined;
    try {
      playResult = el.play();
    } catch (err) {
      setPlaying(false);
      setPlaybackError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to start video playback.'
      );
      return;
    }

    if (!playResult || typeof playResult.then !== 'function') {
      setPlaying(!el.paused);
      return;
    }

    playInFlightRef.current = true;
    playResult
      .then(() => {
        playInFlightRef.current = false;
        if (pendingPauseRef.current || modalOpenRef.current) {
          el.pause();
          setPlaying(false);
          return;
        }
        setPlaying(true);
      })
      .catch((err: unknown) => {
        playInFlightRef.current = false;
        const name = err instanceof Error ? err.name : '';
        if (name === 'AbortError' || pendingPauseRef.current) {
          setPlaying(false);
          return;
        }
        setPlaying(false);
        if (name === 'NotAllowedError') {
          setPlaybackError('Browser autoplay rules blocked playback. Click Play again to start.');
        } else {
          setPlaybackError('Unable to play this video stream. Verify the MP4 URL or retry.');
        }
      });
  }, [video?.videoUrl, videoError]);

  const toggle = useCallback(() => {
    if (modalOpenRef.current || !hasPlayableSource) return;
    const el = videoRef.current;
    const isActuallyPlaying = el ? !el.paused && !el.ended : playing;
    if (isActuallyPlaying || playing) {
      pause();
    } else {
      play();
    }
  }, [hasPlayableSource, playing, play, pause]);

  const closeModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const seek = useCallback(
    (sec: number) => {
      const upperBound = duration > 0 ? duration : Math.max(sec, 0);
      const next = clamp(sec, 0, upperBound);
      const prev = prevTimeRef.current;

      if (next < prev) {
        for (const cpSec of Array.from(dismissedThisPassRef.current)) {
          if (cpSec >= next) {
            dismissedThisPassRef.current.delete(cpSec);
          }
        }
      }

      if (videoRef.current) {
        videoRef.current.currentTime = next;
      }
      prevTimeRef.current = next;
      lastUiTickRef.current = -1;
      setTime(next);
    },
    [duration]
  );

  const seekFromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || duration <= 0) return;
    seek(((clientX - rect.left) / rect.width) * duration);
  };

  const cycleRate = useCallback(() => {
    setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length]);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
    } else {
      wrapperRef.current?.requestFullscreen?.().catch(() => undefined);
    }
  };

  const markVerified = useCallback(
    (sec: number) => {
      dismissedThisPassRef.current.add(sec);
      setVerifiedSecs((prev) => {
        if (prev.has(sec)) return prev;
        const next = new Set(prev);
        next.add(sec);
        saveVerifiedCheckpoints(lessonId, next);
        return next;
      });
    },
    [lessonId]
  );

  const openCheckpoint = useCallback(
    (cp: CheckpointQuestion) => {
      pause();
      dismissedThisPassRef.current.add(cp.sec);
      setActiveQuestion(cp);
      setModalOpen(true);
    },
    [pause]
  );

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    const cur = el.currentTime;
    const prev = prevTimeRef.current;
    prevTimeRef.current = cur;

    const quantized = Math.floor(cur * 4);
    if (quantized !== lastUiTickRef.current) {
      lastUiTickRef.current = quantized;
      setTime(cur);
    }

    if (modalOpenRef.current) return;

    const hit = orderedCheckpoints.find((cp) => {
      if (verifiedSecs.has(cp.sec) || dismissedThisPassRef.current.has(cp.sec)) {
        return false;
      }
      const crossedDuringPlayback = prev < cp.sec && cur >= cp.sec && cur - prev <= 3.0;
      const inEntryWindow = cur >= cp.sec && cur < cp.sec + 1.2;
      return crossedDuringPlayback || inEntryWindow;
    });

    if (hit) {
      dismissedThisPassRef.current.add(hit.sec);
      setTime(cur);
      pause();
      setActiveQuestion(hit);
      setModalOpen(true);
    }
  };

  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el) return;
    el.playbackRate = rate;
    el.volume = muted ? 0 : volume;
    el.muted = muted;

    if (el.duration && !Number.isNaN(el.duration)) {
      setDuration(el.duration);
      if (video?.startSec && video.startSec > 0 && video.startSec < el.duration) {
        el.currentTime = video.startSec;
        prevTimeRef.current = video.startSec;
      }
    }
  };

  const handleRetryVideo = (e: React.MouseEvent) => {
    e.stopPropagation();
    setVideoError(false);
    setMediaErrorDetail(null);
    setPlaybackError(null);
    setBuffering(true);
    setRetryKey((k) => k + 1);
  };

  const activeCheckpointIdx = activeQuestion
    ? orderedCheckpoints.findIndex((c) => c.sec === activeQuestion.sec)
    : -1;

  const VolumeIcon = muted || volume === 0 ? VolumeXIcon : volume < 0.5 ? Volume1Icon : Volume2Icon;

  return (
    <div className="space-y-4">
      {/* 1 & 2: Clean video title, short description, and transcript access */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
              {video?.title || 'Lesson Video'}
            </h3>
            {orderedCheckpoints.length > 0 && (
              <span className="rounded-full bg-subtle px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-soft ring-1 ring-line">
                {verifiedSecs.size} / {orderedCheckpoints.length} checkpoints verified
              </span>
            )}
          </div>
          {video?.caption && (
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">{video.caption}</p>
          )}
        </div>
        {hasTranscript && onOpenTranscript && (
          <Button variant="secondary" size="sm" onClick={onOpenTranscript} className="shrink-0">
            <FileTextIcon className="h-4 w-4 text-primary" />
            View transcript
          </Button>
        )}
      </div>

      {/* 3 & 4: Clean 16:9 solid #0B1220 video player + simple controls */}
      <div
        ref={wrapperRef}
        className="overflow-hidden rounded-xl border border-line bg-code shadow-sm"
      >
        <div
          onClick={toggle}
          className={`relative aspect-video w-full bg-code flex items-center justify-center ${
            hasPlayableSource ? 'cursor-pointer' : ''
          }`}
        >
          {hasPlayableSource ? (
            <>
              <video
                key={`${video!.videoUrl}-${retryKey}`}
                ref={videoRef}
                src={video!.videoUrl}
                poster={video!.thumbnailUrl || undefined}
                preload="metadata"
                playsInline
                muted={muted}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onWaiting={() => setBuffering(true)}
                onSeeking={() => setBuffering(true)}
                onCanPlay={() => setBuffering(false)}
                onPlay={() => {
                  if (modalOpenRef.current || pendingPauseRef.current) {
                    videoRef.current?.pause();
                    setPlaying(false);
                    return;
                  }
                  setPlaybackError(null);
                  setPlaying(true);
                }}
                onPlaying={() => {
                  if (modalOpenRef.current || pendingPauseRef.current) {
                    videoRef.current?.pause();
                    setPlaying(false);
                    return;
                  }
                  setBuffering(false);
                  setPlaybackError(null);
                  setPlaying(true);
                }}
                onSeeked={() => setBuffering(false)}
                onPause={() => setPlaying(false)}
                onEnded={() => {
                  setPlaying(false);
                  setBuffering(false);
                }}
                onError={() => {
                  playInFlightRef.current = false;
                  setPlaying(false);
                  setBuffering(false);
                  setMediaErrorDetail(describeMediaError(videoRef.current?.error));
                  setVideoError(true);
                }}
                className="h-full w-full bg-code object-contain"
              />

              {buffering && playing && (
                <div
                  aria-label="Buffering video"
                  className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35"
                >
                  <Loader2Icon className="h-8 w-8 animate-spin text-white" />
                </div>
              )}

              {captionsOn && caption && (playing || time > 0) && (
                <p className="pointer-events-none absolute bottom-3 left-1/2 max-w-[92%] -translate-x-1/2 rounded-md bg-black/80 px-3 py-1.5 text-center text-xs text-white sm:text-sm">
                  {caption}
                </p>
              )}

              {!playing && !modalOpen && (
                <button
                  type="button"
                  aria-label="Play video"
                  onClick={(e) => {
                    e.stopPropagation();
                    play();
                  }}
                  className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-primary text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <PlayIcon className="ml-0.5 h-6 w-6 fill-white" />
                </button>
              )}
            </>
          ) : (
            <div className="flex max-w-md flex-col items-center px-6 py-8 text-center">
              <AlertTriangleIcon className="h-8 w-8 text-tip-500" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold text-white">
                {videoError ? 'Video stream unavailable' : 'No video configured'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-code-punct">
                {videoError
                  ? mediaErrorDetail ||
                    'The configured MP4 source could not be loaded (for example expired, blocked, or invalid URL). Update the lesson video URL or retry below.'
                  : 'An administrator has not attached an MP4 lesson video yet. Lesson notes and puzzles remain available.'}
              </p>
              {video?.videoUrl && videoError && (
                <button
                  type="button"
                  onClick={handleRetryVideo}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                >
                  <RotateCcwIcon className="h-3.5 w-3.5" />
                  Retry loading video
                </button>
              )}
            </div>
          )}
        </div>

        {playbackError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-t border-white/10 bg-danger/20 px-4 py-2 text-xs text-white"
          >
            <span>{playbackError}</span>
            <button
              type="button"
              onClick={() => setPlaybackError(null)}
              className="rounded px-2 py-0.5 text-[11px] font-semibold hover:bg-white/10"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Controls bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-3 py-2.5 text-code-text sm:flex-nowrap sm:gap-3 sm:px-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggle}
              disabled={!hasPlayableSource}
              aria-label={playing ? 'Pause' : 'Play'}
              aria-pressed={playing}
              className="rounded-lg p-1.5 transition-colors duration-150 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {playing ? (
                <PauseIcon className="h-5 w-5 fill-current" />
              ) : (
                <PlayIcon className="h-5 w-5 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => seek(time - 5)}
              disabled={duration <= 0 || !hasPlayableSource}
              aria-label="Seek backward 5 seconds"
              className="rounded-lg p-1.5 text-code-punct transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcwIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => seek(time + 5)}
              disabled={duration <= 0 || !hasPlayableSource}
              aria-label="Seek forward 5 seconds"
              className="rounded-lg p-1.5 text-code-punct transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCwIcon className="h-4 w-4" />
            </button>
          </div>

          <span className="shrink-0 font-mono text-xs tabular-nums text-code-punct">
            {formatTime(time)} / {formatTime(duration)}
          </span>

          {/* Timeline + checkpoint markers */}
          <div
            ref={trackRef}
            role="slider"
            tabIndex={hasPlayableSource ? 0 : -1}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={Math.round(time)}
            aria-valuetext={formatTime(time)}
            onClick={(e) => {
              if (hasPlayableSource) seekFromPointer(e.clientX);
            }}
            onKeyDown={(e) => {
              if (!hasPlayableSource) return;
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                seek(time + 5);
              }
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                seek(time - 5);
              }
            }}
            className={`group relative order-last flex h-6 w-full basis-full items-center focus-visible:outline-none sm:order-none sm:w-auto sm:flex-1 sm:basis-auto ${
              hasPlayableSource ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
            }`}
          >
            <div className="relative h-1.5 w-full rounded-full bg-white/15 transition-[height] duration-150 group-hover:h-2 group-focus-visible:h-2">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-primary-400"
                style={{ width: `${pct}%` }}
              />
              <span
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-white transition-transform duration-150 group-hover:scale-100 group-focus-visible:scale-100"
                style={{ left: `${pct}%` }}
              />
            </div>
            {markers.map((marker) => {
              const isVerified = marker.checkpoint && verifiedSecs.has(marker.sec);
              return (
                <button
                  key={marker.sec}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!hasPlayableSource) return;
                    if (marker.checkpoint && !isVerified) {
                      const cp = orderedCheckpoints.find((c) => c.sec === marker.sec);
                      if (cp) {
                        seek(cp.sec);
                        openCheckpoint(cp);
                        return;
                      }
                    }
                    seek(Math.max(0, marker.sec - 3));
                  }}
                  aria-label={`Jump to ${marker.label}`}
                  className="group/marker absolute top-1/2 -translate-x-1/2 -translate-y-1/2 p-1.5"
                  style={{
                    left: `${duration > 0 ? clamp((marker.sec / duration) * 100, 0, 100) : 0}%`,
                  }}
                >
                  <span
                    className={`block h-2.5 w-2.5 rotate-45 rounded-[2px] transition-transform duration-150 group-hover/marker:scale-125 ${
                      isVerified
                        ? 'bg-code-string'
                        : marker.checkpoint
                          ? 'bg-flame'
                          : 'bg-white'
                    }`}
                  />
                  <span className="pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-md bg-white px-2 py-1 text-xs font-medium text-ink opacity-0 shadow-lg transition-[opacity,transform] duration-150 group-hover/marker:translate-y-0 group-hover/marker:opacity-100">
                    {formatTime(marker.sec)} · {marker.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="ml-auto flex items-center gap-1 sm:ml-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="rounded-lg p-1.5 transition-colors duration-150 hover:bg-white/10"
            >
              <VolumeIcon className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              aria-label="Volume"
              onChange={(e) => {
                const nextVol = Number(e.target.value);
                setVolume(nextVol);
                setMuted(nextVol === 0);
              }}
              className="hidden h-1 w-14 cursor-pointer accent-primary-400 md:block"
            />
            {captions.length > 0 && (
              <button
                type="button"
                onClick={() => setCaptionsOn((c) => !c)}
                aria-label="Captions"
                aria-pressed={captionsOn}
                className={`rounded-lg p-1.5 transition-colors duration-150 hover:bg-white/10 ${
                  captionsOn ? 'text-white' : 'text-code-muted'
                }`}
              >
                <CaptionsIcon className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={cycleRate}
              disabled={!hasPlayableSource}
              aria-label={`Playback speed ${rate}x`}
              className="rounded-lg px-2 py-1 font-mono text-xs font-semibold transition-colors duration-150 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {rate}x
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="rounded-lg p-1.5 transition-colors duration-150 hover:bg-white/10"
            >
              {isFullscreen ? (
                <MinimizeIcon className="h-4 w-4 sm:h-5 sm:w-5" />
              ) : (
                <MaximizeIcon className="h-4 w-4 sm:h-5 sm:w-5" />
              )}
            </button>
          </div>
        </div>

        {/* 6: Small interactive checkpoint indicator strip */}
        {orderedCheckpoints.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 bg-white/[0.02] px-4 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-code-punct">
              Checkpoints:
            </span>
            {orderedCheckpoints.map((cp, idx) => {
              const isDone = verifiedSecs.has(cp.sec);
              const isPassedUnanswered = !isDone && time > cp.sec + 1.2;
              return (
                <button
                  key={cp.sec}
                  type="button"
                  onClick={() => openCheckpoint(cp)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    isDone
                      ? 'bg-success/15 text-code-string ring-1 ring-code-string/30 hover:bg-success/25'
                      : isPassedUnanswered
                        ? 'bg-tip-500/15 text-tip-500 ring-1 ring-tip-500/35 hover:bg-tip-500/25'
                        : 'bg-white/5 text-code-text ring-1 ring-white/15 hover:bg-white/15'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2Icon className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <CircleDotIcon className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="font-mono">
                    #{idx + 1} · {formatTime(cp.sec)}
                  </span>
                  <span>
                    {isDone ? 'Verified' : isPassedUnanswered ? 'Needs answer' : 'Upcoming'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Optional synchronized lesson code displayed separately below video */}
      {hasCodeSnippet && video?.code && (
        <div className="pt-1">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
            Lesson code example
          </p>
          <CodeBlock code={video.code} activeLine={activeLine} copyable />
        </div>
      )}

      <CheckpointModal
        open={modalOpen}
        timeLabel={formatTime(activeQuestion?.sec ?? time)}
        checkpointNumber={activeCheckpointIdx >= 0 ? activeCheckpointIdx + 1 : undefined}
        totalCheckpoints={orderedCheckpoints.length || undefined}
        alreadyCompleted={activeQuestion ? verifiedSecs.has(activeQuestion.sec) : false}
        question={activeQuestion}
        onVerify={onVerifyCheckpoint}
        onVerified={markVerified}
        onClose={closeModal}
        onContinue={() => {
          if (activeQuestion) {
            dismissedThisPassRef.current.add(activeQuestion.sec);
          }
          modalOpenRef.current = false;
          setModalOpen(false);
          play();
        }}
      />
    </div>
  );
}
