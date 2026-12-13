import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Sparkles,
} from 'lucide-react';
import {
  SubtitleAlign,
  SubtitleAnimation,
  SubtitleBgMode,
  SubtitleStyleConfig,
  SubtitleVerticalPosition,
} from '../types/studio';
import {
  SUBTITLE_FONTS,
  SUBTITLE_STYLE_PRESETS,
} from '../utils/subtitleRenderer';

interface SubtitleStyleControlsProps {
  styleConfig: SubtitleStyleConfig;
  onChange: (updater: (prev: SubtitleStyleConfig) => SubtitleStyleConfig) => void;
}

const QUICK_COLORS = [
  '#FFFFFF',
  '#FACC15',
  '#38BDF8',
  '#FB7185',
  '#34D399',
  '#0B0E14',
];

export const SubtitleStyleControls: React.FC<SubtitleStyleControlsProps> = ({
  styleConfig,
  onChange,
}) => {
  const update = <K extends keyof SubtitleStyleConfig>(
    key: K,
    value: SubtitleStyleConfig[K]
  ) => {
    onChange((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-4">
      {/* Style Presets */}
      <section className="space-y-2">
        <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-blue-400" />
          <span>Estilos predefinidos</span>
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {SUBTITLE_STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange((prev) => ({ ...prev, ...preset.patch }))}
              className="py-1.5 px-2.5 rounded-lg bg-[#0B0E14] hover:bg-[#19202E] border border-[#222938] text-xs text-slate-200 text-left truncate transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      <div className="border-t border-[#1E2432]" />

      {/* Position & Alignment */}
      <section className="space-y-3">
        <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
          Posición y alineación
        </h4>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'top', label: 'Arriba' },
              { id: 'middle', label: 'Centro' },
              { id: 'bottom', label: 'Abajo' },
            ] as Array<{ id: SubtitleVerticalPosition; label: string }>
          ).map((pos) => (
            <button
              key={pos.id}
              type="button"
              onClick={() => update('position', pos.id)}
              className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors ${
                styleConfig.position === pos.id
                  ? 'bg-[#1E2738] border-blue-500 text-white'
                  : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
              }`}
            >
              {pos.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Alineación</span>
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0B0E14] border border-[#222938]">
              {(
                [
                  { id: 'left', Icon: AlignLeft, title: 'Izquierda' },
                  { id: 'center', Icon: AlignCenter, title: 'Centro' },
                  { id: 'right', Icon: AlignRight, title: 'Derecha' },
                ] as Array<{ id: SubtitleAlign; Icon: typeof AlignLeft; title: string }>
              ).map(({ id, Icon, title }) => (
                <button
                  key={id}
                  type="button"
                  title={title}
                  onClick={() => update('align', id)}
                  className={`py-1.5 flex items-center justify-center rounded-md transition-colors ${
                    styleConfig.align === id
                      ? 'bg-[#1D2433] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Margen vertical</span>
              <span className="font-mono tabular-nums text-slate-300">
                {styleConfig.verticalOffsetPct}%
              </span>
            </div>
            <input
              type="range"
              min={3}
              max={40}
              step={1}
              value={styleConfig.verticalOffsetPct}
              onChange={(e) => update('verticalOffsetPct', Number(e.target.value))}
              className="w-full studio-slider mt-2"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Ancho máximo del bloque</span>
            <span className="font-mono tabular-nums text-slate-400">
              {styleConfig.maxWidthPct}%
            </span>
          </div>
          <input
            type="range"
            min={40}
            max={95}
            step={1}
            value={styleConfig.maxWidthPct}
            onChange={(e) => update('maxWidthPct', Number(e.target.value))}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Máximo de filas en pantalla</span>
            <span className="font-mono tabular-nums text-slate-400">
              {styleConfig.maxLines} {styleConfig.maxLines === 1 ? 'fila' : 'filas'}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5].map((lines) => (
              <button
                key={lines}
                type="button"
                onClick={() => update('maxLines', lines)}
                className={`py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                  styleConfig.maxLines === lines
                    ? 'bg-[#1E2738] border-blue-500 text-white'
                    : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
                }`}
              >
                {lines}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="border-t border-[#1E2432]" />

      {/* Typography & Size */}
      <section className="space-y-3">
        <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
          Fuente y tamaño
        </h4>

        <select
          value={styleConfig.fontFamily}
          onChange={(e) => update('fontFamily', e.target.value)}
          className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
        >
          {SUBTITLE_FONTS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Tamaño de letra</span>
            <span className="font-mono tabular-nums text-slate-400">
              {styleConfig.fontSizePx} px
            </span>
          </div>
          <input
            type="range"
            min={24}
            max={96}
            step={1}
            value={styleConfig.fontSizePx}
            onChange={(e) => update('fontSizePx', Number(e.target.value))}
            className="w-full studio-slider"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() =>
              update('fontWeight', styleConfig.fontWeight === 800 ? 600 : 800)
            }
            className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors ${
              styleConfig.fontWeight >= 700
                ? 'bg-[#1D2536] border-blue-500/60 text-blue-200'
                : 'bg-[#0B0E14] border-[#222938] text-slate-400'
            }`}
          >
            Negrita
          </button>
          <button
            type="button"
            onClick={() => update('italic', !styleConfig.italic)}
            className={`py-1.5 px-2 rounded-lg text-xs italic border transition-colors ${
              styleConfig.italic
                ? 'bg-[#1D2536] border-blue-500/60 text-blue-200'
                : 'bg-[#0B0E14] border-[#222938] text-slate-400'
            }`}
          >
            Cursiva
          </button>
          <button
            type="button"
            onClick={() => update('uppercase', !styleConfig.uppercase)}
            className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors ${
              styleConfig.uppercase
                ? 'bg-[#1D2536] border-blue-500/60 text-blue-200'
                : 'bg-[#0B0E14] border-[#222938] text-slate-400'
            }`}
          >
            MAYÚS
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Espaciado de letras</span>
            <span className="font-mono tabular-nums text-slate-400">
              {styleConfig.letterSpacingPx} px
            </span>
          </div>
          <input
            type="range"
            min={-2}
            max={10}
            step={0.5}
            value={styleConfig.letterSpacingPx}
            onChange={(e) => update('letterSpacingPx', Number(e.target.value))}
            className="w-full studio-slider"
          />
        </div>
      </section>

      <div className="border-t border-[#1E2432]" />

      {/* Color & Gradient */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
            Color y degradado
          </h4>
          <button
            type="button"
            onClick={() => update('useGradient', !styleConfig.useGradient)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
              styleConfig.useGradient
                ? 'bg-[#1D2536] border-blue-500/60 text-blue-200'
                : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
            }`}
          >
            {styleConfig.useGradient ? 'Degradado activo' : 'Color sólido'}
          </button>
        </div>

        {!styleConfig.useGradient ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {QUICK_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => update('color', c)}
                  style={{ backgroundColor: c }}
                  className={`w-5 h-5 rounded-full border ${
                    styleConfig.color.toUpperCase() === c
                      ? 'ring-2 ring-blue-400 ring-offset-2 ring-offset-[#10141D]'
                      : 'border-white/20'
                  }`}
                />
              ))}
            </div>
            <input
              type="color"
              value={styleConfig.color}
              onChange={(e) => update('color', e.target.value)}
              className="w-7 h-7 rounded bg-transparent border-0 cursor-pointer"
              title="Color personalizado"
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0B0E14] border border-[#222938] text-xs text-slate-300">
                <span>Inicio</span>
                <input
                  type="color"
                  value={styleConfig.gradientFrom}
                  onChange={(e) => update('gradientFrom', e.target.value)}
                  className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0B0E14] border border-[#222938] text-xs text-slate-300">
                <span>Fin</span>
                <input
                  type="color"
                  value={styleConfig.gradientTo}
                  onChange={(e) => update('gradientTo', e.target.value)}
                  className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Ángulo del degradado</span>
                <span className="font-mono tabular-nums text-slate-400">
                  {styleConfig.gradientAngle}°
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={15}
                value={styleConfig.gradientAngle}
                onChange={(e) => update('gradientAngle', Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}
      </section>

      <div className="border-t border-[#1E2432]" />

      {/* Text Effects: Outline, Shadow, 3D */}
      <section className="space-y-3">
        <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
          Efectos de texto
        </h4>

        {/* Outline */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Contorno (Outline)</span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums text-slate-400">
                {styleConfig.outlineWidth} px
              </span>
              <input
                type="color"
                value={styleConfig.outlineColor}
                onChange={(e) => update('outlineColor', e.target.value)}
                className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                title="Color del contorno"
              />
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={styleConfig.outlineWidth}
            onChange={(e) => update('outlineWidth', Number(e.target.value))}
            className="w-full studio-slider"
          />
        </div>

        {/* Shadow / Glow */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Sombra / Resplandor</span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums text-slate-400">
                {styleConfig.shadowBlur} px
              </span>
              <input
                type="color"
                value={
                  styleConfig.shadowColor.startsWith('#')
                    ? styleConfig.shadowColor
                    : '#000000'
                }
                onChange={(e) => update('shadowColor', e.target.value)}
                className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                title="Color de sombra o neón"
              />
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={28}
            step={1}
            value={styleConfig.shadowBlur}
            onChange={(e) => update('shadowBlur', Number(e.target.value))}
            className="w-full studio-slider"
          />
        </div>

        {/* 3D Extrusion */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">Efecto 3D (Extrusión)</span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums text-slate-400">
                {styleConfig.extrusion3DDepth} px
              </span>
              <input
                type="color"
                value={styleConfig.extrusion3DColor}
                onChange={(e) => update('extrusion3DColor', e.target.value)}
                className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                title="Color de profundidad 3D"
              />
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={1}
            value={styleConfig.extrusion3DDepth}
            onChange={(e) => update('extrusion3DDepth', Number(e.target.value))}
            className="w-full studio-slider"
          />
        </div>
      </section>

      <div className="border-t border-[#1E2432]" />

      {/* Highlight / Background Box */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
            Fondo y resaltado
          </h4>
          <span className="text-[11px] font-mono text-slate-400">
            {styleConfig.bgMode === 'none' || styleConfig.bgOpacity <= 0.005
              ? '100% transparente'
              : `${Math.round(styleConfig.bgOpacity * 100)}% opacidad`}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'none', label: 'Sin fondo' },
              { id: 'box', label: 'Caja' },
              { id: 'word-highlight', label: 'Palabra' },
            ] as Array<{ id: SubtitleBgMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  bgMode: m.id,
                  bgOpacity:
                    m.id === 'none'
                      ? 0
                      : prev.bgOpacity <= 0.01
                        ? 0.78
                        : prev.bgOpacity,
                }))
              }
              className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors ${
                styleConfig.bgMode === m.id
                  ? 'bg-[#1E2738] border-blue-500 text-white'
                  : 'bg-[#0B0E14] border-[#222938] text-slate-400 hover:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {styleConfig.bgMode !== 'none' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0B0E14] border border-[#222938] text-xs text-slate-300">
                <span>Color fondo</span>
                <input
                  type="color"
                  value={styleConfig.bgColor}
                  onChange={(e) => update('bgColor', e.target.value)}
                  className="w-6 h-6 bg-transparent border-0 cursor-pointer"
                />
              </label>

              <div className="px-2.5 py-1.5 rounded-lg bg-[#0B0E14] border border-[#222938] space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Opacidad</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(styleConfig.bgOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={styleConfig.bgOpacity}
                  onChange={(e) => update('bgOpacity', Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Redondez del fondo</span>
                <span className="font-mono tabular-nums text-slate-400">
                  {styleConfig.bgRadius} px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={styleConfig.bgRadius}
                onChange={(e) => update('bgRadius', Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Relleno X</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {styleConfig.bgPaddingX} px
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={28}
                  step={1}
                  value={styleConfig.bgPaddingX}
                  onChange={(e) => update('bgPaddingX', Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Relleno Y</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {styleConfig.bgPaddingY} px
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={20}
                  step={1}
                  value={styleConfig.bgPaddingY}
                  onChange={(e) => update('bgPaddingY', Number(e.target.value))}
                  className="w-full studio-slider"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="border-t border-[#1E2432]" />

      {/* Animation */}
      <section className="space-y-3">
        <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
          Animación de subtítulos
        </h4>

        <select
          value={styleConfig.animation}
          onChange={(e) => update('animation', e.target.value as SubtitleAnimation)}
          className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#232A3A] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
        >
          <option value="karaoke">Karaoke (resalta palabra hablada)</option>
          <option value="pop">Pop (rebote de entrada)</option>
          <option value="slide-up">Deslizar hacia arriba</option>
          <option value="fade">Aparición suave (Fade)</option>
          <option value="typewriter">Máquina de escribir</option>
          <option value="none">Sin animación</option>
        </select>

        {styleConfig.animation === 'karaoke' && (
          <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#222938] text-xs text-slate-300">
            <span>Color de palabra activa</span>
            <input
              type="color"
              value={styleConfig.highlightTextColor}
              onChange={(e) => update('highlightTextColor', e.target.value)}
              className="w-6 h-6 bg-transparent border-0 cursor-pointer"
            />
          </label>
        )}
      </section>
    </div>
  );
};
