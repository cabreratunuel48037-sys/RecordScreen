import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  Camera,
  Captions,
  Crop,
  ExternalLink,
  FlipHorizontal2,
  Mic,
  Monitor,
  RefreshCw,
  Sliders,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  AudioConfig,
  BitratePreset,
  CameraOverlayConfig,
  CaptureMode,
  CropArea,
  MaskShape,
  OutputConfig,
  PolygonPreset,
  RecordingStatus,
  ResolutionPreset,
  SubtitleStyleConfig,
} from '../types/studio';
import { getMaskPreviewSvgPath, POLYGON_PRESETS } from '../utils/maskGeometry';
import { SUBTITLE_LANGUAGES } from '../utils/subtitleRenderer';
import { SubtitleStyleControls } from './SubtitleStyleControls';

interface InspectorPanelProps {
  captureMode: CaptureMode;
  onSelectCaptureMode: (mode: CaptureMode, openPicker?: boolean) => void;
  onStartScreenShare: (mode?: CaptureMode) => void;
  onStopScreenShare: () => void;
  hasScreenStream: boolean;
  screenSourceLabel: string;
  screenDimensions: { width: number; height: number };
  displayCaptureError: { message: string; isIframePolicy: boolean } | null;
  cropArea: CropArea;
  onChangeCropArea: (crop: CropArea) => void;
  isEditingCrop: boolean;
  onToggleEditCrop: (editing: boolean) => void;
  cameraConfig: CameraOverlayConfig;
  onChangeCameraConfig: (updater: (prev: CameraOverlayConfig) => CameraOverlayConfig) => void;
  audioConfig: AudioConfig;
  onChangeAudioConfig: (updater: (prev: AudioConfig) => AudioConfig) => void;
  outputConfig: OutputConfig;
  onChangeOutputConfig: (updater: (prev: OutputConfig) => OutputConfig) => void;
  cameras: MediaDeviceInfo[];
  microphones: MediaDeviceInfo[];
  onRefreshDevices: () => void;
  onRequestPermissions: () => void;
  micLevel: number;
  systemLevel: number;
  hasSystemAudioTrack: boolean;
  canvasDimensions: { width: number; height: number };
  recordingStatus: RecordingStatus;
  permissionError: string | null;
  subtitleStyle: SubtitleStyleConfig;
  onChangeSubtitleStyle: (updater: (prev: SubtitleStyleConfig) => SubtitleStyleConfig) => void;
  speechSupported: boolean;
  isDictating: boolean;
  dictationError: string | null;
}

type InspectorTab = 'screen' | 'camera' | 'audio' | 'subtitles' | 'output';

const BORDER_COLORS = [
  { label: 'Blanco', value: '#FFFFFF' },
  { label: 'Pizarra', value: '#1E293B' },
  { label: 'Azul', value: '#3B82F6' },
  { label: 'Rosa', value: '#F43F5E' },
  { label: 'Ámbar', value: '#F59E0B' },
  { label: 'Esmeralda', value: '#10B981' },
];

