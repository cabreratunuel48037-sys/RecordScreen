import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  FileText,
  Film,
  Info,
  Palette,
  Plus,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import {
  ExportFormat,
  RecordedClip,
  SubtitleCue,
  SubtitleStyleConfig,
} from '../types/studio';
import {
  formatBytes,
  formatDuration,
  sanitizeFilename,
  triggerBlobDownload,
} from '../utils/formatters';
import {
  cuesToSrt,
  DEFAULT_SUBTITLE_STYLE,
  findActiveCue,
  renderSubtitleCueOnCanvas,
  splitTextIntoSubtitleCues,
  SUBTITLE_LANGUAGES,
} from '../utils/subtitleRenderer';
import { EXPORT_FORMATS, exportClipToFormat } from '../utils/videoExporter';
import { transcribeBlobWithBrowserWhisper } from '../utils/whisperTranscriber';
import { SubtitleStyleControls } from './SubtitleStyleControls';

interface ExportModalProps {
  clip: RecordedClip | null;
  onClose: () => void;
  onUpdateClipSubtitles: (
    clipId: string,
    subtitles: SubtitleCue[],
    subtitleStyle: SubtitleStyleConfig
  ) => void;
}

type ModalTab = 'export' | 'subtitles' | 'style';

function getNativeFormat(clip: RecordedClip | null): 'mp4' | 'webm' {
  if (clip?.mimeType?.toLowerCase().includes('mp4')) return 'mp4';
  return 'webm';
}

