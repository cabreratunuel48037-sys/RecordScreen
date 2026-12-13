import React from 'react';
import {
  Camera,
  CameraOff,
  Captions,
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioConfig, CameraOverlayConfig, RecordingStatus } from '../types/studio';
import { formatDuration } from '../utils/formatters';

interface TransportBarProps {
  recordingStatus: RecordingStatus;
  elapsedMs: number;
  hasScreenStream: boolean;
  cameraConfig: CameraOverlayConfig;
  audioConfig: AudioConfig;
  dictationEnabled: boolean;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onToggleSystemAudio: () => void;
  onToggleDictation: () => void;
  onStartRecording: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
  onCancelCountdown: () => void;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  recordingStatus,
  elapsedMs,
  hasScreenStream,
  cameraConfig,
  audioConfig,
  dictationEnabled,
  onToggleCamera,
  onToggleMic,
  onToggleSystemAudio,
  onToggleDictation,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onStopRecording,
  onCancelCountdown,
}) => {
  const isRecording = recordingStatus === 'recording';
  const isPaused = recordingStatus === 'paused';
  const isCountdown = recordingStatus === 'countdown';
  const isActive = isRecording || isPaused;

  return (
    <div className="px-5 py-3 border-t border-[#1E2432] bg-[#10141D] flex flex-wrap items-center justify-between gap-4 shrink-0">
      {/* Left: Quick Source Toggles */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleCamera}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
            cameraConfig.enabled
              ? 'bg-[#1A2130] border-[#2C374F] text-slate-100'
              : 'bg-[#0B0E14] border-[#1E2432] text-slate-400 hover:text-slate-200'
          }`}
        >
          {cameraConfig.enabled ? (
            <Camera className="w-3.5 h-3.5 text-blue-400" />
          ) : (
            <CameraOff className="w-3.5 h-3.5" />
          )}
          <span>Cámara</span>
        </button>

        <button
          type="button"
          onClick={onToggleMic}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
            audioConfig.micEnabled
              ? 'bg-[#1A2130] border-[#2C374F] text-slate-100'
              : 'bg-[#0B0E14] border-[#1E2432] text-slate-400 hover:text-slate-200'
          }`}
        >
          {audioConfig.micEnabled ? (
            <Mic className="w-3.5 h-3.5 text-blue-400" />
          ) : (
            <MicOff className="w-3.5 h-3.5" />
          )}
          <span>Micrófono</span>
        </button>

        <button
          type="button"
          onClick={onToggleSystemAudio}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
            audioConfig.systemAudioEnabled
              ? 'bg-[#1A2130] border-[#2C374F] text-slate-100'
              : 'bg-[#0B0E14] border-[#1E2432] text-slate-400 hover:text-slate-200'
          }`}
        >
          {audioConfig.systemAudioEnabled ? (
            <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" />
          )}
          <span>Audio equipo</span>
        </button>

        <button
          type="button"
          onClick={onToggleDictation}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
            dictationEnabled
              ? 'bg-[#1A2130] border-[#2C374F] text-slate-100'
              : 'bg-[#0B0E14] border-[#1E2432] text-slate-400 hover:text-slate-200'
          }`}
          title="Activar o desactivar dictado de subtítulos"
        >
          <Captions className={`w-3.5 h-3.5 ${dictationEnabled ? 'text-amber-400' : ''}`} />
          <span>Subtítulos</span>
        </button>
      </div>

      {/* Center: Live Timecode & Recording State */}
      <div className="flex items-center gap-3">
        {isActive && (
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isRecording ? 'bg-rose-500 animate-pulse' : 'bg-amber-400'
            }`}
            aria-hidden="true"
          />
        )}
        <span className="font-mono text-lg font-medium tabular-nums text-slate-100 tracking-tight">
          {formatDuration(elapsedMs, true)}
        </span>
        <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
          {isRecording
            ? 'Grabando'
            : isPaused
              ? 'En pausa'
              : isCountdown
                ? 'Preparando...'
                : hasScreenStream
                  ? 'Listo para grabar'
                  : 'Esperando fuente'}
        </span>
      </div>

      {/* Right: Transport Actions */}
      <div className="flex items-center gap-2.5">
        {recordingStatus === 'idle' && (
          <button
            type="button"
            onClick={onStartRecording}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-white" />
            <span>{hasScreenStream ? 'Iniciar grabación' : 'Elegir fuente y grabar'}</span>
          </button>
        )}

        {isCountdown && (
          <button
            type="button"
            onClick={onCancelCountdown}
            className="px-4 py-2.5 rounded-lg bg-[#1E2433] hover:bg-[#272F42] text-slate-100 text-xs font-semibold whitespace-nowrap transition-colors"
          >
            Cancelar
          </button>
        )}

        {isActive && (
          <>
            {isRecording ? (
              <button
                type="button"
                onClick={onPauseRecording}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1C2230] hover:bg-[#252D3F] border border-[#2D364B] text-slate-100 text-xs font-semibold whitespace-nowrap transition-colors"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pausar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onResumeRecording}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold whitespace-nowrap transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Reanudar</span>
              </button>
            )}

            <button
              type="button"
              onClick={onStopRecording}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap transition-colors"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Detener</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
