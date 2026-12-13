import { useCallback, useEffect, useRef, useState } from 'react';
import { RecordingStatus, SubtitleCue } from '../types/studio';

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

/**
 * Uses the browser's built-in SpeechRecognition (Chrome / Chromium) for live voice dictation
 * without requiring any external API keys.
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
  const cuesRef = useRef<SubtitleCue[]>([]);
  const getElapsedMsRef = useRef(getElapsedMs);
  getElapsedMsRef.current = getElapsedMs;

  const resetCues = useCallback(() => {
    cuesRef.current = [];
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
        const cue: SubtitleCue = {
          id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          startMs,
          endMs,
          text: cleaned,
        };
        const next = [...cuesRef.current, cue];
        cuesRef.current = next;
        setDictatedCues(next);
      }
      utteranceStartMsRef.current = null;
      return '';
    });
  }, []);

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
      setIsListening(false);
      return;
    }

    setDictationError(null);
    const recognition = new Ctor!();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language;

    recognition.onresult = (event) => {
      let interimBuf = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript?.trim() ?? '';
        if (!transcript) continue;

        if (res.isFinal) {
          const endMs = Math.max(300, getElapsedMsRef.current());
          const approxWordDuration = Math.max(900, transcript.split(/\s+/).length * 420);
          const startMs = Math.max(
            0,
            Math.min(endMs - 250, utteranceStartMsRef.current ?? endMs - approxWordDuration)
          );
          const cue: SubtitleCue = {
            id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            startMs,
            endMs,
            text: transcript,
          };
          const next = [...cuesRef.current, cue];
          cuesRef.current = next;
          setDictatedCues(next);
          utteranceStartMsRef.current = null;
        } else {
          if (utteranceStartMsRef.current === null) {
            utteranceStartMsRef.current = Math.max(0, getElapsedMsRef.current());
          }
          interimBuf += (interimBuf ? ' ' : '') + transcript;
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
  }, [enabled, language, recordingStatus, flushInterimAsCue]);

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
      {
        id: `cue-${Date.now()}-final`,
        startMs,
        endMs,
        text: cleanedInterim,
      },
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
