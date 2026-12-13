import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  Camera,
  Check,
  Crop,
  ExternalLink,
  Maximize2,
  Monitor,
  Move,
  RotateCcw,
} from 'lucide-react';
import {
  CameraOverlayConfig,
  CaptureMode,
  CropArea,
  OutputConfig,
  RecordingStatus,
  SubtitleCue,
  SubtitleStyleConfig,
} from '../types/studio';
import { buildCameraMaskPath, drawVideoCover } from '../utils/maskGeometry';
import { renderSubtitleCueOnCanvas } from '../utils/subtitleRenderer';

interface StudioStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  screenVideoRef: React.RefObject<HTMLVideoElement | null>;
  cameraVideoRef: React.RefObject<HTMLVideoElement | null>;
  hasScreenStream: boolean;
  screenSourceLabel: string;
  hasCameraStream: boolean;
  captureMode: CaptureMode;
  onSelectCaptureMode: (mode: CaptureMode, openPicker?: boolean) => void;
  onStartScreenShare: (mode?: CaptureMode) => void;
  displayCaptureError: { message: string; isIframePolicy: boolean } | null;
  cropArea: CropArea;
  onChangeCropArea: (crop: CropArea) => void;
  isEditingCrop: boolean;
  onToggleEditCrop: (editing: boolean) => void;
  cameraConfig: CameraOverlayConfig;
  onChangeCameraConfig: (updater: (prev: CameraOverlayConfig) => CameraOverlayConfig) => void;
  outputConfig: OutputConfig;
  recordingStatus: RecordingStatus;
  countdownValue: number;
  screenDimensions: { width: number; height: number };
  onCanvasDimensionsChange: (dims: { width: number; height: number }) => void;
  subtitleStyle: SubtitleStyleConfig;
  liveInterimText: string;
  liveDictatedCues: SubtitleCue[];
  elapsedMs: number;
}