function formatApproxSeconds(seconds: number): string {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m} min ${rem} s` : `${m} min`;
}

function estimateConversionRange(
  clip: RecordedClip,
  format: ExportFormat,
  exportFps: number,
  gifFps: number,
  gifWidth: number,
  burningSubtitles: boolean
): { minSec: number; maxSec: number; note: string } {
  const durationSec = Math.max(1, clip.durationMs / 1000);
  const pixelFactor = Math.max(0.4, (clip.width * clip.height) / (1920 * 1080));

  if (format === 'wav') {
    const base = Math.max(1, durationSec * 0.08);
    return {
      minSec: Math.max(1, Math.round(base)),
      maxSec: Math.max(3, Math.round(base * 2.2)),
      note: 'Se extraerá únicamente la pista de audio en formato PCM sin pérdida.',
    };
  }

  if (format === 'gif') {
    const frames = Math.min(450, Math.ceil(durationSec * gifFps));
    const widthFactor = gifWidth / 720;
    const est = frames * 0.048 * widthFactor;
    return {
      minSec: Math.max(2, Math.round(est * 0.75)),
      maxSec: Math.max(4, Math.round(est * 1.5)),
      note: `Se procesarán ~${frames} fotogramas a ${gifFps} fps${
        burningSubtitles ? ' con subtítulos incrustados' : ''
      }.`,
    };
  }

  const totalFrames = Math.ceil(durationSec * exportFps);
  const fpsFactor = exportFps / 30;
  // Sequential WebCodecs + hardware acceleration + zero-copy audio passthrough
  const est = durationSec * (burningSubtitles ? 0.24 : 0.16) * pixelFactor * fpsFactor;
  return {
    minSec: Math.max(2, Math.round(est * 0.7)),
    maxSec: Math.max(4, Math.round(est * 1.6)),
    note: burningSubtitles
      ? `Incrustar subtítulos requiere decodificar y recodificar ~${totalFrames} fotogramas (${exportFps} fps) con WebCodecs acelerado. Si quieres descarga inmediata (0 s), desactiva esta opción y descarga el .SRT.`
      : `Se recodificará secuencialmente a ${exportFps} fps (~${totalFrames} fotogramas) con WebCodecs acelerado en tu navegador.`,
  };
}

export const ExportModal: React.FC<ExportModalProps> = ({
  clip,
  onClose,
  onUpdateClipSubtitles,
}) => {
  const nativeFormat = getNativeFormat(clip);

  const [activeTab, setActiveTab] = useState<ModalTab>('export');
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>(nativeFormat);
  const [quality, setQuality] = useState<'standard' | 'high'>('high');
  const [gifFps, setGifFps] = useState<10 | 12 | 15>(12);
  const [gifWidth, setGifWidth] = useState<480 | 720 | 960>(720);
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(30);

  const [subtitles, setSubtitles] = useState<SubtitleCue[]>([]);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyleConfig>(
    DEFAULT_SUBTITLE_STYLE
  );
  const [burnSubtitles, setBurnSubtitles] = useState(false);

  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribePct, setTranscribePct] = useState(0);
  const [transcribeStage, setTranscribeStage] = useState('');
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageText, setStageText] = useState('');
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedFile, setCompletedFile] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const exportStartedAtRef = useRef<number>(0);

  // Initialize state whenever a clip opens
  useEffect(() => {
    if (!clip) return;
    const initialSubs = clip.subtitles ?? [];
    const initialStyle = clip.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE;
    setSelectedFormat(getNativeFormat(clip));
    setSubtitles(initialSubs);
    setSubtitleStyle(initialStyle);
    setBurnSubtitles(initialSubs.length > 0);
    setActiveTab(initialSubs.length > 0 ? 'subtitles' : 'export');
    setErrorMsg(null);
    setCompletedFile(null);
    setProgress(0);
    setStageText('');
    setEtaSeconds(null);
    setTranscribeError(null);
  }, [clip?.id]);

  // Persist subtitle/style edits back to clip
  useEffect(() => {
    if (!clip) return;
    onUpdateClipSubtitles(clip.id, subtitles, subtitleStyle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtitles, subtitleStyle]);

  useEffect(() => {
    setErrorMsg(null);
    setCompletedFile(null);
    setProgress(0);
    setStageText('');
    setEtaSeconds(null);
  }, [selectedFormat, burnSubtitles]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Synchronized Canvas 2D subtitle preview over the <video> player
  useEffect(() => {
    if (!clip) return;
    let rafId = 0;

    const renderPreview = () => {
      const vid = videoRef.current;
      const canvas = previewCanvasRef.current;
      if (vid && canvas) {
        const cw = clip.width || vid.videoWidth || 1280;
        const ch = clip.height || vid.videoHeight || 720;
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, cw, ch);
          const showPreview =
            burnSubtitles || activeTab === 'subtitles' || activeTab === 'style';

          if (showPreview) {
            const timeMs = (vid.currentTime || 0) * 1000;
            const activeCue = findActiveCue(subtitles, timeMs);
            if (activeCue) {
              renderSubtitleCueOnCanvas(ctx, cw, ch, activeCue, timeMs, subtitleStyle);
            } else if (activeTab === 'style') {
              renderSubtitleCueOnCanvas(
                ctx,
                cw,
                ch,
                {
                  text: 'Vista previa de subtítulos',
                  startMs: 0,
                  endMs: 3000,
                },
                performance.now() % 3000,
                subtitleStyle
              );
            }
          }
        }
      }
      rafId = requestAnimationFrame(renderPreview);
    };

    rafId = requestAnimationFrame(renderPreview);
    return () => cancelAnimationFrame(rafId);
  }, [clip, subtitles, subtitleStyle, burnSubtitles, activeTab]);

  const isNativeSelected = selectedFormat === nativeFormat;
  const willBurnSubtitles =
    burnSubtitles && subtitles.length > 0 && selectedFormat !== 'wav';
  const needsProcessing = !isNativeSelected || willBurnSubtitles;

  const estimate = useMemo(() => {
    if (!clip || !needsProcessing) return null;
    return estimateConversionRange(
      clip,
      selectedFormat,
      exportFps,
      gifFps,
      gifWidth,
      willBurnSubtitles
    );
  }, [clip, needsProcessing, selectedFormat, exportFps, gifFps, gifWidth, willBurnSubtitles]);

  if (!clip) return null;

  const seekToMs = (ms: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, ms / 1000);
    }
  };

  const handleRunWhisper = async () => {
    if (!clip.hasAudio) {
      setTranscribeError('Esta grabación no tiene pista de audio para transcribir.');
      return;
    }
    setTranscribeError(null);
    setIsTranscribing(true);
    setTranscribePct(4);
    setTranscribeStage('Iniciando Whisper local en el navegador...');
    try {
      const cues = await transcribeBlobWithBrowserWhisper(
        clip.blob,
        subtitleStyle.language,
        clip.durationMs,
        (pct, stage) => {
          setTranscribePct(pct);
          setTranscribeStage(stage);
        }
      );
      setSubtitles(cues);
      if (cues.length > 0) {
        setBurnSubtitles(true);
      } else {
        setTranscribeError('No se detectó voz en el audio grabado.');
      }
    } catch (err) {
      setTranscribeError(
        err instanceof Error
          ? err.message
          : 'No se pudo ejecutar Whisper localmente en el navegador.'
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleAddCue = () => {
    const curMs = Math.round((videoRef.current?.currentTime ?? 0) * 1000);
    const newCue: SubtitleCue = {
      id: `manual-${Date.now()}`,
      startMs: curMs,
      endMs: Math.min(clip.durationMs, curMs + 2500),
      text: 'Nuevo subtítulo',
    };
    setSubtitles((prev) =>
      [...prev, newCue].sort((a, b) => a.startMs - b.startMs)
    );
    setBurnSubtitles(true);
  };

  const handleShiftAll = (deltaMs: number) => {
    setSubtitles((prev) =>
      prev.map((c) => ({
        ...c,
        startMs: Math.max(0, c.startMs + deltaMs),
        endMs: Math.max(250, c.endMs + deltaMs),
      }))
    );
  };

  const handleSplitLongCues = () => {
    setSubtitles((prev) =>
      prev.flatMap((c) =>
        splitTextIntoSubtitleCues(c.text, c.startMs, c.endMs, 9, 'split')
      )
    );
  };

  const handleDownloadSrt = () => {
    const srt = cuesToSrt(subtitles);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, `${sanitizeFilename(clip.name)}.srt`);
  };

  const handleExport = async () => {
    setErrorMsg(null);
    setCompletedFile(null);
    setIsExporting(true);
    setProgress(0);
    setEtaSeconds(null);
    setStageText(
      needsProcessing
        ? willBurnSubtitles
          ? 'Iniciando incrustación de subtítulos...'
          : 'Iniciando conversión...'
        : 'Preparando descarga directa...'
    );
    exportStartedAtRef.current = performance.now();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await exportClipToFormat(clip, {
        format: selectedFormat,
        fps: selectedFormat === 'gif' ? gifFps : exportFps,
        gifWidth,
        quality,
        burnSubtitles: willBurnSubtitles,
        subtitles,
        subtitleStyle,
        onProgress: (pct, stage) => {
          setProgress(pct);
          setStageText(stage);
          if (pct >= 8 && pct < 99) {
            const elapsedSec = (performance.now() - exportStartedAtRef.current) / 1000;
            const totalEstSec = (elapsedSec / pct) * 100;
            setEtaSeconds(Math.max(1, Math.round(totalEstSec - elapsedSec)));
          } else if (pct >= 99) {
            setEtaSeconds(0);
          }
        },
        signal: controller.signal,
      });

      const filename = `${sanitizeFilename(clip.name)}.${result.extension}`;
      triggerBlobDownload(result.blob, filename);
      setCompletedFile(`${filename} (${formatBytes(result.blob.size)})`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStageText('Exportación cancelada');
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Ocurrió un error al exportar el archivo.'
        );
      }
    } finally {
      setIsExporting(false);
      setEtaSeconds(null);
      abortRef.current = null;
    }
  };

  const orderedFormats = [...EXPORT_FORMATS].sort((a, b) => {
    if (a.id === nativeFormat) return -1;
    if (b.id === nativeFormat) return 1;
    return 0;
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Editar subtítulos y exportar grabación"
    >
      <div className="w-full max-w-6xl rounded-xl bg-[#10141D] border border-[#232A3A] overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#1E2432] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-white truncate">
              Estudio de subtítulos y exportación · {clip.name}
            </h2>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
              <span>{formatDuration(clip.durationMs)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {clip.width} × {clip.height}
              </span>
              <span aria-hidden="true">·</span>
              <span>Original {formatBytes(clip.sizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>{subtitles.length} subtítulos</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B2130] transition-colors"
            aria-label="Cerrar ventana de exportación"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body 2-col */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Video Preview + Synced Subtitle Overlay Canvas */}
          <div className="lg:col-span-7 p-5 bg-[#0B0E14] flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-[#1E2432] min-h-0">
            <div className="relative rounded-lg overflow-hidden border border-[#222938] bg-black mx-auto max-h-[430px] w-full flex items-center justify-center">
              <div
                style={{
                  aspectRatio: `${clip.width || 16} / ${clip.height || 9}`,
                }}
                className="relative max-h-[430px] max-w-full w-auto h-auto"
              >
                <video
                  ref={videoRef}
                  src={clip.url}
                  controls
                  playsInline
                  className="w-full h-full block object-contain"
                />
                <canvas
                  ref={previewCanvasRef}
                  className="absolute inset-0 w-full h-full pointer-events-none object-contain"
                />
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                Pistas:{' '}
                <strong className="text-slate-200 font-medium">
                  Video{clip.hasAudio ? ' + Audio mezclado' : ' (sin audio)'}
                </strong>
              </span>
              <span className="text-[11px] text-slate-400">
                {willBurnSubtitles
                  ? 'Vista previa con subtítulos listos para incrustar al exportar'
                  : 'Los subtítulos no se incrustaron durante la grabación; puedes editarlos antes de exportar'}
              </span>
            </div>
          </div>

          {/* Right: Tabs (Subtitles Editor | Styles & Effects | Export) */}
          <div className="lg:col-span-5 flex flex-col min-h-0">
            <div className="p-3 border-b border-[#1E2432] shrink-0">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0E14] border border-[#1D2330]">
                {(
                  [
                    {
                      id: 'subtitles',
                      label: `Subtítulos (${subtitles.length})`,
                      Icon: Captions,
                    },
                    { id: 'style', label: 'Estilo y efectos', Icon: Palette },
                    { id: 'export', label: 'Exportar', Icon: Film },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#1D2433] text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* TAB 1: SUBTITLES EDITOR & IN-BROWSER WHISPER */}
              {activeTab === 'subtitles' && (
                <div className="space-y-4">
                  {/* Browser Whisper Local Transcription Box */}
                  <div className="p-3.5 rounded-lg bg-[#0B0E14] border border-[#1E2432] space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-blue-400" />
                          <span>Transcribir audio en el navegador (Whisper local)</span>
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-400 leading-relaxed">
                          Se ejecuta 100% en Chrome/Chromium sin claves ni APIs externas
                          (descarga el modelo local la primera vez).
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        disabled={isTranscribing}
                        value={subtitleStyle.language}
                        onChange={(e) =>
                          setSubtitleStyle((prev) => ({
                            ...prev,
                            language: e.target.value,
                          }))
                        }
                        className="flex-1 px-2.5 py-1.5 rounded-md bg-[#121722] border border-[#232A3A] text-xs text-slate-100"
                      >
                        {SUBTITLE_LANGUAGES.map((l) => (
                          <option key={l.value} value={l.value}>
                            {l.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isTranscribing || !clip.hasAudio}
                        onClick={handleRunWhisper}
                        className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                      >
                        {isTranscribing
                          ? 'Transcribiendo...'
                          : subtitles.length > 0
                            ? 'Retranscribir'
                            : 'Generar subtítulos'}
                      </button>
                    </div>

                    {isTranscribing && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300 truncate">{transcribeStage}</span>
                          <span className="font-mono tabular-nums text-blue-400">
                            {transcribePct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#1C2333] overflow-hidden">
                          <div
                            className="h-full bg-blue-500 transition-[width] duration-150"
                            style={{ width: `${transcribePct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {transcribeError && (
                      <p className="text-[11px] text-rose-300 leading-relaxed">
                        {transcribeError}
                      </p>
                    )}
                  </div>

                  {/* Cue Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAddCue}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#171D2B] hover:bg-[#1F273A] border border-[#273145] text-xs text-slate-200 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Añadir línea</span>
                      </button>

                      {subtitles.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={handleSplitLongCues}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-[#0B0E14] hover:bg-[#171D2B] border border-[#222938] text-[11px] text-slate-300"
                            title="Dividir párrafos largos en subtítulos cortos"
                          >
                            <Scissors className="w-3 h-3" />
                            <span>Dividir</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShiftAll(-250)}
                            className="px-2 py-1.5 rounded-md bg-[#0B0E14] hover:bg-[#171D2B] border border-[#222938] text-[11px] font-mono text-slate-300"
                            title="Adelantar todos los subtítulos 0.25s"
                          >
                            -0.25s
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShiftAll(250)}
                            className="px-2 py-1.5 rounded-md bg-[#0B0E14] hover:bg-[#171D2B] border border-[#222938] text-[11px] font-mono text-slate-300"
                            title="Retrasar todos los subtítulos 0.25s"
                          >
                            +0.25s
                          </button>
                        </>
                      )}
                    </div>

                    {subtitles.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDownloadSrt}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0B0E14] hover:bg-[#171D2B] border border-[#222938] text-xs text-slate-300"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Descargar .SRT</span>
                      </button>
                    )}
                  </div>

                  {/* Subtitle Cues List */}
                  {subtitles.length === 0 ? (
                    <div className="p-5 rounded-lg bg-[#0B0E14] border border-[#1E2432] text-center space-y-2">
                      <p className="text-xs text-slate-300 font-medium">
                        No hay subtítulos generados todavía
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Activa el dictado de voz antes de grabar, usa Whisper local arriba
                        para transcribir el audio o añade líneas manualmente.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {subtitles.map((cue, index) => (
                        <div
                          key={cue.id}
                          className="p-3 rounded-lg bg-[#0B0E14] border border-[#1E2432] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => seekToMs(cue.startMs)}
                              className="text-[11px] font-mono text-blue-400 hover:text-blue-300"
                              title="Ir a este momento en el video"
                            >
                              #{index + 1} · Ir a {(cue.startMs / 1000).toFixed(1)}s
                            </button>

                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step={0.1}
                                min={0}
                                value={Number((cue.startMs / 1000).toFixed(1))}
                                onChange={(e) => {
                                  const valMs = Math.max(
                                    0,
                                    Math.round(Number(e.target.value) * 1000)
                                  );
                                  setSubtitles((prev) =>
                                    prev.map((c) =>
                                      c.id === cue.id
                                        ? {
                                            ...c,
                                            startMs: valMs,
                                            endMs: Math.max(valMs + 200, c.endMs),
                                          }
                                        : c
                                    )
                                  );
                                }}
                                className="w-16 px-1.5 py-0.5 rounded bg-[#141925] border border-[#252D3F] text-[11px] font-mono tabular-nums text-slate-200 text-right"
                                title="Inicio (segundos)"
                              />
                              <span className="text-[11px] text-slate-500">→</span>
                              <input
                                type="number"
                                step={0.1}
                                min={0.2}
                                value={Number((cue.endMs / 1000).toFixed(1))}
                                onChange={(e) => {
                                  const valMs = Math.max(
                                    cue.startMs + 200,
                                    Math.round(Number(e.target.value) * 1000)
                                  );
                                  setSubtitles((prev) =>
                                    prev.map((c) =>
                                      c.id === cue.id ? { ...c, endMs: valMs } : c
                                    )
                                  );
                                }}
                                className="w-16 px-1.5 py-0.5 rounded bg-[#141925] border border-[#252D3F] text-[11px] font-mono tabular-nums text-slate-200 text-right"
                                title="Fin (segundos)"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setSubtitles((prev) =>
                                    prev.filter((c) => c.id !== cue.id)
                                  )
                                }
                                className="p-1 rounded text-slate-400 hover:text-rose-400"
                                title="Eliminar subtítulo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={cue.text}
                            onFocus={() => seekToMs(cue.startMs + 50)}
                            onChange={(e) =>
                              setSubtitles((prev) =>
                                prev.map((c) =>
                                  c.id === cue.id ? { ...c, text: e.target.value } : c
                                )
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-md bg-[#121722] border border-[#22293A] text-xs text-slate-100 focus:outline-none focus:border-blue-500 resize-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: SUBTITLE STYLES & EFFECTS */}
              {activeTab === 'style' && (
                <SubtitleStyleControls
                  styleConfig={subtitleStyle}
                  onChange={setSubtitleStyle}
                />
              )}

              {/* TAB 3: EXPORT FORMAT & SUBTITLE BURN-IN */}
              {activeTab === 'export' && (
                <div className="space-y-4">
                  {/* Burn subtitles toggle */}
                  <div className="p-3 rounded-lg bg-[#0B0E14] border border-[#1E2432] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-slate-100">
                        Incrustar subtítulos en el video
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {subtitles.length > 0
                          ? `Graba ${subtitles.length} líneas sobre el video (procesado rápido). Desactívalo para descarga instantánea.`
                          : 'No hay subtítulos aún; añádelos o transcríbelos en la pestaña Subtítulos.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      disabled={subtitles.length === 0 || isExporting || selectedFormat === 'wav'}
                      aria-checked={willBurnSubtitles}
                      onClick={() => setBurnSubtitles((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-40 ${
                        willBurnSubtitles ? 'bg-blue-600' : 'bg-[#262E40]'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          willBurnSubtitles ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                        Formato de exportación
                      </h3>
                      <span className="text-[11px] font-mono text-slate-400">
                        Grabado en .{nativeFormat}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {orderedFormats.map((fmt) => {
                        const active = selectedFormat === fmt.id;
                        const isOriginal = fmt.id === nativeFormat;
                        const disabled = fmt.id === 'wav' && !clip.hasAudio;
                        const instantLabel =
                          isOriginal && !willBurnSubtitles
                            ? 'Descarga directa'
                            : `.${fmt.extension} · Procesado`;
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            disabled={isExporting || disabled}
                            onClick={() => setSelectedFormat(fmt.id)}
                            className={`w-full text-left p-3 rounded-lg border transition-colors disabled:opacity-40 ${
                              active
                                ? 'bg-[#182030] border-blue-500 text-white'
                                : 'bg-[#0B0E14] border-[#202636] text-slate-300 hover:border-[#2E374D]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold flex items-center gap-2">
                                <Film className="w-3.5 h-3.5 text-blue-400" />
                                <span>{fmt.label}</span>
                                {isOriginal && (
                                  <span className="text-[11px] font-medium text-emerald-400">
                                    · Formato original
                                  </span>
                                )}
                              </span>
                              <span className="text-[11px] font-mono text-slate-400">
                                {instantLabel}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                              {isOriginal && !willBurnSubtitles
                                ? 'Entrega el archivo exacto tal como se grabó, de forma inmediata.'
                                : fmt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {needsProcessing && selectedFormat !== 'wav' && selectedFormat !== 'gif' && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300 block">
                          Calidad
                        </label>
                        <select
                          disabled={isExporting}
                          value={quality}
                          onChange={(e) => setQuality(e.target.value as 'standard' | 'high')}
                          className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100"
                        >
                          <option value="high">Alta (8 Mbps)</option>
                          <option value="standard">Estándar (4 Mbps)</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300 block">
                          FPS de salida
                        </label>
                        <select
                          disabled={isExporting}
                          value={exportFps}
                          onChange={(e) =>
                            setExportFps(Number(e.target.value) as 24 | 30 | 60)
                          }
                          className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 font-mono"
                        >
                          <option value={24}>24 fps</option>
                          <option value={30}>30 fps</option>
                          <option value={60}>60 fps</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {selectedFormat === 'gif' && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300 block">
                          Fluidez GIF
                        </label>
                        <select
                          disabled={isExporting}
                          value={gifFps}
                          onChange={(e) =>
                            setGifFps(Number(e.target.value) as 10 | 12 | 15)
                          }
                          className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 font-mono"
                        >
                          <option value={10}>10 fps</option>
                          <option value={12}>12 fps</option>
                          <option value={15}>15 fps</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300 block">
                          Ancho máximo
                        </label>
                        <select
                          disabled={isExporting}
                          value={gifWidth}
                          onChange={(e) =>
                            setGifWidth(Number(e.target.value) as 480 | 720 | 960)
                          }
                          className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 font-mono"
                        >
                          <option value={480}>480 px</option>
                          <option value={720}>720 px</option>
                          <option value={960}>960 px</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {needsProcessing && estimate && !isExporting && (
                    <div className="p-3 rounded-lg bg-amber-950/35 border border-amber-500/30 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2 text-amber-200 font-medium">
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>
                            {willBurnSubtitles
                              ? 'Renderizado con subtítulos'
                              : 'Requiere conversión de formato'}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-amber-300">
                          ~{formatApproxSeconds(estimate.minSec)} –{' '}
                          {formatApproxSeconds(estimate.maxSec)}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-200/80 leading-relaxed">
                        {estimate.note}
                      </p>
                    </div>
                  )}

                  {!needsProcessing && !isExporting && !completedFile && (
                    <div className="flex items-start gap-2 p-3 rounded-lg bg-[#0B0E14] border border-[#1E2432] text-xs text-slate-300 leading-relaxed">
                      <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        Descarga directa del video original en{' '}
                        <strong className="text-white font-mono">.{nativeFormat}</strong>{' '}
                        sin tiempo de conversión.
                      </span>
                    </div>
                  )}

                  {isExporting && (
                    <div className="space-y-2 p-3 rounded-lg bg-[#0B0E14] border border-[#202738]">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 truncate">{stageText}</span>
                        <span className="font-mono tabular-nums text-blue-400 shrink-0">
                          {progress}%
                          {etaSeconds !== null && etaSeconds > 0
                            ? ` · ~${formatApproxSeconds(etaSeconds)}`
                            : ''}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#1C2333] overflow-hidden">
                        <div
                          className="h-full bg-blue-500 transition-[width] duration-150"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {completedFile && (
                    <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="truncate">Descargado: {completedFile}</span>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/30 text-xs text-rose-200 leading-relaxed">
                      {errorMsg}
                    </div>
                  )}

                  <div className="pt-1 flex items-center gap-2.5">
                    {isExporting ? (
                      <button
                        type="button"
                        onClick={() => abortRef.current?.abort()}
                        className="w-full py-2.5 px-4 rounded-lg bg-[#1E2433] hover:bg-[#283044] text-slate-200 text-xs font-semibold transition-colors"
                      >
                        Cancelar exportación
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleExport}
                        className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-white text-xs font-semibold transition-colors ${
                          !needsProcessing
                            ? 'bg-emerald-600 hover:bg-emerald-500'
                            : 'bg-blue-600 hover:bg-blue-500'
                        }`}
                      >
                        <Download className="w-4 h-4" />
                        <span>
                          {!needsProcessing
                            ? `Descargar original (.${selectedFormat})`
                            : willBurnSubtitles
                              ? `Incrustar subtítulos y exportar (.${selectedFormat})`
                              : `Convertir y descargar (.${selectedFormat})`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
