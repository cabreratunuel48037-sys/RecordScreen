import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Film, X } from 'lucide-react';
import { ExportFormat, RecordedClip } from '../types/studio';
import { formatBytes, formatDuration, sanitizeFilename, triggerBlobDownload } from '../utils/formatters';
import { EXPORT_FORMATS, exportClipToFormat } from '../utils/videoExporter';

interface ExportModalProps {
  clip: RecordedClip | null;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ clip, onClose }) => {
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('mp4');
  const [quality, setQuality] = useState<'standard' | 'high'>('high');
  const [gifFps, setGifFps] = useState<10 | 12 | 15>(12);
  const [gifWidth, setGifWidth] = useState<480 | 720 | 960>(720);
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(30);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageText, setStageText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedFile, setCompletedFile] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setCompletedFile(null);
    setProgress(0);
    setStageText('');
  }, [clip?.id, selectedFormat]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!clip) return null;

  const handleExport = async () => {
    setErrorMsg(null);
    setCompletedFile(null);
    setIsExporting(true);
    setProgress(0);
    setStageText('Iniciando exportación...');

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
      abortRef.current = null;
    }
  };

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
          <div className="lg:col-span-5 p-6 space-y-5">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Formato de destino
              </h3>

              <div className="space-y-2">
                {EXPORT_FORMATS.map((fmt) => {
                  const active = selectedFormat === fmt.id;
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
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          .{fmt.extension} · {fmt.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        {fmt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Format-specific export settings */}
            {selectedFormat !== 'wav' && selectedFormat !== 'gif' && (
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

            {/* Progress / Status */}
            {isExporting && (
              <div className="space-y-2 p-3 rounded-lg bg-[#0B0E14] border border-[#202738]">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 truncate">{stageText}</span>
                  <span className="font-mono tabular-nums text-blue-400">
                    {progress}%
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
            <div className="pt-2 flex items-center gap-2.5">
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
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    Exportar y descargar .{selectedFormat}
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
