import { useCallback, useEffect, useRef, useState } from 'react';
import { RecordingStatus, SubtitleCue } from '../types/studio';
import { splitTextIntoSubtitleCues } from '../utils/subtitleRenderer';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface UseSpeechDictationOptions {
  enabled: boolean;
  language: string;
  recordingStatus: RecordingStatus;
  getElapsedMs: () => number;
}

const MAX_WORDS_PER_LIVE_CUE = 9;
const INTERIM_COMMIT_THRESHOLD = 13;

/**
 * Uses the browser's built-in SpeechRecognition (Chrome / Chromium) for live voice dictation
 * without requiring any external API keys, automatically segmenting long continuous speech
 * into short, accurately timed 1-2 line subtitle cues.
 */
export function useSpeechDictation({
  enabled,
  language,
  recordingStatus,
  getElapsedMs,
}: UseSpeechDictationOptions) {
  const isSupported = typeof window !== 'undefined' && Boolean(getSpeechRecognitionCtor());
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [dictatedCues, setDictatedCues] = useState<SubtitleCue[]>([]);
  const [dictationError, setDictationError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldBeActiveRef = useRef(false);
  const utteranceStartMsRef = useRef<number | null>(null);
  const committedWordsByIdxRef = useRef<Map<number, number>>(new Map());
  const cuesRef = useRef<SubtitleCue[]>([]);
  const getElapsedMsRef = useRef(getElapsedMs);
  getElapsedMsRef.current = getElapsedMs;

  const appendCues = useCallback((newCues: SubtitleCue[]) => {
    if (newCues.length === 0) return;
    const next = [...cuesRef.current, ...newCues];
    cuesRef.current = next;
    setDictatedCues(next);
  }, []);

  const resetCues = useCallback(() => {
    cuesRef.current = [];
    committedWordsByIdxRef.current.clear();
    setDictatedCues([]);
    setInterimText('');
    utteranceStartMsRef.current = null;
  }, []);

  const flushInterimAsCue = useCallback(() => {
    setInterimText((prev) => {
      const cleaned = prev.trim();
      if (cleaned) {
        const endMs = Math.max(400, getElapsedMsRef.current());
        const startMs = Math.max(
          0,
          Math.min(endMs - 300, utteranceStartMsRef.current ?? endMs - 1800)
        );
        appendCues(
          splitTextIntoSubtitleCues(cleaned, startMs, endMs, MAX_WORDS_PER_LIVE_CUE, 'live')
        );
      }
      utteranceStartMsRef.current = null;
      return '';
    });
  }, [appendCues]);

  useEffect(() => {
    const Ctor = getSpeechRecognitionCtor();
    const shouldListen = enabled && recordingStatus === 'recording' && Boolean(Ctor);
    shouldBeActiveRef.current = shouldListen;

    if (!shouldListen) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (recordingStatus === 'paused' || recordingStatus === 'idle') {
        flushInterimAsCue();
      }
      committedWordsByIdxRef.current.clear();
      setIsListening(false);
      return;
    }

    setDictationError(null);
    committedWordsByIdxRef.current.clear();

    const recognition = new Ctor!();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language;

    recognition.onresult = (event) => {
      let interimBuf = '';
      const nowMs = Math.max(250, getElapsedMsRef.current());

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript?.trim() ?? '';
        if (!transcript) continue;

        const allWords = transcript.split(/\s+/).filter(Boolean);
        const alreadyCommitted = committedWordsByIdxRef.current.get(i) ?? 0;
        const remainingWords = allWords.slice(alreadyCommitted);

        if (res.isFinal) {
          if (remainingWords.length > 0) {
            const remainingText = remainingWords.join(' ');
            const approxDur = Math.max(900, remainingWords.length * 400);
            const startMs = Math.max(
              0,
              Math.min(nowMs - 250, utteranceStartMsRef.current ?? nowMs - approxDur)
            );
            appendCues(
              splitTextIntoSubtitleCues(
                remainingText,
                startMs,
                nowMs,
                MAX_WORDS_PER_LIVE_CUE,
                'live'
              )
            );
          }
          committedWordsByIdxRef.current.delete(i);
          utteranceStartMsRef.current = null;
        } else {
          if (utteranceStartMsRef.current === null) {
            utteranceStartMsRef.current = Math.max(0, nowMs - 300);
          }

          // Segment continuous long interim speech every ~9 words so cues never pile up
          let wordsCursor = remainingWords;
          let committedCount = alreadyCommitted;
          while (wordsCursor.length >= INTERIM_COMMIT_THRESHOLD) {
            const chunk = wordsCursor.slice(0, MAX_WORDS_PER_LIVE_CUE);
            const startMs = Math.max(
              0,
              Math.min(nowMs - 250, utteranceStartMsRef.current ?? nowMs - 2800)
            );
            appendCues(
              splitTextIntoSubtitleCues(
                chunk.join(' '),
                startMs,
                nowMs,
                MAX_WORDS_PER_LIVE_CUE,
                'live'
              )
            );
            committedCount += chunk.length;
            committedWordsByIdxRef.current.set(i, committedCount);
            utteranceStartMsRef.current = nowMs;
            wordsCursor = wordsCursor.slice(MAX_WORDS_PER_LIVE_CUE);
          }

          if (wordsCursor.length > 0) {
            interimBuf += (interimBuf ? ' ' : '') + wordsCursor.join(' ');
          }
        }
      }
      setInterimText(interimBuf);
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') {
        return;
      }
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setDictationError(
          'El navegador bloqueó el dictado por voz. Puedes usar Whisper local al terminar la grabación.'
        );
        shouldBeActiveRef.current = false;
      } else if (ev.error === 'network') {
        setDictationError(
          'El dictado nativo de Chrome no pudo conectar. Al finalizar podrás transcribir localmente con Whisper.'
        );
      }
    };

    recognition.onend = () => {
      committedWordsByIdxRef.current.clear();
      if (shouldBeActiveRef.current) {
        try {
          recognition.start();
        } catch {
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }

    return () => {
      shouldBeActiveRef.current = false;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setIsListening(false);
    };
  }, [enabled, language, recordingStatus, flushInterimAsCue, appendCues]);

  const getSnapshotCues = useCallback((): SubtitleCue[] => {
    const cleanedInterim = interimText.trim();
    if (!cleanedInterim) return cuesRef.current;
    const endMs = Math.max(400, getElapsedMsRef.current());
    const startMs = Math.max(
      0,
      Math.min(endMs - 300, utteranceStartMsRef.current ?? endMs - 1600)
    );
    return [
      ...cuesRef.current,
      ...splitTextIntoSubtitleCues(
        cleanedInterim,
        startMs,
        endMs,
        MAX_WORDS_PER_LIVE_CUE,
        'live'
      ),
    ];
  }, [interimText]);

  return {
    isSupported,
    isListening,
    interimText,
    dictatedCues,
    dictationError,
    resetCues,
    getSnapshotCues,
  };
}
