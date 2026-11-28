import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: ['Alt', 'R'], action: 'Iniciar o detener la grabación' },
  { keys: ['Alt', 'P'], action: 'Pausar o reanudar la grabación activa' },
  { keys: ['Alt', 'C'], action: 'Activar o desactivar la cámara' },
  { keys: ['Alt', 'M'], action: 'Silenciar o activar el micrófono' },
  { keys: ['Doble clic'], action: 'Centrar la cámara en el lienzo' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Atajos de teclado"
    >
      <div className="w-full max-w-md rounded-xl bg-[#10141D] border border-[#232A3A] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1E2432] flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-white">
            Atajos rápidos de estudio
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B2130]"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 divide-y divide-[#1A202D]">
          {SHORTCUTS.map((item) => (
            <div
              key={item.action}
              className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
            >
              <span className="text-xs text-slate-300">{item.action}</span>
              <div className="flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="px-2 py-1 rounded bg-[#0B0E14] border border-[#262E40] text-[11px] font-mono text-slate-200"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
