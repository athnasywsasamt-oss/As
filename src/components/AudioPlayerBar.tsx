import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  GraduationCap,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import { AudioTrackItem, PlaybackSpeed } from '../types';
import { audioApi } from '../services/api';

interface AudioPlayerBarProps {
  tracks: AudioTrackItem[];
  activeIndex: number;
  speed: PlaybackSpeed;
  playSignal: number;
  onChangeIndex: (index: number) => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onClose: () => void;
  onAskVoiceQuestion: () => void;
  onTestInRecall: () => void;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [1, 1.25, 1.5, 2];

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  tracks,
  activeIndex,
  speed,
  playSignal,
  onChangeIndex,
  onChangeSpeed,
  onClose,
  onAskVoiceQuestion,
  onTestInRecall,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [progressPct, setProgressPct] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const loadedTrackIdRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);

  const currentTrack = tracks[activeIndex] || tracks[0];

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const loadAndPlayTrack = async (track: AudioTrackItem) => {
    const reqId = ++requestIdRef.current;
    setAudioError('');
    setProgressPct(0);

    if (audioRef.current) {
      audioRef.current.pause();
    }

    let dataUrl = audioCacheRef.current.get(track.id);
    if (!dataUrl) {
      setIsLoadingAudio(true);
      try {
        const data = await audioApi.tts({
          text: track.text,
          voiceName: 'Kore',
        });
        if (!data.audioBase64) {
          throw new Error('No audio returned from speech engine.');
        }
        dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        if (audioCacheRef.current.size >= 24) {
          const oldestKey = audioCacheRef.current.keys().next().value;
          if (oldestKey) audioCacheRef.current.delete(oldestKey);
        }
        audioCacheRef.current.set(track.id, dataUrl);
      } catch (err) {
        if (reqId === requestIdRef.current) {
          setIsLoadingAudio(false);
          setIsPlaying(false);
          setAudioError(err instanceof Error ? err.message : 'Unable to generate audio.');
        }
        return;
      }
    }

    if (reqId !== requestIdRef.current) return;
    setIsLoadingAudio(false);

    const audio = new Audio(dataUrl);
    audio.playbackRate = speed;
    audioRef.current = audio;
    loadedTrackIdRef.current = track.id;

    audio.ontimeupdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setProgressPct(Math.round((audio.currentTime / audio.duration) * 100));
      }
    };

    audio.onended = () => {
      setProgressPct(100);
      setIsPlaying(false);
      if (activeIndex < tracks.length - 1) {
        onChangeIndex(activeIndex + 1);
      }
    };

    audio.onerror = () => {
      setIsPlaying(false);
      setAudioError('Audio playback failed.');
    };

    try {
      await audio.play();
      if (reqId === requestIdRef.current) {
        setIsPlaying(true);
      }
    } catch {
      if (reqId === requestIdRef.current) {
        setIsPlaying(false);
        setAudioError('Press Play to start audio playback.');
      }
    }
  };

  useEffect(() => {
    if (!currentTrack) return;
    void loadAndPlayTrack(currentTrack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, playSignal]);

  if (!currentTrack) return null;

  const togglePlayPause = async () => {
    if (isLoadingAudio) return;
    const audio = audioRef.current;
    if (!audio || loadedTrackIdRef.current !== currentTrack.id) {
      await loadAndPlayTrack(currentTrack);
      return;
    }
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        audio.playbackRate = speed;
        await audio.play();
        setIsPlaying(true);
      } catch {
        setAudioError('Unable to resume playback.');
      }
    }
  };

  const handleClose = () => {
    requestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsPlaying(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-sm"
      role="region"
      aria-label="Audio learning playback bar"
    >
      {/* Slim Progress Indicator */}
      <div className="h-0.5 w-full bg-slate-100">
        <div
          className="h-full bg-teal-700 transition-[width] duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Track Info */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 sm:flex">
            <Volume2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <span className="truncate">{currentTrack.title}</span>
              <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
                {activeIndex + 1}/{tracks.length}
              </span>
            </div>
            <div className="truncate text-[11px] text-slate-500">
              {audioError ? (
                <span className="text-red-700">{audioError}</span>
              ) : (
                currentTrack.subtitle
              )}
            </div>
          </div>
        </div>

        {/* Transport & Speed Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => onChangeIndex(activeIndex - 1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            aria-label="Previous section"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void togglePlayPause()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
          >
            {isLoadingAudio ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Synthesizing</span>
              </>
            ) : isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={activeIndex >= tracks.length - 1}
            onClick={() => onChangeIndex(activeIndex + 1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            aria-label="Next section"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>

          <div className="ml-1 flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => onChangeSpeed(opt)}
                className={`rounded px-1.5 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors ${
                  speed === opt
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt}x
              </button>
            ))}
          </div>
        </div>

        {/* Active Learning Switchers + Close */}
        <div className="hidden items-center gap-2 md:flex">
          <button
            type="button"
            onClick={onAskVoiceQuestion}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-800 whitespace-nowrap"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            <span>Ask Tutor</span>
          </button>
          <button
            type="button"
            onClick={onTestInRecall}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-800 whitespace-nowrap"
          >
            <Brain className="h-3.5 w-3.5" />
            <span>Test in Recall</span>
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close audio player"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 md:hidden"
          aria-label="Close audio player"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
