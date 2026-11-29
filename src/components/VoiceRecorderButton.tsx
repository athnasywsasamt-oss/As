
import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Pause, Play, RotateCcw, Square } from 'lucide-react';
import { audioApi } from '../services/api';
import { Capacitor } from '@capacitor/core';
import { CapacitorAudioRecorder } from '@capgo/capacitor-audio-recorder';
import { Filesystem } from '@capacitor/filesystem';

interface VoiceRecorderButtonProps {
  onTranscribed: (text: string) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
  allowPause?: boolean;
}

type StopReason = 'rotate' | 'pause' | 'finish' | 'discard';

function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new Blob([bytes], { type: mimeType });
}

function getPreferredMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';

  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];

  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }

  return 'audio/webm';
}

function createVoiceMediaRecorder(stream: MediaStream, mimeType: string): MediaRecorder {
  try {
    return new MediaRecorder(stream, {
      mimeType,
      audioBitsPerSecond: 24000,
    });
  } catch {
    try {
      return new MediaRecorder(stream, { mimeType });
    } catch {
      return new MediaRecorder(stream);
    }
  }
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VoiceRecorderButton: React.FC<VoiceRecorderButtonProps> = ({
  onTranscribed,
  onError,
  disabled = false,
  label = 'Speak',
  compact = false,
  allowPause = false,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [readySegments, setReadySegments] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mimeTypeRef = useRef('audio/webm');
  const timerRef = useRef<number | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const silenceTicksRef = useRef(0);
  const segmentStartTimeRef = useRef(0);
  const isRotatingRef = useRef(false);
  const stopReasonMapRef = useRef<WeakMap<MediaRecorder, StopReason>>(new WeakMap());
  const segmentPromisesRef = useRef<Promise<string>[]>([]);
  const sessionTokenRef = useRef(0);
  const isPausedRef = useRef(false);
  const nativeRecordingRef = useRef(false);
  const nativeBusyRef = useRef(false);

  const cleanupStream = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }

    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    mediaRecorderRef.current = null;
    isPausedRef.current = false;
    isRotatingRef.current = false;
    nativeRecordingRef.current = false;
  };

  const transcribeSegmentBlob = async (
    blob: Blob,
    mimeType: string,
    token: number,
  ): Promise<string> => {
    if (blob.size < 350 || token !== sessionTokenRef.current) return '';

    const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim();
    const data = await audioApi.transcribe(blob, cleanMime);

    if (token !== sessionTokenRef.current) return '';

    const text = (data.text || '').trim();

    if (text) {
      setReadySegments((prev) => prev + 1);
    }

    return text;
  };

  const stopNativeRecording = async (discard = false) => {
    if (nativeBusyRef.current) return;

    const token = sessionTokenRef.current;

    if (discard) {
      sessionTokenRef.current += 1;
      nativeBusyRef.current = true;

      try {
        await CapacitorAudioRecorder.cancelRecording();
      } catch {
        // Ignore cancellation errors.
      } finally {
        cleanupStream();
        nativeBusyRef.current = false;
        setIsRecording(false);
        setIsPaused(false);
        setIsTranscribing(false);
        setElapsedSeconds(0);
        setReadySegments(0);
      }

      return;
    }

    if (!nativeRecordingRef.current) return;

    nativeBusyRef.current = true;
    nativeRecordingRef.current = false;

    setIsRecording(false);
    setIsPaused(false);
    setIsTranscribing(true);

    try {
      let uri = '';

      try {
        const result = await CapacitorAudioRecorder.stopRecording();
        uri = result.uri || '';
      } catch (err) {
        const data = (err as { data?: { uri?: string } })?.data;
        uri = data?.uri || '';

        if (!uri) throw err;
      }

      cleanupStream();

      if (!uri) {
        throw new Error('Android recorder did not return an audio file.');
      }

      const file = await Filesystem.readFile({ path: uri });

      if (typeof file.data !== 'string' || !file.data) {
        throw new Error('Could not read the recorded audio file.');
      }

      const blob = base64ToBlob(file.data, 'audio/mp4');

      if (blob.size < 350) {
        throw new Error(`Recorded audio is too small: ${blob.size} bytes.`);
      }

      const result = await audioApi.transcribe(blob, 'audio/mp4');

      if (token !== sessionTokenRef.current) return;

      const text = (result.text || '').trim();

      if (!text) {
        onError?.('No clear speech detected in the recording.');
        return;
      }

      setReadySegments(1);
      onTranscribed(text);
    } catch (err) {
      if (token === sessionTokenRef.current) {
        const error = err instanceof Error ? err : new Error(String(err));
        onError?.(`Native audio error: ${error.message}`);
      }
    } finally {
      cleanupStream();
      nativeBusyRef.current = false;

      if (token === sessionTokenRef.current) {
        setIsTranscribing(false);
        setIsRecording(false);
        setIsPaused(false);
        setElapsedSeconds(0);
      }
    }
  };

  const finalizeSession = async (token: number) => {
    cleanupStream();
    setIsRecording(false);
    setIsPaused(false);
    setElapsedSeconds(0);
    setIsTranscribing(true);

    try {
      const results = await Promise.all(segmentPromisesRef.current);

      if (token !== sessionTokenRef.current) return;

      const joined = results
        .map((s) => s.trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!joined) {
        onError?.('No clear speech detected in the recording.');
        return;
      }

      onTranscribed(joined);
    } catch (err) {
      if (token === sessionTokenRef.current) {
        onError?.(
          err instanceof Error
            ? err.message
            : 'Unable to transcribe spoken audio right now.',
        );
      }
    } finally {
      if (token === sessionTokenRef.current) {
        segmentPromisesRef.current = [];
        setReadySegments(0);
        setIsTranscribing(false);
      }
    }
  };

  const startSegmentRecorder = (
    stream: MediaStream,
    mimeType: string,
    token: number,
  ) => {
    const recorder = createVoiceMediaRecorder(stream, mimeType);
    const localChunks: Blob[] = [];

    segmentStartTimeRef.current = Date.now();
    silenceTicksRef.current = 0;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        localChunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const reason = stopReasonMapRef.current.get(recorder) || 'finish';
      const finalMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
      const segmentBlob = new Blob(localChunks, { type: finalMime });

      if (reason === 'discard' || token !== sessionTokenRef.current) {
        if (reason === 'discard') {
          cleanupStream();
          setIsRecording(false);
          setIsPaused(false);
          setElapsedSeconds(0);
          setReadySegments(0);
          segmentPromisesRef.current = [];
        }
        return;
      }

      if (segmentBlob.size >= 350) {
        const p = transcribeSegmentBlob(segmentBlob, finalMime, token);
        segmentPromisesRef.current.push(p);
      }

      if (reason === 'rotate') {
        isRotatingRef.current = false;

        if (
          !mediaRecorderRef.current &&
          streamRef.current &&
          !isPausedRef.current &&
          token === sessionTokenRef.current
        ) {
          startSegmentRecorder(streamRef.current, mimeTypeRef.current, token);
        }
      } else if (reason === 'pause') {
        mediaRecorderRef.current = null;
      } else if (reason === 'finish') {
        void finalizeSession(token);
      }
    };

    mediaRecorderRef.current = recorder;
    recorder.start(250);
  };

  const rotateActiveSegment = () => {
    const active = mediaRecorderRef.current;
    const stream = streamRef.current;
    const token = sessionTokenRef.current;

    if (
      !active ||
      active.state !== 'recording' ||
      !stream ||
      isPausedRef.current ||
      isRotatingRef.current
    ) {
      return;
    }

    isRotatingRef.current = true;
    stopReasonMapRef.current.set(active, 'rotate');

    let overlapped = false;

    try {
      startSegmentRecorder(stream, mimeTypeRef.current, token);
      overlapped = true;
    } catch {
      mediaRecorderRef.current = null;
    }

    try {
      active.stop();
    } catch {
      isRotatingRef.current = false;

      if (!overlapped && streamRef.current) {
        startSegmentRecorder(streamRef.current, mimeTypeRef.current, token);
      }
    }
  };

  const stopRecording = (discard = false) => {
    if (nativeRecordingRef.current) {
      void stopNativeRecording(discard);
      return;
    }

    const token = sessionTokenRef.current;
    const active = mediaRecorderRef.current;

    if (discard) {
      sessionTokenRef.current += 1;

      if (active && active.state !== 'inactive') {
        stopReasonMapRef.current.set(active, 'discard');

        try {
          active.stop();
        } catch {
          // Ignore.
        }
      }

      cleanupStream();
      segmentPromisesRef.current = [];
      setIsRecording(false);
      setIsPaused(false);
      setElapsedSeconds(0);
      setReadySegments(0);
      return;
    }

    if (active && active.state !== 'inactive') {
      stopReasonMapRef.current.set(active, 'finish');
      setIsRecording(false);
      setIsPaused(false);
      active.stop();
      return;
    }

    void finalizeSession(token);
  };

  const togglePause = () => {
    if (nativeRecordingRef.current) {
      void (async () => {
        try {
          if (!isPausedRef.current) {
            await CapacitorAudioRecorder.pauseRecording();
            isPausedRef.current = true;
            setIsPaused(true);
          } else {
            await CapacitorAudioRecorder.resumeRecording();
            isPausedRef.current = false;
            setIsPaused(false);
          }
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          onError?.(`Native pause error: ${error.message}`);
        }
      })();

      return;
    }

    const token = sessionTokenRef.current;
    const active = mediaRecorderRef.current;

    if (!isPausedRef.current) {
      isPausedRef.current = true;
      setIsPaused(true);

      if (active && active.state === 'recording') {
        stopReasonMapRef.current.set(active, 'pause');
        active.stop();
      }
    } else if (streamRef.current) {
      isPausedRef.current = false;
      setIsPaused(false);
      startSegmentRecorder(streamRef.current, mimeTypeRef.current, token);
    }
  };

  const startRecording = async () => {
    if (disabled || isTranscribing || nativeBusyRef.current) return;

    if (isNativeAndroid()) {
      try {
        const permission = await CapacitorAudioRecorder.requestPermissions();

        if (permission.recordAudio !== 'granted') {
          throw new Error('Microphone permission was not granted.');
        }

        segmentPromisesRef.current = [];
        setReadySegments(0);
        setElapsedSeconds(0);
        setIsPaused(false);
        isPausedRef.current = false;

        await CapacitorAudioRecorder.startRecording({
          sampleRate: 44100,
          bitRate: 64000,
        });

        ++sessionTokenRef.current;
        nativeRecordingRef.current = true;

        setIsRecording(true);

        timerRef.current = window.setInterval(() => {
          if (!isPausedRef.current) {
            setElapsedSeconds((prev) => prev + 1);
          }
        }, 1000);
      } catch (err) {
        cleanupStream();
        setIsRecording(false);

        const error = err instanceof Error ? err : new Error(String(err));
        onError?.(`Native microphone error: ${error.message}`);
      }

      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError?.('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const token = ++sessionTokenRef.current;
      const mimeType = getPreferredMimeType();

      streamRef.current = stream;
      mimeTypeRef.current = mimeType;
      segmentPromisesRef.current = [];
      isPausedRef.current = false;
      isRotatingRef.current = false;

      setReadySegments(0);
      setElapsedSeconds(0);
      setIsPaused(false);
      setIsRecording(true);

      startSegmentRecorder(stream, mimeType, token);

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as {
            webkitAudioContext: typeof AudioContext;
          }).webkitAudioContext;

        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();

          analyser.fftSize = 256;
          source.connect(analyser);

          audioCtxRef.current = ctx;
          analyserRef.current = analyser;

          const pcmBuf = new Uint8Array(analyser.fftSize);

          vadTimerRef.current = window.setInterval(() => {
            if (
              isPausedRef.current ||
              !mediaRecorderRef.current ||
              mediaRecorderRef.current.state !== 'recording'
            ) {
              return;
            }

            const segAgeMs = Date.now() - segmentStartTimeRef.current;
            if (segAgeMs < 11000) return;

            analyser.getByteTimeDomainData(pcmBuf);

            let sumSq = 0;

            for (let i = 0; i < pcmBuf.length; i++) {
              const norm = (pcmBuf[i] - 128) / 128;
              sumSq += norm * norm;
            }

            const rms = Math.sqrt(sumSq / pcmBuf.length);

            if (rms < 0.016) {
              silenceTicksRef.current += 1;
            } else {
              silenceTicksRef.current = 0;
            }

            if (silenceTicksRef.current >= 3 || segAgeMs >= 24000) {
              rotateActiveSegment();
            }
          }, 150);
        }
      } catch {
        // Fall back to timer-only segmentation.
      }

      timerRef.current = window.setInterval(() => {
        if (!isPausedRef.current) {
          setElapsedSeconds((prev) => prev + 1);

          const segAgeMs = Date.now() - segmentStartTimeRef.current;

          if (!analyserRef.current && segAgeMs >= 20000) {
            rotateActiveSegment();
          }
        }
      }, 1000);
    } catch (err) {
      cleanupStream();
      setIsRecording(false);

      const error = err instanceof Error ? err : new Error(String(err));
      onError?.(`Microphone error: ${error.name}: ${error.message}`);
    }
  };

  useEffect(() => {
    return () => {
      sessionTokenRef.current += 1;

      if (nativeRecordingRef.current) {
        void CapacitorAudioRecorder.cancelRecording().catch(() => {});
      }

      cleanupStream();
    };
  }, []);

  if (isRecording) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5 shrink-0">
        {allowPause && (
          <button
            type="button"
            onClick={togglePause}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 font-medium text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap ${
              compact ? 'h-9 px-2.5 text-xs' : 'h-11 px-3 text-xs'
            }`}
            title={isPaused ? 'Resume recording' : 'Pause recording'}
          >
            {isPaused ? (
              <Play className="h-3.5 w-3.5" />
            ) : (
              <Pause className="h-3.5 w-3.5" />
            )}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => stopRecording(false)}
          className={`inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 font-medium text-red-800 transition-colors hover:bg-red-100 whitespace-nowrap ${
            compact ? 'h-9 px-3 text-xs' : 'h-11 px-3.5 text-xs'
          }`}
          aria-label="Finish speaking turn"
        >
          <Square className="h-3.5 w-3.5 fill-red-700 text-red-700" />
          <span>{isPaused ? 'Finish' : 'Done'}</span>
          <span className="font-mono tabular-nums text-red-900">
            {formatDuration(elapsedSeconds)}
          </span>
          {readySegments > 0 && (
            <span className="font-mono text-[10px] text-teal-800 tabular-nums">
              · {readySegments} ready
            </span>
          )}
        </button>

        {allowPause && (
          <button
            type="button"
            onClick={() => stopRecording(true)}
            className={`inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 ${
              compact ? 'h-9 w-9' : 'h-11 w-11'
            }`}
            title="Discard & repeat recording"
            aria-label="Discard recording"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || isTranscribing}
      onClick={() => void startRecording()}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700 transition-colors hover:border-teal-600 hover:text-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0 ${
        compact ? 'h-9 px-3 text-xs' : 'h-11 px-3.5 text-xs'
      }`}
      title="Record spoken medical response"
    >
      {isTranscribing ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />
          <span>Transcribing...</span>
        </>
      ) : (
        <>
          <Mic className="h-3.5 w-3.5 text-teal-700" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
};