type DragTarget =
  | { kind: 'camera-move'; startX: number; startY: number; origX: number; origY: number }
  | {
      kind: 'camera-resize';
      handle: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | { kind: 'crop-move'; startX: number; startY: number; orig: CropArea }
  | {
      kind: 'crop-resize';
      handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
      startX: number;
      startY: number;
      orig: CropArea;
    };

function makeEven(n: number): number {
  const r = Math.max(16, Math.round(n));
  return r % 2 === 0 ? r : r - 1;
}

function computeTargetDimensions(
  sourceW: number,
  sourceH: number,
  resolution: OutputConfig['resolution']
): { width: number; height: number } {
  const sw = sourceW > 0 ? sourceW : 1920;
  const sh = sourceH > 0 ? sourceH : 1080;
  const aspect = sw / sh;

  if (resolution === 'native') {
    return { width: makeEven(sw), height: makeEven(sh) };
  }

  const maxHMap: Record<Exclude<OutputConfig['resolution'], 'native'>, number> = {
    '720p': 720,
    '1080p': 1080,
    '4k': 2160,
  };
  const targetH = maxHMap[resolution];
  const finalW = makeEven(targetH * aspect);
  return { width: finalW, height: makeEven(targetH) };
}

export const StudioStage: React.FC<StudioStageProps> = ({
  canvasRef,
  screenVideoRef,
  cameraVideoRef,
  hasScreenStream,
  screenSourceLabel,
  hasCameraStream,
  captureMode,
  onSelectCaptureMode,
  onStartScreenShare,
  displayCaptureError,
  cropArea,
  onChangeCropArea,
  isEditingCrop,
  onToggleEditCrop,
  cameraConfig,
  onChangeCameraConfig,
  outputConfig,
  recordingStatus,
  countdownValue,
  screenDimensions,
  onCanvasDimensionsChange,
  subtitleStyle,
  liveInterimText,
  liveDictatedCues,
  elapsedMs,
}) => {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const subtitleOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const [dragState, setDragState] = useState<DragTarget | null>(null);
  const [isHoveringCamera, setIsHoveringCamera] = useState(false);

  const isRecordingOrPaused =
    recordingStatus === 'recording' || recordingStatus === 'paused';

  const effectiveSourceSize = useMemo(() => {
    const sw = screenDimensions.width || 1920;
    const sh = screenDimensions.height || 1080;
    if (hasScreenStream && captureMode === 'area' && !isEditingCrop) {
      return {
        width: Math.max(160, sw * cropArea.width),
        height: Math.max(90, sh * cropArea.height),
      };
    }
    return { width: sw, height: sh };
  }, [screenDimensions, hasScreenStream, captureMode, isEditingCrop, cropArea]);

  const canvasSize = useMemo(() => {
    return computeTargetDimensions(
      effectiveSourceSize.width,
      effectiveSourceSize.height,
      outputConfig.resolution
    );
  }, [effectiveSourceSize, outputConfig.resolution]);

  useEffect(() => {
    onCanvasDimensionsChange(canvasSize);
  }, [canvasSize, onCanvasDimensionsChange]);

  const latestRef = useRef({
    hasScreenStream,
    hasCameraStream,
    captureMode,
    cropArea,
    isEditingCrop,
    cameraConfig,
    outputConfig,
    recordingStatus,
    canvasSize,
  });

  latestRef.current = {
    hasScreenStream,
    hasCameraStream,
    captureMode,
    cropArea,
    isEditingCrop,
    cameraConfig,
    outputConfig,
    recordingStatus,
    canvasSize,
  };

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const state = latestRef.current;
    if (state.recordingStatus === 'paused') return;

    const { width: cw, height: ch } = state.canvasSize;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = state.outputConfig.canvasBackdrop || '#0E121A';
    ctx.fillRect(0, 0, cw, ch);

    const screenVid = screenVideoRef.current;
    if (state.hasScreenStream && screenVid && screenVid.readyState >= 2) {
      const vw = screenVid.videoWidth || cw;
      const vh = screenVid.videoHeight || ch;
      if (state.captureMode === 'area' && !state.isEditingCrop) {
        const sx = state.cropArea.x * vw;
        const sy = state.cropArea.y * vh;
        const sw = Math.max(2, state.cropArea.width * vw);
        const sh = Math.max(2, state.cropArea.height * vh);
        ctx.drawImage(screenVid, sx, sy, sw, sh, 0, 0, cw, ch);
      } else {
        ctx.drawImage(screenVid, 0, 0, vw, vh, 0, 0, cw, ch);
      }
    }

    const camVid = cameraVideoRef.current;
    const cam = state.cameraConfig;
    if (cam.enabled && state.hasCameraStream && camVid && camVid.readyState >= 2) {
      const dx = cam.x * cw;
      const dy = cam.y * ch;
      const dw = cam.width * cw;
      const dh = cam.height * ch;

      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(1, cam.opacity));

      buildCameraMaskPath(ctx, dx, dy, dw, dh, cam);
      ctx.save();
      ctx.clip();
      drawVideoCover(ctx, camVid, dx, dy, dw, dh, cam.mirror);
      ctx.restore();

      if (cam.borderWidth > 0) {
        buildCameraMaskPath(ctx, dx, dy, dw, dh, cam);
        ctx.lineWidth = cam.borderWidth * (cw / 1280);
        ctx.strokeStyle = cam.borderColor;
        ctx.stroke();
      }

      ctx.restore();
    }
  }, [canvasRef, screenVideoRef, cameraVideoRef]);

  // Separate non-recorded subtitle preview loop (never burned into live MediaRecorder canvas)
  useEffect(() => {
    let rafId = 0;
    const renderOverlay = () => {
      const overlay = subtitleOverlayRef.current;
      if (overlay) {
        const { width: cw, height: ch } = canvasSize;
        if (overlay.width !== cw || overlay.height !== ch) {
          overlay.width = cw;
          overlay.height = ch;
        }
        const octx = overlay.getContext('2d');
        if (octx) {
          octx.clearRect(0, 0, cw, ch);

          if (isRecordingOrPaused) {
            const latestCue = liveDictatedCues[liveDictatedCues.length - 1];
            const showRecentCue =
              latestCue && elapsedMs - latestCue.endMs < 2200 ? latestCue : null;

            if (liveInterimText.trim()) {
              renderSubtitleCueOnCanvas(
                octx,
                cw,
                ch,
                {
                  text: liveInterimText.trim(),
                  startMs: 0,
                  endMs: 4000,
                },
                performance.now() % 4000,
                subtitleStyle
              );
            } else if (showRecentCue) {
              renderSubtitleCueOnCanvas(
                octx,
                cw,
                ch,
                showRecentCue,
                elapsedMs,
                subtitleStyle
              );
            }
          } else if (subtitleStyle.showPreviewOnStage && subtitleStyle.dictationEnabled) {
            const loopMs = performance.now() % 3200;
            renderSubtitleCueOnCanvas(
              octx,
              cw,
              ch,
              {
                text: 'Así se verán tus subtítulos al exportar',
                startMs: 0,
                endMs: 3200,
              },
              loopMs,
              subtitleStyle
            );
          }
        }
      }
      rafId = requestAnimationFrame(renderOverlay);
    };
    rafId = requestAnimationFrame(renderOverlay);
    return () => cancelAnimationFrame(rafId);
  }, [
    canvasSize,
    isRecordingOrPaused,
    liveInterimText,
    liveDictatedCues,
    elapsedMs,
    subtitleStyle,
  ]);

  useEffect(() => {
    let worker: Worker | null = null;
    let rafId = 0;

    const workerCode = `
      let timer = null;
      self.onmessage = function(e) {
        if (e.data.type === 'start') {
          if (timer) clearInterval(timer);
          timer = setInterval(() => self.postMessage('tick'), e.data.interval);
        } else if (e.data.type === 'stop') {
          if (timer) clearInterval(timer);
          timer = null;
        }
      };
    `;

    try {
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const workerUrl = URL.createObjectURL(blob);
      worker = new Worker(workerUrl);
      URL.revokeObjectURL(workerUrl);
      worker.onmessage = () => {
        if (document.hidden) {
          drawFrame();
        }
      };
      worker.postMessage({
        type: 'start',
        interval: Math.round(1000 / outputConfig.fps),
      });
    } catch {
      // Fallback if Worker blocked
    }

    let lastDraw = 0;
    const minInterval = 1000 / outputConfig.fps - 2;
    const loop = (now: number) => {
      if (now - lastDraw >= minInterval) {
        lastDraw = now;
        drawFrame();
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      if (worker) {
        worker.postMessage({ type: 'stop' });
        worker.terminate();
      }
    };
  }, [drawFrame, outputConfig.fps]);

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = stageWrapperRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dxNorm = (e.clientX - dragState.startX) / rect.width;
      const dyNorm = (e.clientY - dragState.startY) / rect.height;

      if (dragState.kind === 'camera-move') {
        onChangeCameraConfig((prev) => ({
          ...prev,
          x: Math.max(0, Math.min(1 - prev.width, dragState.origX + dxNorm)),
          y: Math.max(0, Math.min(1 - prev.height, dragState.origY + dyNorm)),
        }));
      } else if (dragState.kind === 'camera-resize') {
        onChangeCameraConfig((prev) => {
          const minW = 0.08;
          const minH = 0.08;
          const canvasAspect = rect.width / rect.height;
          const lockSquare =
            prev.maskShape === 'circle' || prev.maskShape === 'polygon';

          let nx = dragState.origX;
          let ny = dragState.origY;
          let nw = dragState.origW;
          let nh = dragState.origH;

          const h = dragState.handle;
          if (h.includes('e')) {
            nw = Math.max(minW, Math.min(1 - dragState.origX, dragState.origW + dxNorm));
          }
          if (h.includes('s')) {
            nh = Math.max(minH, Math.min(1 - dragState.origY, dragState.origH + dyNorm));
          }
          if (h.includes('w')) {
            const proposedX = Math.max(
              0,
              Math.min(dragState.origX + dragState.origW - minW, dragState.origX + dxNorm)
            );
            nw = dragState.origW + (dragState.origX - proposedX);
            nx = proposedX;
          }
          if (h.includes('n')) {
            const proposedY = Math.max(
              0,
              Math.min(dragState.origY + dragState.origH - minH, dragState.origY + dyNorm)
            );
            nh = dragState.origH + (dragState.origY - proposedY);
            ny = proposedY;
          }

          if (lockSquare) {
            nh = nw * canvasAspect;
            if (ny + nh > 1) {
              nh = 1 - ny;
              nw = nh / canvasAspect;
            }
          }

          return {
            ...prev,
            x: Math.max(0, Math.min(1 - nw, nx)),
            y: Math.max(0, Math.min(1 - nh, ny)),
            width: Math.min(0.8, nw),
            height: Math.min(0.9, nh),
          };
        });
      } else if (dragState.kind === 'crop-move') {
        const orig = dragState.orig;
        onChangeCropArea({
          ...orig,
          x: Math.max(0, Math.min(1 - orig.width, orig.x + dxNorm)),
          y: Math.max(0, Math.min(1 - orig.height, orig.y + dyNorm)),
        });
      } else if (dragState.kind === 'crop-resize') {
        const orig = dragState.orig;
        const minSize = 0.1;
        let x = orig.x;
        let y = orig.y;
        let w = orig.width;
        let h = orig.height;
        const handle = dragState.handle;

        if (handle.includes('e')) {
          w = Math.max(minSize, Math.min(1 - orig.x, orig.width + dxNorm));
        }
        if (handle.includes('s')) {
          h = Math.max(minSize, Math.min(1 - orig.y, orig.height + dyNorm));
        }
        if (handle.includes('w')) {
          const newX = Math.max(0, Math.min(orig.x + orig.width - minSize, orig.x + dxNorm));
          w = orig.width + (orig.x - newX);
          x = newX;
        }
        if (handle.includes('n')) {
          const newY = Math.max(0, Math.min(orig.y + orig.height - minSize, orig.y + dyNorm));
          h = orig.height + (orig.y - newY);
          y = newY;
        }
        onChangeCropArea({ x, y, width: w, height: h });
      }
    };

    const handlePointerUp = () => setDragState(null);

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState, onChangeCameraConfig, onChangeCropArea]);

  const cameraPixelWidth = Math.round(cameraConfig.width * canvasSize.width);
  const cameraPixelHeight = Math.round(cameraConfig.height * canvasSize.height);
  const cropPixelWidth = Math.round(cropArea.width * (screenDimensions.width || 1920));
  const cropPixelHeight = Math.round(cropArea.height * (screenDimensions.height || 1080));

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0C0F16]">
      {/* Source Mode & Area Toolbar */}
      <div className="px-5 py-3 border-b border-[#1D2330] bg-[#10141D] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-400 mr-1 whitespace-nowrap">
            Fuente de captura:
          </span>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0B0E14] border border-[#1E2432]">
            {(
              [
                { id: 'monitor', label: 'Pantalla completa', Icon: Monitor },
                { id: 'window', label: 'Ventana / Pestaña', Icon: AppWindow },
                { id: 'area', label: 'Área personalizada', Icon: Crop },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = captureMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={isRecordingOrPaused}
                  onClick={() => onSelectCaptureMode(id, true)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-[#1D2433] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {hasScreenStream && captureMode === 'area' && !isRecordingOrPaused && (
            <>
              <button
                type="button"
                onClick={() => onToggleEditCrop(!isEditingCrop)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                  isEditingCrop
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#171C28] border-[#262E40] text-slate-200 hover:bg-[#1E2534]'
                }`}
              >
                {isEditingCrop ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Aplicar área ({cropPixelWidth} × {cropPixelHeight})</span>
                  </>
                ) : (
                  <>
                    <Crop className="w-3.5 h-3.5" />
                    <span>Ajustar área</span>
                  </>
                )}
              </button>

              {isEditingCrop && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeCropArea({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 })
                  }
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 rounded-lg border border-[#232A3B] bg-[#141923] whitespace-nowrap shrink-0"
                  title="Restablecer recorte"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restablecer</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            disabled={isRecordingOrPaused}
            onClick={() => onStartScreenShare(captureMode)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1A202E] hover:bg-[#232B3D] text-slate-100 border border-[#2A3347] whitespace-nowrap shrink-0 transition-colors disabled:opacity-40"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{hasScreenStream ? 'Cambiar fuente' : 'Elegir fuente'}</span>
          </button>

          <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap pl-1">
            {hasScreenStream && screenSourceLabel ? `${screenSourceLabel} · ` : ''}
            {canvasSize.width}×{canvasSize.height} · {outputConfig.fps} fps
          </span>
        </div>
      </div>

      {/* Main Viewport Stage */}
      <div className="flex-1 p-5 flex items-center justify-center min-h-0 overflow-hidden relative">
        <div
          ref={stageWrapperRef}
          style={{ aspectRatio: `${canvasSize.width} / ${canvasSize.height}` }}
          className="relative max-w-full max-h-full w-auto h-auto rounded-xl overflow-hidden border border-[#232A3A] bg-[#0B0E14] shadow-2xl select-none"
        >
          {/* Live Compositor Canvas */}
          <canvas
            ref={canvasRef}
            className="w-full h-full block object-contain"
          />

          {/* Non-recorded Subtitle Preview Overlay Canvas */}
          <canvas
            ref={subtitleOverlayRef}
            className="absolute inset-0 w-full h-full pointer-events-none z-10 object-contain"
          />

          {/* Empty / Source selection prompt overlay when no screen stream yet */}
          {!hasScreenStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 pointer-events-none">
              <div className="pointer-events-auto max-w-lg w-full rounded-xl bg-[#121620]/92 backdrop-blur-sm border border-[#252C3D] p-6 text-center">
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Prepara tu escena de grabación
                </h2>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                  Elige si deseas capturar pantalla completa, una ventana/pestaña o un
                  área personalizada.
                  {hasCameraStream
                    ? ' Puedes arrastrar y redimensionar tu cámara directamente sobre el lienzo.'
                    : ''}
                </p>

                {displayCaptureError && (
                  <div className="mt-4 p-3 rounded-lg bg-amber-950/50 border border-amber-500/30 text-left space-y-2">
                    <div className="flex items-start gap-2 text-xs text-amber-200 leading-relaxed">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>{displayCaptureError.message}</span>
                    </div>
                    {displayCaptureError.isIframePolicy && (
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir Kroma Studio en nueva pestaña</span>
                      </a>
                    )}
                  </div>
                )}

                <div className="mt-5 grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectCaptureMode('monitor', true)}
                    className="flex flex-col items-center gap-2 px-3 py-3.5 rounded-lg bg-[#191F2E] hover:bg-[#222A3D] border border-[#283146] text-xs font-medium text-slate-100 transition-colors"
                  >
                    <Monitor className="w-4 h-4 text-blue-400" />
                    <span className="whitespace-nowrap">Pantalla completa</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectCaptureMode('window', true)}
                    className="flex flex-col items-center gap-2 px-3 py-3.5 rounded-lg bg-[#191F2E] hover:bg-[#222A3D] border border-[#283146] text-xs font-medium text-slate-100 transition-colors"
                  >
                    <AppWindow className="w-4 h-4 text-blue-400" />
                    <span className="whitespace-nowrap">Ventana / Pestaña</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectCaptureMode('area', true)}
                    className="flex flex-col items-center gap-2 px-3 py-3.5 rounded-lg bg-[#191F2E] hover:bg-[#222A3D] border border-[#283146] text-xs font-medium text-slate-100 transition-colors"
                  >
                    <Crop className="w-4 h-4 text-blue-400" />
                    <span className="whitespace-nowrap">Área personalizada</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Custom Crop Overlay */}
          {hasScreenStream && captureMode === 'area' && isEditingCrop && !isRecordingOrPaused && (
            <div className="absolute inset-0 z-10 pointer-events-none">
              <div
                className="absolute inset-0 bg-black/55"
                style={{
                  clipPath: `polygon(
                    0% 0%, 100% 0%, 100% 100%, 0% 100%,
                    0% ${cropArea.y * 100}%,
                    ${cropArea.x * 100}% ${cropArea.y * 100}%,
                    ${cropArea.x * 100}% ${(cropArea.y + cropArea.height) * 100}%,
                    ${(cropArea.x + cropArea.width) * 100}% ${(cropArea.y + cropArea.height) * 100}%,
                    ${(cropArea.x + cropArea.width) * 100}% ${cropArea.y * 100}%,
                    0% ${cropArea.y * 100}%
                  )`,
                }}
              />

              <div
                style={{
                  left: `${cropArea.x * 100}%`,
                  top: `${cropArea.y * 100}%`,
                  width: `${cropArea.width * 100}%`,
                  height: `${cropArea.height * 100}%`,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDragState({
                    kind: 'crop-move',
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: cropArea,
                  });
                }}
                className="absolute border-2 border-blue-400 pointer-events-auto cursor-move"
              >
                <div className="absolute -top-7 left-0 px-2 py-0.5 rounded bg-blue-600 text-[11px] font-mono tabular-nums text-white whitespace-nowrap shadow">
                  Área: {cropPixelWidth} × {cropPixelHeight} px
                </div>

                {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const).map((h) => {
                  const posMap: Record<typeof h, string> = {
                    nw: '-top-1.5 -left-1.5 cursor-nwse-resize',
                    n: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                    ne: '-top-1.5 -right-1.5 cursor-nesw-resize',
                    e: 'top-1/2 -translate-y-1/2 -right-1.5 cursor-ew-resize',
                    se: '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                    s: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                    sw: '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                    w: 'top-1/2 -translate-y-1/2 -left-1.5 cursor-ew-resize',
                  };
                  return (
                    <div
                      key={h}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          kind: 'crop-resize',
                          handle: h,
                          startX: e.clientX,
                          startY: e.clientY,
                          orig: cropArea,
                        });
                      }}
                      className={`absolute w-3 h-3 bg-white border-2 border-blue-500 rounded-sm ${posMap[h]}`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Interactive Camera Drag & Resize Overlay */}
          {cameraConfig.enabled && hasCameraStream && (
            <div
              style={{
                left: `${cameraConfig.x * 100}%`,
                top: `${cameraConfig.y * 100}%`,
                width: `${cameraConfig.width * 100}%`,
                height: `${cameraConfig.height * 100}%`,
              }}
              onPointerEnter={() => setIsHoveringCamera(true)}
              onPointerLeave={() => setIsHoveringCamera(false)}
              onDoubleClick={() => {
                onChangeCameraConfig((prev) => ({
                  ...prev,
                  x: (1 - prev.width) / 2,
                  y: (1 - prev.height) / 2,
                }));
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragState({
                  kind: 'camera-move',
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: cameraConfig.x,
                  origY: cameraConfig.y,
                });
              }}
              className={`absolute z-20 cursor-grab active:cursor-grabbing transition-colors ${
                isHoveringCamera || dragState?.kind.startsWith('camera')
                  ? 'ring-1 ring-white/80 bg-white/[0.02]'
                  : 'ring-1 ring-transparent'
              }`}
              title="Arrastra para mover · Doble clic para centrar"
            >
              {(isHoveringCamera || dragState?.kind.startsWith('camera')) && (
                <div className="absolute -top-7 left-0 flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#0B0E14]/90 border border-white/15 text-[11px] font-mono tabular-nums text-slate-200 whitespace-nowrap pointer-events-none">
                  <Move className="w-3 h-3 text-slate-400" />
                  <span>
                    {cameraPixelWidth}×{cameraPixelHeight}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span>{Math.round(cameraConfig.opacity * 100)}%</span>
                </div>
              )}

              {(isHoveringCamera || dragState?.kind.startsWith('camera')) &&
                (['nw', 'ne', 'sw', 'se'] as const).map((handle) => {
                  const pos = {
                    nw: '-top-1.5 -left-1.5 cursor-nwse-resize',
                    ne: '-top-1.5 -right-1.5 cursor-nesw-resize',
                    sw: '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                    se: '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                  }[handle];
                  return (
                    <div
                      key={handle}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDragState({
                          kind: 'camera-resize',
                          handle,
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: cameraConfig.x,
                          origY: cameraConfig.y,
                          origW: cameraConfig.width,
                          origH: cameraConfig.height,
                        });
                      }}
                      className={`absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-[#0B0E14] shadow ${pos}`}
                    />
                  );
                })}
            </div>
          )}

          {cameraConfig.enabled && !hasCameraStream && (
            <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2 px-3 py-2 rounded-lg bg-[#131823]/95 border border-[#273045] text-xs text-slate-300">
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <span>Cámara activada — concede permiso para previsualizar</span>
            </div>
          )}

          {recordingStatus === 'countdown' && (
            <div className="absolute inset-0 z-30 bg-[#0B0E14]/75 backdrop-blur-xs flex flex-col items-center justify-center">
              <div className="font-mono text-7xl font-semibold tabular-nums text-white">
                {countdownValue}
              </div>
              <p className="mt-2 text-sm text-slate-300">
                La grabación comenzará en un instante...
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