const BACKDROP_COLORS = [
  { label: 'Carbón', value: '#0E121A' },
  { label: 'Negro puro', value: '#000000' },
  { label: 'Pizarra', value: '#1E293B' },
  { label: 'Marfil', value: '#F1F5F9' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  captureMode,
  onSelectCaptureMode,
  onStartScreenShare,
  onStopScreenShare,
  hasScreenStream,
  screenSourceLabel,
  screenDimensions,
  displayCaptureError,
  cropArea,
  onChangeCropArea,
  isEditingCrop,
  onToggleEditCrop,
  cameraConfig,
  onChangeCameraConfig,
  audioConfig,
  onChangeAudioConfig,
  outputConfig,
  onChangeOutputConfig,
  cameras,
  microphones,
  onRefreshDevices,
  onRequestPermissions,
  micLevel,
  systemLevel,
  hasSystemAudioTrack,
  canvasDimensions,
  recordingStatus,
  permissionError,
  subtitleStyle,
  onChangeSubtitleStyle,
  speechSupported,
  isDictating,
  dictationError,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('screen');
  const isRecordingOrPaused =
    recordingStatus === 'recording' || recordingStatus === 'paused';

  const maskPreviewPath = useMemo(() => getMaskPreviewSvgPath(cameraConfig), [cameraConfig]);

  const canvasAspect =
    canvasDimensions.height > 0 ? canvasDimensions.width / canvasDimensions.height : 16 / 9;

  const setMaskShape = (shape: MaskShape) => {
    onChangeCameraConfig((prev) => {
      const nextHeight =
        shape === 'circle' || shape === 'polygon'
          ? Math.min(0.85, prev.width * canvasAspect)
          : prev.height;
      return {
        ...prev,
        maskShape: shape,
        height: nextHeight,
        y: Math.min(prev.y, 1 - nextHeight),
      };
    });
  };

  const applyCameraAspect = (ratioW: number, ratioH: number) => {
    onChangeCameraConfig((prev) => {
      const targetHeight = Math.min(0.85, (prev.width * canvasAspect * ratioH) / ratioW);
      return {
        ...prev,
        height: targetHeight,
        y: Math.min(prev.y, 1 - targetHeight),
      };
    });
  };

  const setCameraScale = (normWidth: number) => {
    onChangeCameraConfig((prev) => {
      const currentAspect = prev.width > 0 ? prev.height / prev.width : canvasAspect;
      const newW = Math.max(0.1, Math.min(0.65, normWidth));
      const newH =
        prev.maskShape === 'circle' || prev.maskShape === 'polygon'
          ? Math.min(0.85, newW * canvasAspect)
          : Math.min(0.85, newW * currentAspect);
      return {
        ...prev,
        width: newW,
        height: newH,
        x: Math.min(prev.x, 1 - newW),
        y: Math.min(prev.y, 1 - newH),
      };
    });
  };

  const snapCamera = (pos: 'tl' | 'tr' | 'center' | 'bl' | 'br') => {
    const marginX = 0.03;
    const marginY = 0.04;
    onChangeCameraConfig((prev) => {
      switch (pos) {
        case 'tl':
          return { ...prev, x: marginX, y: marginY };
        case 'tr':
          return { ...prev, x: 1 - prev.width - marginX, y: marginY };
        case 'bl':
          return { ...prev, x: marginX, y: 1 - prev.height - marginY };
        case 'br':
          return {
            ...prev,
            x: 1 - prev.width - marginX,
            y: 1 - prev.height - marginY,
          };
        case 'center':
          return { ...prev, x: (1 - prev.width) / 2, y: (1 - prev.height) / 2 };
      }
    });
  };

  const applyPolygonPreset = (presetKey: Exclude<PolygonPreset, 'custom'>) => {
    const preset = POLYGON_PRESETS[presetKey];
    onChangeCameraConfig((prev) => ({
      ...prev,
      maskShape: 'polygon',
      polygonSides: preset.sides,
      polygonRotation: preset.rotation,
      polygonStarInset: preset.starInset,
      polygonCornerSmooth: preset.cornerSmooth,
      height: Math.min(0.85, prev.width * canvasAspect),
    }));
  };

  const applyCropAspectPreset = (ratioW: number, ratioH: number) => {
    const srcW = screenDimensions.width || 1920;
    const srcH = screenDimensions.height || 1080;
    const srcAspect = srcW / srcH;
    const targetAspect = ratioW / ratioH;

    let normW = 0.7;
    let normH = (normW * srcAspect) / targetAspect;
    if (normH > 0.85) {
      normH = 0.85;
      normW = (normH * targetAspect) / srcAspect;
    }
    onChangeCropArea({
      x: (1 - normW) / 2,
      y: (1 - normH) / 2,
      width: normW,
      height: normH,
    });
    if (hasScreenStream) {
      onToggleEditCrop(true);
    }
  };

  return (
    <aside className="w-full lg:w-[404px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#1E2432] bg-[#10141D] flex flex-col min-h-0">
      {/* Segmented Inspector Tabs */}
      <div className="p-3 border-b border-[#1E2432] shrink-0">
        <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#0B0E14] border border-[#1D2330]">
          {(
            [
              { id: 'screen', label: 'Pantalla', Icon: Monitor },
              { id: 'camera', label: 'Cámara', Icon: Camera },
              { id: 'audio', label: 'Audio', Icon: Mic },
              { id: 'subtitles', label: 'Subtít.', Icon: Captions },
              { id: 'output', label: 'Salida', Icon: Sliders },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center justify-center gap-1 py-2 px-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#1D2433] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Inspector Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {permissionError && (
          <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/30 text-xs text-rose-200 leading-relaxed">
            {permissionError}
          </div>
        )}

        {/* SCREEN TAB */}
        {activeTab === 'screen' && (
          <>
            <section className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Fuente de pantalla
                </h3>
                <p className="text-xs text-slate-400">
                  Elige pantalla completa, ventana o región personalizada
                </p>
              </div>

              {displayCaptureError && (
                <div className="p-3 rounded-lg bg-amber-950/50 border border-amber-500/30 space-y-2">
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
                      <span>Abrir en nueva pestaña</span>
                    </a>
                  )}
                </div>
              )}

              <div className="space-y-2">
                {(
                  [
                    {
                      id: 'monitor',
                      label: 'Pantalla completa',
                      desc: 'Captura todo el monitor seleccionado',
                      Icon: Monitor,
                    },
                    {
                      id: 'window',
                      label: 'Ventana o pestaña',
                      desc: 'Captura una aplicación o pestaña específica',
                      Icon: AppWindow,
                    },
                    {
                      id: 'area',
                      label: 'Área personalizada',
                      desc: 'Define un rectángulo de recorte sobre tu pantalla',
                      Icon: Crop,
                    },
                  ] as const
                ).map(({ id, label, desc, Icon }) => {
                  const active = captureMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onSelectCaptureMode(id, true)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors disabled:opacity-50 ${
                        active
                          ? 'bg-[#182030] border-blue-500 text-white'
                          : 'bg-[#0B0E14] border-[#202636] text-slate-300 hover:border-[#2E374D]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <Icon className="w-4 h-4 text-blue-400 shrink-0" />
                        <span>{label}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                        {desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRecordingOrPaused}
                  onClick={() => onStartScreenShare(captureMode)}
                  className="flex-1 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors disabled:opacity-40"
                >
                  {hasScreenStream ? 'Cambiar fuente compartida' : 'Seleccionar fuente'}
                </button>

                {hasScreenStream && !isRecordingOrPaused && (
                  <button
                    type="button"
                    onClick={onStopScreenShare}
                    className="p-2 rounded-lg bg-[#0B0E14] hover:bg-rose-950/60 border border-[#232A3A] hover:border-rose-500/40 text-slate-400 hover:text-rose-300 transition-colors"
                    title="Dejar de compartir pantalla"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {hasScreenStream && (
                <div className="p-3 rounded-lg bg-[#0B0E14] border border-[#1E2432] space-y-1 text-xs">
                  <div className="flex items-center justify-between text-slate-300">
                    <span>Fuente activa</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {screenDimensions.width} × {screenDimensions.height}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {screenSourceLabel || 'Captura de pantalla conectada'}
                  </p>
                </div>
              )}
            </section>

            {captureMode === 'area' && (
              <>
                <div className="border-t border-[#1E2432]" />
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100">
                      Recorte personalizado
                    </h3>
                    {hasScreenStream && !isRecordingOrPaused && (
                      <button
                        type="button"
                        onClick={() => onToggleEditCrop(!isEditingCrop)}
                        className="text-xs font-medium text-blue-400 hover:text-blue-300"
                      >
                        {isEditingCrop ? 'Aplicar recorte' : 'Editar en lienzo'}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: '16:9', w: 16, h: 9 },
                      { label: '4:3', w: 4, h: 3 },
                      { label: '1:1', w: 1, h: 1 },
                      { label: '9:16', w: 9, h: 16 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={isRecordingOrPaused}
                        onClick={() => applyCropAspectPreset(preset.w, preset.h)}
                        className="py-1.5 rounded-md bg-[#0B0E14] hover:bg-[#19202E] border border-[#222938] text-xs font-mono text-slate-200 transition-colors disabled:opacity-40"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-slate-400">
                    <div className="p-2 rounded bg-[#0B0E14] border border-[#1E2432]">
                      Ancho: {Math.round(cropArea.width * (screenDimensions.width || 1920))} px
                    </div>
                    <div className="p-2 rounded bg-[#0B0E14] border border-[#1E2432]">
                      Alto: {Math.round(cropArea.height * (screenDimensions.height || 1080))} px
                    </div>
                  </div>
                </section>
              </>
            )}
          </>
        )}

        {/* CAMERA TAB */}
        {activeTab === 'camera' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Superposición de cámara
                  </h3>
                  <p className="text-xs text-slate-400">
                    Arrastra o redimensiona en el lienzo
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={cameraConfig.enabled}
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({ ...prev, enabled: !prev.enabled }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    cameraConfig.enabled ? 'bg-blue-600' : 'bg-[#262E40]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      cameraConfig.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300">
                    Dispositivo de cámara
                  </label>
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                    title="Actualizar lista de cámaras"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Actualizar</span>
                  </button>
                </div>

                <select
                  value={cameraConfig.deviceId}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      deviceId: e.target.value,
                      enabled: true,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="">Cámara predeterminada</option>
                  {cameras.map((cam, idx) => (
                    <option key={cam.deviceId || idx} value={cam.deviceId}>
                      {cam.label || `Cámara ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({ ...prev, mirror: !prev.mirror }))
                  }
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    cameraConfig.mirror
                      ? 'bg-[#1D2536] border-blue-500/50 text-blue-300'
                      : 'bg-[#0B0E14] border-[#232A3A] text-slate-300 hover:text-white'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  <span>Voltear horizontal</span>
                </button>

                {cameras.length === 0 || !cameras.some((c) => c.label) ? (
                  <button
                    type="button"
                    onClick={onRequestPermissions}
                    className="text-xs text-blue-400 hover:text-blue-300 underline underline-offset-2"
                  >
                    Detectar etiquetas
                  </button>
                ) : null}
              </div>
            </section>

            <div className="border-t border-[#1E2432]" />

            {/* Mask Shape Section */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">
                  Máscara de cámara
                </h3>
                <svg viewBox="0 0 100 100" className="w-7 h-7 text-blue-400 shrink-0">
                  <path
                    d={maskPreviewPath}
                    fill="currentColor"
                    fillOpacity="0.2"
                    stroke="currentColor"
                    strokeWidth="5"
                  />
                </svg>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'circle', label: 'Circular' },
                    { id: 'rounded-rect', label: 'Cuadrada' },
                    { id: 'polygon', label: 'Polígono' },
                  ] as const
                ).map(({ id, label }) => {
                  const active = cameraConfig.maskShape === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setMaskShape(id)}
                      className={`py-2 px-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#1E2738] border-blue-500 text-white'
                          : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {cameraConfig.maskShape === 'rounded-rect' && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Redondez de esquinas</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {cameraConfig.cornerRadius}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={1}
                      value={cameraConfig.cornerRadius}
                      onChange={(e) =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          cornerRadius: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs text-slate-300 block">
                      Proporción del marco
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { label: '1:1', w: 1, h: 1 },
                        { label: '4:3', w: 4, h: 3 },
                        { label: '16:9', w: 16, h: 9 },
                      ].map((ar) => (
                        <button
                          key={ar.label}
                          type="button"
                          onClick={() => applyCameraAspect(ar.w, ar.h)}
                          className="py-1.5 rounded-md bg-[#0B0E14] hover:bg-[#19202E] border border-[#222938] text-xs font-mono text-slate-200 transition-colors"
                        >
                          {ar.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {cameraConfig.maskShape === 'polygon' && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      Object.keys(POLYGON_PRESETS) as Array<
                        Exclude<PolygonPreset, 'custom'>
                      >
                    ).map((key) => {
                      const p = POLYGON_PRESETS[key];
                      const isMatch =
                        cameraConfig.polygonSides === p.sides &&
                        Math.abs(cameraConfig.polygonStarInset - p.starInset) < 0.02;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => applyPolygonPreset(key)}
                          className={`py-1.5 px-2 rounded-md text-xs border transition-colors whitespace-nowrap ${
                            isMatch
                              ? 'bg-[#1D2638] border-blue-500/70 text-blue-200'
                              : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Número de lados</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {cameraConfig.polygonSides}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={1}
                      value={cameraConfig.polygonSides}
                      onChange={(e) =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          polygonSides: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Rotación</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {cameraConfig.polygonRotation}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={cameraConfig.polygonRotation}
                      onChange={(e) =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          polygonRotation: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Forma estrella (profundidad)</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {Math.round(cameraConfig.polygonStarInset * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.68}
                      step={0.02}
                      value={cameraConfig.polygonStarInset}
                      onChange={(e) =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          polygonStarInset: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Suavizado de vértices</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {Math.round(cameraConfig.polygonCornerSmooth * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.45}
                      step={0.01}
                      value={cameraConfig.polygonCornerSmooth}
                      onChange={(e) =>
                        onChangeCameraConfig((prev) => ({
                          ...prev,
                          polygonCornerSmooth: Number(e.target.value),
                        }))
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              )}
            </section>

            <div className="border-t border-[#1E2432]" />

            {/* Opacity, Size, Border, Snap */}
            <section className="space-y-3.5">
              <h3 className="text-sm font-semibold text-slate-100">
                Opacidad, tamaño y marco
              </h3>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Opacidad</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(cameraConfig.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.01}
                  value={cameraConfig.opacity}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      opacity: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Tamaño en lienzo</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(cameraConfig.width * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.6}
                  step={0.01}
                  value={cameraConfig.width}
                  onChange={(e) => setCameraScale(Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Grosor del borde</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {cameraConfig.borderWidth} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={cameraConfig.borderWidth}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      borderWidth: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider"
                />

                {cameraConfig.borderWidth > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    {BORDER_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        title={c.label}
                        onClick={() =>
                          onChangeCameraConfig((prev) => ({
                            ...prev,
                            borderColor: c.value,
                          }))
                        }
                        style={{ backgroundColor: c.value }}
                        className={`w-5 h-5 rounded-full border transition-transform ${
                          cameraConfig.borderColor === c.value
                            ? 'ring-2 ring-blue-400 ring-offset-2 ring-offset-[#10141D] scale-110'
                            : 'border-white/20'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 pt-1">
                <span className="text-xs text-slate-300 block">Alineación rápida</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      { id: 'tl', label: 'Sup. I' },
                      { id: 'tr', label: 'Sup. D' },
                      { id: 'center', label: 'Centro' },
                      { id: 'bl', label: 'Inf. I' },
                      { id: 'br', label: 'Inf. D' },
                    ] as const
                  ).map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => snapCamera(pos.id)}
                      className="py-1.5 px-1 rounded-md bg-[#0B0E14] hover:bg-[#19202E] border border-[#222938] text-[11px] text-slate-300 whitespace-nowrap transition-colors"
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {/* AUDIO TAB */}
        {activeTab === 'audio' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-slate-300" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Audio del equipo
                    </h3>
                    <p className="text-xs text-slate-400">
                      Sonido del sistema o pestaña
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audioConfig.systemAudioEnabled}
                  onClick={() =>
                    onChangeAudioConfig((prev) => ({
                      ...prev,
                      systemAudioEnabled: !prev.systemAudioEnabled,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    audioConfig.systemAudioEnabled ? 'bg-blue-600' : 'bg-[#262E40]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      audioConfig.systemAudioEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Nivel de entrada</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(audioConfig.systemVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  disabled={!audioConfig.systemAudioEnabled}
                  value={audioConfig.systemVolume}
                  onChange={(e) =>
                    onChangeAudioConfig((prev) => ({
                      ...prev,
                      systemVolume: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider disabled:opacity-40"
                />
                <div className="h-2 w-full rounded-full bg-[#0B0E14] border border-[#1E2432] overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-75"
                    style={{ width: `${Math.round(systemLevel * 100)}%` }}
                  />
                </div>
              </div>

              {hasScreenStream && !hasSystemAudioTrack && audioConfig.systemAudioEnabled && (
                <p className="text-xs text-amber-300/90 bg-amber-950/30 border border-amber-500/20 rounded-lg p-2.5 leading-relaxed">
                  La fuente compartida actual no incluye pista de audio. Al volver a elegir
                  pantalla o pestaña, marca la casilla &ldquo;Compartir audio del sistema&rdquo;.
                </p>
              )}
            </section>

            <div className="border-t border-[#1E2432]" />

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mic className="w-4 h-4 text-slate-300" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Micrófono
                    </h3>
                    <p className="text-xs text-slate-400">
                      Voz en tiempo real
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audioConfig.micEnabled}
                  onClick={() =>
                    onChangeAudioConfig((prev) => ({
                      ...prev,
                      micEnabled: !prev.micEnabled,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    audioConfig.micEnabled ? 'bg-blue-600' : 'bg-[#262E40]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      audioConfig.micEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-300">
                    Fuente de micrófono
                  </label>
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Actualizar</span>
                  </button>
                </div>

                <select
                  value={audioConfig.micDeviceId}
                  onChange={(e) =>
                    onChangeAudioConfig((prev) => ({
                      ...prev,
                      micDeviceId: e.target.value,
                      micEnabled: true,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="">Micrófono predeterminado</option>
                  {microphones.map((mic, idx) => (
                    <option key={mic.deviceId || idx} value={mic.deviceId}>
                      {mic.label || `Micrófono ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Ganancia de micrófono</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(audioConfig.micVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  disabled={!audioConfig.micEnabled}
                  value={audioConfig.micVolume}
                  onChange={(e) =>
                    onChangeAudioConfig((prev) => ({
                      ...prev,
                      micVolume: Number(e.target.value),
                    }))
                  }
                  className="w-full studio-slider disabled:opacity-40"
                />
                <div className="h-2 w-full rounded-full bg-[#0B0E14] border border-[#1E2432] overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-[width] duration-75"
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                  />
                </div>
              </div>

              {microphones.length === 0 || !microphones.some((m) => m.label) ? (
                <button
                  type="button"
                  onClick={onRequestPermissions}
                  className="w-full py-2 px-3 rounded-lg bg-[#182030] hover:bg-[#202B40] border border-[#2B364D] text-xs font-medium text-slate-200 transition-colors"
                >
                  Permitir micrófono y cámara para listar dispositivos
                </button>
              ) : null}
            </section>
          </>
        )}

        {/* OUTPUT TAB */}
        {activeTab === 'output' && (
          <>
            <section className="space-y-3.5">
              <h3 className="text-sm font-semibold text-slate-100">
                Calidad de grabación
              </h3>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Resolución del lienzo
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'native', label: 'Original' },
                      { id: '1080p', label: '1080p Full HD' },
                      { id: '720p', label: '720p HD' },
                      { id: '4k', label: '4K Ultra HD' },
                    ] as Array<{ id: ResolutionPreset; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() =>
                        onChangeOutputConfig((prev) => ({ ...prev, resolution: opt.id }))
                      }
                      className={`py-2 px-2.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-40 ${
                        outputConfig.resolution === opt.id
                          ? 'bg-[#1E2738] border-blue-500 text-white'
                          : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Fotogramas por segundo (FPS)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([24, 30, 60] as const).map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onChangeOutputConfig((prev) => ({ ...prev, fps }))}
                      className={`py-2 rounded-lg text-xs font-mono tabular-nums border transition-colors disabled:opacity-40 ${
                        outputConfig.fps === fps
                          ? 'bg-[#1E2738] border-blue-500 text-white'
                          : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {fps} fps
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Tasa de bits (Bitrate)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'standard', label: 'Estándar' },
                      { id: 'high', label: 'Alta' },
                      { id: 'studio', label: 'Estudio' },
                    ] as Array<{ id: BitratePreset; label: string }>
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() =>
                        onChangeOutputConfig((prev) => ({ ...prev, bitrate: b.id }))
                      }
                      className={`py-2 rounded-lg text-xs font-medium border transition-colors disabled:opacity-40 ${
                        outputConfig.bitrate === b.id
                          ? 'bg-[#1E2738] border-blue-500 text-white'
                          : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <div className="border-t border-[#1E2432]" />

            <section className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Formato nativo de grabación
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'webm', label: 'WebM (VP9)' },
                      { id: 'mp4', label: 'MP4 (H.264)' },
                    ] as const
                  ).map((fmt) => {
                    const mp4Supported =
                      typeof MediaRecorder !== 'undefined' &&
                      (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E,mp4a.40.2') ||
                        MediaRecorder.isTypeSupported('video/mp4'));
                    const disabled = isRecordingOrPaused || (fmt.id === 'mp4' && !mp4Supported);
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          onChangeOutputConfig((prev) => ({
                            ...prev,
                            preferredContainer: fmt.id,
                          }))
                        }
                        title={
                          fmt.id === 'mp4' && !mp4Supported
                            ? 'Tu navegador no soporta grabación directa en MP4; graba en WebM y convierte al exportar.'
                            : undefined
                        }
                        className={`py-2 px-2.5 rounded-lg text-xs font-medium border transition-colors disabled:opacity-40 ${
                          outputConfig.preferredContainer === fmt.id
                            ? 'bg-[#1E2738] border-blue-500 text-white'
                            : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Al terminar, podrás descargar el archivo original al instante o convertirlo
                  a otros formatos.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Cuenta atrás previa
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([0, 3, 5] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() =>
                        onChangeOutputConfig((prev) => ({
                          ...prev,
                          countdownSeconds: sec,
                        }))
                      }
                      className={`py-2 rounded-lg text-xs font-mono tabular-nums border transition-colors disabled:opacity-40 ${
                        outputConfig.countdownSeconds === sec
                          ? 'bg-[#1E2738] border-blue-500 text-white'
                          : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sec === 0 ? 'Sin espera' : `${sec} seg`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Fondo del lienzo
                </label>
                <div className="flex items-center gap-2.5">
                  {BACKDROP_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      onClick={() =>
                        onChangeOutputConfig((prev) => ({
                          ...prev,
                          canvasBackdrop: c.value,
                        }))
                      }
                      style={{ backgroundColor: c.value }}
                      className={`w-7 h-7 rounded-lg border transition-transform ${
                        outputConfig.canvasBackdrop === c.value
                          ? 'ring-2 ring-blue-400 ring-offset-2 ring-offset-[#10141D] scale-105'
                          : 'border-white/20'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
        {/* SUBTITLES TAB */}
        {activeTab === 'subtitles' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Dictado de voz y subtítulos
                  </h3>
                  <p className="text-xs text-slate-400">
                    Se editan tras grabar e incrustan al exportar
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={subtitleStyle.dictationEnabled}
                  onClick={() =>
                    onChangeSubtitleStyle((prev) => ({
                      ...prev,
                      dictationEnabled: !prev.dictationEnabled,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    subtitleStyle.dictationEnabled ? 'bg-blue-600' : 'bg-[#262E40]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      subtitleStyle.dictationEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Idioma de dictado y transcripción
                </label>
                <select
                  value={subtitleStyle.language}
                  onChange={(e) =>
                    onChangeSubtitleStyle((prev) => ({
                      ...prev,
                      language: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {SUBTITLE_LANGUAGES.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-xs text-slate-300">
                  Previsualizar estilo en el lienzo
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={subtitleStyle.showPreviewOnStage}
                  onClick={() =>
                    onChangeSubtitleStyle((prev) => ({
                      ...prev,
                      showPreviewOnStage: !prev.showPreviewOnStage,
                    }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    subtitleStyle.showPreviewOnStage ? 'bg-blue-600' : 'bg-[#262E40]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      subtitleStyle.showPreviewOnStage ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {isDictating && (
                <div className="px-3 py-2 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-200">
                  Dictado en vivo activo — capturando subtítulos sin incrustarlos aún.
                </div>
              )}

              {!speechSupported && subtitleStyle.dictationEnabled && (
                <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/20 rounded-lg p-2.5 leading-relaxed">
                  Tu navegador no expone dictado Web Speech en vivo. Al detener la
                  grabación podrás transcribir el audio localmente en el navegador con
                  Whisper sin APIs externas.
                </p>
              )}

              {dictationError && (
                <p className="text-[11px] text-amber-300/90 bg-amber-950/30 border border-amber-500/20 rounded-lg p-2.5 leading-relaxed">
                  {dictationError}
                </p>
              )}
            </section>

            <div className="border-t border-[#1E2432]" />

            <SubtitleStyleControls
              styleConfig={subtitleStyle}
              onChange={onChangeSubtitleStyle}
            />
          </>
        )}
      </div>
    </aside>
  );
};
