import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock, Download, Film, Info, X } from 'lucide-react';
import { ExportFormat, RecordedClip } from '../types/studio';
import { formatBytes, formatDuration, sanitizeFilename, triggerBlobDownload } from '../utils/formatters';
import { EXPORT_FORMATS, exportClipToFormat } from '../utils/videoExporter';

interface ExportModalProps {
  clip: RecordedClip | null;
  onClose: () => void;
}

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
  gifWidth: number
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
    const est = frames * 0.045 * widthFactor;
    return {
      minSec: Math.max(2, Math.round(est * 0.75)),
      maxSec: Math.max(4, Math.round(est * 1.5)),
      note: `Se procesarán ~${frames} fotogramas a ${gifFps} fps para crear la animación.`,
    };
  }

  // Video transcoding (MP4 / MKV / WebM re-encode)
  const totalFrames = Math.ceil(durationSec * exportFps);
  const fpsFactor = exportFps / 30;
  const est = durationSec * 1.15 * pixelFactor * fpsFactor;
  return {
    minSec: Math.max(3, Math.round(est * 0.75)),
    maxSec: Math.max(6, Math.round(est * 1.5)),
    note: `Se recodificarán ~${totalFrames} fotogramas (${exportFps} fps) en tu navegador.`,
  };
}

export const ExportModal: React.FC<ExportModalProps> = ({ clip, onClose }) => {
  const nativeFormat = getNativeFormat(clip);

  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>(nativeFormat);
  const [quality, setQuality] = useState<'standard' | 'high'>('high');
  const [gifFps, setGifFps] = useState<10 | 12 | 15>(12);
  const [gifWidth, setGifWidth] = useState<480 | 720 | 960>(720);
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(30);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageText, setStageText] = useState('');
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedFile, setCompletedFile] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const exportStartedAtRef = useRef<number>(0);

  // Reset to native recorded format whenever a new clip is opened
  useEffect(() => {
    setSelectedFormat(getNativeFormat(clip));
    setErrorMsg(null);
    setCompletedFile(null);
    setProgress(0);
    setStageText('');
    setEtaSeconds(null);
  }, [clip?.id]);

  // Clear status messages when user switches target format
  useEffect(() => {
    setErrorMsg(null);
    setCompletedFile(null);
    setProgress(0);
    setStageText('');
    setEtaSeconds(null);
  }, [selectedFormat]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const isNativeSelected = selectedFormat === nativeFormat;

  const estimate = useMemo(() => {
    if (!clip || isNativeSelected) return null;
    return estimateConversionRange(clip, selectedFormat, exportFps, gifFps, gifWidth);
  }, [clip, isNativeSelected, selectedFormat, exportFps, gifFps, gifWidth]);

  if (!clip) return null;

  const handleExport = async () => {
    setErrorMsg(null);
    setCompletedFile(null);
    setIsExporting(true);
    setProgress(0);
    setEtaSeconds(null);
    setStageText(
      isNativeSelected ? 'Preparando descarga directa...' : 'Iniciando conversión...'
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

  // Order formats so the native recorded format appears first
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
      aria-label="Exportar grabación"
    >
      <div className="w-full max-w-4xl rounded-xl bg-[#10141D] border border-[#232A3A] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#1E2432] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-white truncate">
              Exportar grabación · {clip.name}
            </h2>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
              <span>{formatDuration(clip.durationMs)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {clip.width} × {clip.height}
              </span>
              <span aria-hidden="true">·</span>
              <span>Original {formatBytes(clip.sizeBytes)}</span>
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
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Video Preview */}
          <div className="lg:col-span-7 p-6 bg-[#0B0E14] flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-[#1E2432]">
            <div className="rounded-lg overflow-hidden border border-[#222938] bg-black">
              <video
                src={clip.url}
                controls
                playsInline
                className="w-full max-h-[380px] object-contain mx-auto"
              />
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
              <span>
                Pistas:{' '}
                <strong className="text-slate-200 font-medium">
                  Video{clip.hasAudio ? ' + Audio mezclado' : ' (sin audio)'}
                </strong>
              </span>
              <span className="font-mono">{clip.mimeType || 'video/webm'}</span>
            </div>
          </div>

          {/* Right: Format Selection & Options */}
          <div className="lg:col-span-5 p-6 space-y-4">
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
                          {isOriginal ? 'Descarga directa' : `.${fmt.extension} · Conversión`}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        {isOriginal
                          ? 'Entrega el archivo exacto tal como se grabó, de forma inmediata y sin pérdida por recodificación.'
                          : fmt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Format-specific export settings (only when converting) */}
            {!isNativeSelected && selectedFormat !== 'wav' && selectedFormat !== 'gif' && (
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
                    onChange={(e) => setExportFps(Number(e.target.value) as 24 | 30 | 60)}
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
                    onChange={(e) => setGifFps(Number(e.target.value) as 10 | 12 | 15)}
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
                    onChange={(e) => setGifWidth(Number(e.target.value) as 480 | 720 | 960)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 font-mono"
                  >
                    <option value={480}>480 px</option>
                    <option value={720}>720 px</option>
                    <option value={960}>960 px</option>
                  </select>
                </div>
              </div>
            )}

            {/* Conversion warning & approximate duration estimate */}
            {!isNativeSelected && estimate && !isExporting && (
              <div className="p-3 rounded-lg bg-amber-950/35 border border-amber-500/30 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2 text-amber-200 font-medium">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Requiere conversión de formato</span>
                  </span>
                  <span className="font-mono tabular-nums text-amber-300">
                    ~{formatApproxSeconds(estimate.minSec)} – {formatApproxSeconds(estimate.maxSec)}
                  </span>
                </div>
                <p className="text-[11px] text-amber-200/80 leading-relaxed">
                  {estimate.note} Si buscas descarga instantánea sin espera, elige{' '}
                  <strong className="text-amber-100">.{nativeFormat}</strong>.
                </p>
              </div>
            )}

            {isNativeSelected && !isExporting && !completedFile && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-[#0B0E14] border border-[#1E2432] text-xs text-slate-300 leading-relaxed">
                <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Descarga directa del video original en{' '}
                  <strong className="text-white font-mono">.{nativeFormat}</strong> sin
                  tiempo de conversión.
                </span>
              </div>
            )}

            {/* Progress / Status */}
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

            {/* Action Buttons */}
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
                    isNativeSelected
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-blue-600 hover:bg-blue-500'
                  }`}
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {isNativeSelected
                      ? `Descargar original (.${selectedFormat})`
                      : `Convertir y descargar (.${selectedFormat})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
