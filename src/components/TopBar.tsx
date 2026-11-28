import React from 'react';
import { RecordingStatus, WorkspaceTab } from '../types/studio';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  clipCount: number;
  recordingStatus: RecordingStatus;
  hasScreenStream: boolean;
  onPrimaryAction: () => void;
  onOpenShortcuts: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  clipCount,
  recordingStatus,
  hasScreenStream,
  onPrimaryAction,
  onOpenShortcuts,
}) => {
  const isRecordingOrPaused =
    recordingStatus === 'recording' || recordingStatus === 'paused';

  const primaryLabel = isRecordingOrPaused
    ? 'Detener grabación'
    : recordingStatus === 'countdown'
      ? 'Cancelar cuenta atrás'
      : hasScreenStream
        ? 'Iniciar grabación'
        : 'Seleccionar pantalla';

  return (
    <header className="h-14 px-6 border-b border-[#1E2432] bg-[#0B0E14] flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Single-line Brand wordmark */}
      <a
        href="#estudio"
        onClick={(e) => {
          e.preventDefault();
          onSelectTab('studio');
        }}
        className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
      >
        Kroma Studio
      </a>

      {/* Zone 2: Clean single-line text navigation links */}
      <nav className="flex items-center gap-7 text-sm font-medium">
        <button
          type="button"
          onClick={() => onSelectTab('studio')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t ${
            activeTab === 'studio'
              ? 'text-white border-rose-500'
              : 'text-slate-400 border-transparent hover:text-slate-200'
          }`}
        >
          Estudio
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('library')}
          className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t ${
            activeTab === 'library'
              ? 'text-white border-rose-500'
              : 'text-slate-400 border-transparent hover:text-slate-200'
          }`}
        >
          <span>Grabaciones</span>
          {clipCount > 0 && (
            <span className="ml-1.5 font-mono tabular-nums text-xs text-slate-400">
              · {clipCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          className="py-1 whitespace-nowrap shrink-0 text-slate-400 hover:text-slate-200 border-b-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t"
        >
          Atajos
        </button>
      </nav>

      {/* Zone 3: Single primary CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onPrimaryAction}
          className={`px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14] ${
            isRecordingOrPaused
              ? 'bg-rose-600 hover:bg-rose-500 text-white focus-visible:ring-rose-500'
              : hasScreenStream
                ? 'bg-rose-600 hover:bg-rose-500 text-white focus-visible:ring-rose-500'
                : 'bg-slate-100 hover:bg-white text-slate-950 focus-visible:ring-slate-300'
          }`}
        >
          {primaryLabel}
        </button>
      </div>
    </header>
  );
};
