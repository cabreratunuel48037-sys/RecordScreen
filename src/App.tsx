import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ExternalLink, X } from 'lucide-react';
import { ExportModal } from './components/ExportModal';
import { InspectorPanel } from './components/InspectorPanel';
import { LibraryView } from './components/LibraryView';
import { ShortcutsModal } from './components/ShortcutsModal';
import { StudioStage } from './components/StudioStage';
import { TopBar } from './components/TopBar';
import { TransportBar } from './components/TransportBar';
import { useAudioMixer } from './hooks/useAudioMixer';
import { useMediaDevices } from './hooks/useMediaDevices';
import { useSpeechDictation } from './hooks/useSpeechDictation';
import {
  AudioConfig,
  BitratePreset,
  CameraOverlayConfig,
  CaptureMode,
  CropArea,
  OutputConfig,
  RecordedClip,
  RecordingStatus,
  SubtitleCue,
  SubtitleStyleConfig,
  WorkspaceTab,
} from './types/studio';
import { DEFAULT_SUBTITLE_STYLE } from './utils/subtitleRenderer';
import { selectBestRecordingMimeType } from './utils/videoExporter';

const BITRATE_MAP: Record<BitratePreset, number> = {
  standard: 4_000_000,
  high: 8_000_000,
  studio: 14_000_000,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [captureMode, setCaptureMode] = useState<CaptureMode>('monitor');
  const [isEditingCrop, setIsEditingCrop] = useState(false);
  const [cropArea, setCropArea] = useState<CropArea>({
    x: 0.1,
    y: 0.1,
    width: 0.8,
    height: 0.8,
  });

  const [cameraConfig, setCameraConfig] = useState<CameraOverlayConfig>({
    enabled: false,
    deviceId: '',
    x: 0.75,
    y: 0.62,
    width: 0.21,
    height: 0.3733,
    opacity: 1,
    mirror: true,
    maskShape: 'circle',
    cornerRadius: 16,
    polygonSides: 6,
    polygonRotation: -90,
    polygonStarInset: 0,
    polygonCornerSmooth: 0.08,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  });

  const [audioConfig, setAudioConfig] = useState<AudioConfig>({
    micEnabled: false,
    micDeviceId: '',
    micVolume: 1,
    systemAudioEnabled: true,
    systemVolume: 1,
  });

  const [outputConfig, setOutputConfig] = useState<OutputConfig>({
    resolution: '1080p',
    fps: 30,
    bitrate: 'high',
    countdownSeconds: 3,
    canvasBackdrop: '#0E121A',
    preferredContainer: 'webm',
  });

  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyleConfig>(
    DEFAULT_SUBTITLE_STYLE
  );

  const [displayStream, setDisplayStream] = useState<MediaStream | null>(null);
  const [screenSourceLabel, setScreenSourceLabel] = useState('');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);

  const [screenDimensions, setScreenDimensions] = useState({ width: 1920, height: 1080 });
  const [canvasDimensions, setCanvasDimensions] = useState({ width: 1920, height: 1080 });

  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [countdownValue, setCountdownValue] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  const [clips, setClips] = useState<RecordedClip[]>([]);
  const [exportClip, setExportClip] = useState<RecordedClip | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const [displayCaptureError, setDisplayCaptureError] = useState<{
    message: string;
    isIframePolicy: boolean;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const accumulatedMsRef = useRef(0);
  const segmentStartRef = useRef(0);
  const countdownTimerRef = useRef<number | null>(null);
  const recordingCanvasSizeRef = useRef({ width: 1920, height: 1080 });
  const recordingHasAudioRef = useRef(false);

  const {
    cameras,
    microphones,
    permissionError,
    refreshDevices,
    requestPermissions,
  } = useMediaDevices();

  const { micLevel, systemLevel, hasSystemAudioTrack, getMixedAudioTracks } =
    useAudioMixer(audioConfig, micStream, displayStream);

  const recordingStatusRef = useRef<RecordingStatus>(recordingStatus);
  recordingStatusRef.current = recordingStatus;

  const subtitleStyleRef = useRef<SubtitleStyleConfig>(subtitleStyle);
  subtitleStyleRef.current = subtitleStyle;

  const getCurrentRecordingElapsedMs = useCallback(() => {
    if (recordingStatusRef.current === 'recording') {
      return accumulatedMsRef.current + (performance.now() - segmentStartRef.current);
    }
    return accumulatedMsRef.current;
  }, []);

  const {
    isSupported: speechSupported,
    isListening: isDictating,
    interimText: liveInterimText,
    dictatedCues: liveDictatedCues,
    dictationError,
    resetCues: resetDictatedCues,
    getSnapshotCues,
  } = useSpeechDictation({
    enabled: subtitleStyle.dictationEnabled,
    language: subtitleStyle.language,
    recordingStatus,
    getElapsedMs: getCurrentRecordingElapsedMs,
  });

  const getSnapshotCuesRef = useRef(getSnapshotCues);
  getSnapshotCuesRef.current = getSnapshotCues;

  // Sync camera stream with cameraConfig
  useEffect(() => {
    let cancelled = false;
    let activeStream: MediaStream | null = null;

    if (!cameraConfig.enabled) {
      setCameraStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return null;
      });
      return;
    }

    (async () => {
      try {
        const constraints: MediaStreamConstraints = {
          video: cameraConfig.deviceId
            ? {
                deviceId: { exact: cameraConfig.deviceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
            : { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        activeStream = stream;
        setCameraStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });
        refreshDevices();
      } catch {
        if (!cancelled) {
          setAppError(
            'No se pudo iniciar la cámara seleccionada. Verifica los permisos del navegador.'
          );
          setCameraConfig((prev) => ({ ...prev, enabled: false }));
        }
      }
    })();

    return () => {
      cancelled = true;
      activeStream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraConfig.enabled, cameraConfig.deviceId, refreshDevices]);

  // Sync microphone stream with audioConfig
  useEffect(() => {
    let cancelled = false;
    let activeStream: MediaStream | null = null;

    if (!audioConfig.micEnabled) {
      setMicStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return null;
      });
      return;
    }

    (async () => {
      try {
        const constraints: MediaStreamConstraints = {
          audio: audioConfig.micDeviceId
            ? {
                deviceId: { exact: audioConfig.micDeviceId },
                echoCancellation: true,
                noiseSuppression: true,
              }
            : { echoCancellation: true, noiseSuppression: true },
          video: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        activeStream = stream;
        setMicStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });
        refreshDevices();
      } catch {
        if (!cancelled) {
          setAppError(
            'No se pudo acceder al micrófono. Comprueba los permisos de audio.'
          );
          setAudioConfig((prev) => ({ ...prev, micEnabled: false }));
        }
      }
    })();

    return () => {
      cancelled = true;
      activeStream?.getTracks().forEach((t) => t.stop());
    };
  }, [audioConfig.micEnabled, audioConfig.micDeviceId, refreshDevices]);

  // Bind displayStream to hidden <video>
  useEffect(() => {
    const vid = screenVideoRef.current;
    if (!vid) return;
    if (displayStream) {
      vid.srcObject = displayStream;
      vid.play().catch(() => undefined);
    } else {
      vid.srcObject = null;
    }
  }, [displayStream]);

  // Bind cameraStream to hidden <video>
  useEffect(() => {
    const vid = cameraVideoRef.current;
    if (!vid) return;
    if (cameraStream) {
      vid.srcObject = cameraStream;
      vid.play().catch(() => undefined);
    } else {
      vid.srcObject = null;
    }
  }, [cameraStream]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      displayStream?.getTracks().forEach((t) => t.stop());
      cameraStream?.getTracks().forEach((t) => t.stop());
      micStream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live timer ticker
  useEffect(() => {
    if (recordingStatus !== 'recording') return;
    const id = window.setInterval(() => {
      setElapsedMs(accumulatedMsRef.current + (performance.now() - segmentStartRef.current));
    }, 100);
    return () => window.clearInterval(id);
  }, [recordingStatus]);

  const stopRecording = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      if (recorder.state === 'recording') {
        accumulatedMsRef.current += performance.now() - segmentStartRef.current;
      }
      recorder.stop();
    } else {
      setRecordingStatus('idle');
    }
  }, []);

  const stopScreenShare = useCallback(() => {
    setDisplayStream((prev) => {
      prev?.getTracks().forEach((t) => t.stop());
      return null;
    });
    setScreenSourceLabel('');
    setIsEditingCrop(false);
  }, []);

  const startScreenShare = useCallback(
    async (modeOverride?: CaptureMode): Promise<MediaStream | null> => {
      setAppError(null);
      setDisplayCaptureError(null);
      const targetMode = modeOverride ?? captureMode;

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        const msg =
          'Tu navegador o este contexto no expone la API de captura de pantalla (getDisplayMedia). Abre el estudio en una pestaña directa.';
        setDisplayCaptureError({ message: msg, isIframePolicy: true });
        setAppError(msg);
        return null;
      }

      const startedAt = performance.now();

      const requestWithFallback = async (): Promise<MediaStream> => {
        const videoWithHint: MediaTrackConstraints & { displaySurface?: string } = {
          frameRate: { ideal: outputConfig.fps },
        };
        if (targetMode === 'monitor') {
          videoWithHint.displaySurface = 'monitor';
        } else if (targetMode === 'window') {
          videoWithHint.displaySurface = 'window';
        }

        try {
          return await navigator.mediaDevices.getDisplayMedia({
            video: videoWithHint,
            audio: audioConfig.systemAudioEnabled,
          });
        } catch (firstErr) {
          // Retry with simple constraints if browser rejects displaySurface/frameRate hints
          if (
            firstErr instanceof DOMException &&
            (firstErr.name === 'OverconstrainedError' || firstErr.name === 'TypeError')
          ) {
            return await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: audioConfig.systemAudioEnabled,
            });
          }
          // Retry without audio if system audio capture fails on this OS/surface
          if (
            audioConfig.systemAudioEnabled &&
            firstErr instanceof DOMException &&
            (firstErr.name === 'NotSupportedError' || firstErr.name === 'AbortError')
          ) {
            return await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: false,
            });
          }
          throw firstErr;
        }
      };

      try {
        const stream = await requestWithFallback();

        setDisplayStream((prev) => {
          prev?.getTracks().forEach((t) => t.stop());
          return stream;
        });

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          setScreenSourceLabel(videoTrack.label || '');
          const settings = videoTrack.getSettings();
          if (settings.width && settings.height) {
            setScreenDimensions({ width: settings.width, height: settings.height });
          }

          videoTrack.onended = () => {
            setDisplayStream(null);
            setScreenSourceLabel('');
            if (
              mediaRecorderRef.current &&
              mediaRecorderRef.current.state !== 'inactive'
            ) {
              stopRecording();
            }
          };
        }

        if (targetMode === 'area') {
          setIsEditingCrop(true);
        } else {
          setIsEditingCrop(false);
        }

        return stream;
      } catch (err) {
        const elapsed = performance.now() - startedAt;
        const errName = err instanceof DOMException ? err.name : '';
        const errMsg = err instanceof Error ? err.message : '';
        const isPolicyError =
          /permissions?\s*policy|disallowed|feature\s*policy|iframe|display-capture/i.test(
            errMsg
          ) ||
          (errName === 'NotAllowedError' && elapsed < 220);

        if (isPolicyError) {
          const inIframe = window.self !== window.top;
          const message = inIframe
            ? 'Este visor integrado (iframe) restringe la captura de pantalla por política de permisos del navegador. Abre Kroma Studio en una pestaña nueva para elegir pantalla, ventana o área.'
            : 'El navegador bloqueó el selector de pantalla de forma inmediata. Verifica los permisos de captura de pantalla del sistema y del navegador.';
          setDisplayCaptureError({ message, isIframePolicy: inIframe });
          setAppError(message);
          return null;
        }

        if (errName === 'NotAllowedError') {
          // Genuine user cancellation in native browser picker
          return null;
        }

        const genericMsg = errMsg
          ? `No se pudo iniciar la captura de pantalla (${errMsg}).`
          : 'No se pudo capturar la pantalla seleccionada.';
        setDisplayCaptureError({ message: genericMsg, isIframePolicy: false });
        setAppError(genericMsg);
        return null;
      }
    },
    [captureMode, outputConfig.fps, audioConfig.systemAudioEnabled, stopRecording]
  );

  const beginMediaRecorder = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      setAppError('El lienzo de grabación no está listo.');
      setRecordingStatus('idle');
      return;
    }

    setIsEditingCrop(false);
    const canvasStream = canvas.captureStream(outputConfig.fps);
    const audioTracks = getMixedAudioTracks();
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    const mimeType = selectBestRecordingMimeType(outputConfig.preferredContainer);
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: BITRATE_MAP[outputConfig.bitrate],
    };
    if (mimeType) {
      options.mimeType = mimeType;
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combinedStream, options);
    } catch {
      recorder = new MediaRecorder(combinedStream);
    }

    chunksRef.current = [];
    accumulatedMsRef.current = 0;
    segmentStartRef.current = performance.now();
    setElapsedMs(0);
    resetDictatedCues();
    recordingCanvasSizeRef.current = { ...canvasDimensions };
    recordingHasAudioRef.current = audioTracks.length > 0;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      canvasStream.getTracks().forEach((t) => t.stop());
      const finalType = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type: finalType });
      const durationMs = Math.max(200, accumulatedMsRef.current);
      const now = new Date();
      const timeTag = now.toTimeString().slice(0, 5).replace(':', '-');
      const capturedSubtitles = getSnapshotCuesRef.current();

      const clip: RecordedClip = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: `Grabación ${timeTag}`,
        blob,
        url: URL.createObjectURL(blob),
        mimeType: finalType,
        durationMs,
        width: recordingCanvasSizeRef.current.width,
        height: recordingCanvasSizeRef.current.height,
        createdAt: Date.now(),
        hasAudio: recordingHasAudioRef.current,
        sizeBytes: blob.size,
        subtitles: capturedSubtitles,
        subtitleStyle: { ...subtitleStyleRef.current },
      };

      setClips((prev) => [clip, ...prev]);
      setExportClip(clip);
      setRecordingStatus('idle');
      setElapsedMs(0);
      mediaRecorderRef.current = null;
    };

    mediaRecorderRef.current = recorder;
    recorder.start(500);
    setRecordingStatus('recording');
  }, [
    outputConfig.fps,
    outputConfig.bitrate,
    outputConfig.preferredContainer,
    getMixedAudioTracks,
    canvasDimensions,
    resetDictatedCues,
  ]);

  const startRecordingFlow = useCallback(async () => {
    setAppError(null);
    if (!displayStream) {
      const stream = await startScreenShare();
      if (!stream) return;
      await new Promise((r) => setTimeout(r, 250));
    }

    setIsEditingCrop(false);

    if (outputConfig.countdownSeconds === 0) {
      beginMediaRecorder();
      return;
    }

    setRecordingStatus('countdown');
    let remaining = outputConfig.countdownSeconds;
    setCountdownValue(remaining);

    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        beginMediaRecorder();
      } else {
        setCountdownValue(remaining);
      }
    }, 1000);
  }, [displayStream, startScreenShare, outputConfig.countdownSeconds, beginMediaRecorder]);

  const cancelCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setRecordingStatus('idle');
  }, []);

  const pauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === 'recording') {
      accumulatedMsRef.current += performance.now() - segmentStartRef.current;
      recorder.pause();
      setElapsedMs(accumulatedMsRef.current);
      setRecordingStatus('paused');
    }
  }, []);

  const resumeRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === 'paused') {
      segmentStartRef.current = performance.now();
      recorder.resume();
      setRecordingStatus('recording');
    }
  }, []);

  const handleSelectCaptureMode = useCallback(
    (mode: CaptureMode, openPicker = false) => {
      setCaptureMode(mode);
      if (mode === 'area') {
        if (displayStream) {
          setIsEditingCrop(true);
          return;
        }
        if (openPicker) {
          startScreenShare('area');
        }
        return;
      }

      setIsEditingCrop(false);
      if (openPicker) {
        startScreenShare(mode);
      }
    },
    [displayStream, startScreenShare]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (!e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        if (recordingStatus === 'recording' || recordingStatus === 'paused') {
          stopRecording();
        } else if (recordingStatus === 'idle') {
          startRecordingFlow();
        }
      } else if (key === 'p') {
        e.preventDefault();
        if (recordingStatus === 'recording') pauseRecording();
        else if (recordingStatus === 'paused') resumeRecording();
      } else if (key === 'c') {
        e.preventDefault();
        setCameraConfig((prev) => ({ ...prev, enabled: !prev.enabled }));
      } else if (key === 'm') {
        e.preventDefault();
        setAudioConfig((prev) => ({ ...prev, micEnabled: !prev.micEnabled }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [recordingStatus, stopRecording, startRecordingFlow, pauseRecording, resumeRecording]);

  const handlePrimaryTopBarAction = () => {
    if (recordingStatus === 'recording' || recordingStatus === 'paused') {
      stopRecording();
    } else if (recordingStatus === 'countdown') {
      cancelCountdown();
    } else if (!displayStream) {
      setActiveTab('studio');
      startScreenShare();
    } else {
      setActiveTab('studio');
      startRecordingFlow();
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0B0E14] text-slate-100">
      <video
        ref={screenVideoRef}
        muted
        playsInline
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) {
            setScreenDimensions({ width: v.videoWidth, height: v.videoHeight });
          }
        }}
        onResize={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) {
            setScreenDimensions({ width: v.videoWidth, height: v.videoHeight });
          }
        }}
        className="hidden"
      />
      <video ref={cameraVideoRef} muted playsInline className="hidden" />

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        clipCount={clips.length}
        recordingStatus={recordingStatus}
        hasScreenStream={Boolean(displayStream)}
        onPrimaryAction={handlePrimaryTopBarAction}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {appError && (
        <div className="px-6 py-2.5 bg-rose-950/70 border-b border-rose-500/30 flex flex-wrap items-center justify-between gap-4 text-xs text-rose-100 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{appError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {displayCaptureError?.isIframePolicy && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-rose-500 hover:bg-rose-400 text-white font-semibold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir en nueva pestaña</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setAppError(null)}
              className="p-1 rounded hover:bg-rose-900/50 text-rose-200"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {activeTab === 'studio' ? (
        <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            <StudioStage
              canvasRef={canvasRef}
              screenVideoRef={screenVideoRef}
              cameraVideoRef={cameraVideoRef}
              hasScreenStream={Boolean(displayStream)}
              screenSourceLabel={screenSourceLabel}
              hasCameraStream={Boolean(cameraStream)}
              captureMode={captureMode}
              onSelectCaptureMode={handleSelectCaptureMode}
              onStartScreenShare={startScreenShare}
              displayCaptureError={displayCaptureError}
              cropArea={cropArea}
              onChangeCropArea={setCropArea}
              isEditingCrop={isEditingCrop}
              onToggleEditCrop={setIsEditingCrop}
              cameraConfig={cameraConfig}
              onChangeCameraConfig={setCameraConfig}
              outputConfig={outputConfig}
              recordingStatus={recordingStatus}
              countdownValue={countdownValue}
              screenDimensions={screenDimensions}
              onCanvasDimensionsChange={setCanvasDimensions}
              subtitleStyle={subtitleStyle}
              liveInterimText={liveInterimText}
              liveDictatedCues={liveDictatedCues}
              elapsedMs={elapsedMs}
            />

            <TransportBar
              recordingStatus={recordingStatus}
              elapsedMs={elapsedMs}
              hasScreenStream={Boolean(displayStream)}
              cameraConfig={cameraConfig}
              audioConfig={audioConfig}
              dictationEnabled={subtitleStyle.dictationEnabled}
              onToggleCamera={() =>
                setCameraConfig((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              onToggleMic={() =>
                setAudioConfig((prev) => ({ ...prev, micEnabled: !prev.micEnabled }))
              }
              onToggleSystemAudio={() =>
                setAudioConfig((prev) => ({
                  ...prev,
                  systemAudioEnabled: !prev.systemAudioEnabled,
                }))
              }
              onToggleDictation={() =>
                setSubtitleStyle((prev) => ({
                  ...prev,
                  dictationEnabled: !prev.dictationEnabled,
                }))
              }
              onStartRecording={startRecordingFlow}
              onPauseRecording={pauseRecording}
              onResumeRecording={resumeRecording}
              onStopRecording={stopRecording}
              onCancelCountdown={cancelCountdown}
            />
          </div>

          <InspectorPanel
            captureMode={captureMode}
            onSelectCaptureMode={handleSelectCaptureMode}
            onStartScreenShare={startScreenShare}
            onStopScreenShare={stopScreenShare}
            hasScreenStream={Boolean(displayStream)}
            screenSourceLabel={screenSourceLabel}
            screenDimensions={screenDimensions}
            displayCaptureError={displayCaptureError}
            cropArea={cropArea}
            onChangeCropArea={setCropArea}
            isEditingCrop={isEditingCrop}
            onToggleEditCrop={setIsEditingCrop}
            cameraConfig={cameraConfig}
            onChangeCameraConfig={setCameraConfig}
            audioConfig={audioConfig}
            onChangeAudioConfig={setAudioConfig}
            outputConfig={outputConfig}
            onChangeOutputConfig={setOutputConfig}
            cameras={cameras}
            microphones={microphones}
            onRefreshDevices={refreshDevices}
            onRequestPermissions={() => requestPermissions({ video: true, audio: true })}
            micLevel={micLevel}
            systemLevel={systemLevel}
            hasSystemAudioTrack={hasSystemAudioTrack}
            canvasDimensions={canvasDimensions}
            recordingStatus={recordingStatus}
            permissionError={permissionError}
            subtitleStyle={subtitleStyle}
            onChangeSubtitleStyle={setSubtitleStyle}
            speechSupported={speechSupported}
            isDictating={isDictating}
            dictationError={dictationError}
          />
        </main>
      ) : (
        <LibraryView
          clips={clips}
          onExportClip={(clip) => setExportClip(clip)}
          onRenameClip={(id, name) =>
            setClips((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)))
          }
          onDeleteClip={(id) => {
            setClips((prev) => {
              const target = prev.find((c) => c.id === id);
              if (target) URL.revokeObjectURL(target.url);
              return prev.filter((c) => c.id !== id);
            });
          }}
          onGoToStudio={() => setActiveTab('studio')}
        />
      )}

      <ExportModal
        clip={exportClip}
        onClose={() => setExportClip(null)}
        onUpdateClipSubtitles={(
          clipId: string,
          nextSubtitles: SubtitleCue[],
          nextStyle: SubtitleStyleConfig
        ) => {
          setClips((prev) =>
            prev.map((c) =>
              c.id === clipId
                ? { ...c, subtitles: nextSubtitles, subtitleStyle: nextStyle }
                : c
            )
          );
          setExportClip((prev) =>
            prev && prev.id === clipId
              ? { ...prev, subtitles: nextSubtitles, subtitleStyle: nextStyle }
              : prev
          );
        }}
      />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
