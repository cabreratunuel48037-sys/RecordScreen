import React, { useState } from 'react';
import { Download, Edit3, Trash2, Video } from 'lucide-react';
import { RecordedClip } from '../types/studio';
import { formatBytes, formatDuration } from '../utils/formatters';

interface LibraryViewProps {
  clips: RecordedClip[];
  onExportClip: (clip: RecordedClip) => void;
  onRenameClip: (id: string, name: string) => void;
  onDeleteClip: (id: string) => void;
  onGoToStudio: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  clips,
  onExportClip,
  onRenameClip,
  onDeleteClip,
  onGoToStudio,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  if (clips.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-[#0C0F16]">
        <div className="max-w-md w-full text-center p-8 rounded-xl bg-[#10141D] border border-[#1E2432]">
          <div className="w-11 h-11 rounded-lg bg-[#171D2B] border border-[#242D42] flex items-center justify-center mx-auto text-slate-300">
            <Video className="w-5 h-5" />
          </div>
          <h2 className="mt-4 font-display text-base font-semibold text-white">
            Aún no hay grabaciones en esta sesión
          </h2>
          <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
            Graba tu pantalla, cámara y audio en el estudio. Tus tomas aparecerán aquí
            para previsualizarlas y exportarlas a MP4, WebM, MKV, GIF o WAV.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-950 text-xs font-semibold transition-colors"
          >
            Volver al estudio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 lg:p-8 bg-[#0C0F16]">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-semibold text-white">
              Grabaciones de la sesión
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              {clips.length}{' '}
              {clips.length === 1 ? 'toma disponible' : 'tomas disponibles'} · Exporta
              directamente a cualquier formato compatible
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToStudio}
            className="px-4 py-2 rounded-lg bg-[#181E2B] hover:bg-[#21293A] border border-[#273145] text-xs font-medium text-slate-100 whitespace-nowrap transition-colors"
          >
            Nueva grabación
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {clips.map((clip) => (
            <article
              key={clip.id}
              className="rounded-xl bg-[#10141D] border border-[#1E2432] overflow-hidden flex flex-col"
            >
              <div className="aspect-video bg-black border-b border-[#1E2432]">
                <video
                  src={clip.url}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div>
                  {editingId === clip.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (draftName.trim()) {
                          onRenameClip(clip.id, draftName.trim());
                        }
                        setEditingId(null);
                      }}
                    >
                      <input
                        type="text"
                        autoFocus
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => {
                          if (draftName.trim()) {
                            onRenameClip(clip.id, draftName.trim());
                          }
                          setEditingId(null);
                        }}
                        className="w-full px-2.5 py-1 rounded bg-[#0B0E14] border border-blue-500 text-sm text-white focus:outline-none"
                      />
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-100 truncate">
                        {clip.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(clip.id);
                          setDraftName(clip.name);
                        }}
                        className="p-1 rounded text-slate-400 hover:text-slate-200"
                        title="Renombrar"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                    <span>{formatDuration(clip.durationMs)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {clip.width}×{clip.height}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(clip.sizeBytes)}</span>
                    {clip.subtitles?.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{clip.subtitles.length} subtít.</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#1A202D]">
                  <button
                    type="button"
                    onClick={() => onExportClip(clip)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Subtítulos y exportar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteClip(clip.id)}
                    className="p-2 rounded-lg bg-[#161B26] hover:bg-rose-950/60 border border-[#232A3A] hover:border-rose-500/40 text-slate-400 hover:text-rose-300 transition-colors"
                    title="Eliminar grabación"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
