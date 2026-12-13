import { SubtitleCue, SubtitleStyleConfig } from '../types/studio';

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleConfig = {
  dictationEnabled: true,
  language: 'es-ES',
  showPreviewOnStage: true,
  position: 'bottom',
  verticalOffsetPct: 8,
  align: 'center',
  maxWidthPct: 80,
  fontFamily: 'Montserrat',
  fontSizePx: 46,
  fontWeight: 800,
  italic: false,
  uppercase: false,
  letterSpacingPx: 0,
  color: '#FFFFFF',
  useGradient: false,
  gradientFrom: '#FDE047',
  gradientTo: '#FB7185',
  gradientAngle: 90,
  outlineWidth: 5,
  outlineColor: '#0B0E14',
  shadowBlur: 12,
  shadowOffsetY: 4,
  shadowColor: 'rgba(0, 0, 0, 0.85)',
  extrusion3DDepth: 0,
  extrusion3DColor: '#1E293B',
  bgMode: 'none',
  bgColor: '#0B0E14',
  bgOpacity: 0.78,
  bgRadius: 12,
  bgPaddingX: 16,
  bgPaddingY: 8,
  highlightTextColor: '#FACC15',
  animation: 'karaoke',
};

export interface SubtitlePreset {
  id: string;
  label: string;
  patch: Partial<SubtitleStyleConfig>;
}

export const SUBTITLE_STYLE_PRESETS: SubtitlePreset[] = [
  {
    id: 'creator',
    label: 'Creador Impacto',
    patch: {
      fontFamily: 'Montserrat',
      fontSizePx: 48,
      fontWeight: 800,
      uppercase: true,
      italic: false,
      color: '#FFFFFF',
      useGradient: false,
      outlineWidth: 6,
      outlineColor: '#090D16',
      shadowBlur: 10,
      shadowOffsetY: 4,
      shadowColor: 'rgba(0,0,0,0.9)',
      extrusion3DDepth: 4,
      extrusion3DColor: '#0F172A',
      bgMode: 'word-highlight',
      bgColor: '#2563EB',
      bgOpacity: 0.95,
      bgRadius: 10,
      highlightTextColor: '#FFFFFF',
      animation: 'karaoke',
    },
  },
  {
    id: 'cinema',
    label: 'Cine Clásico',
    patch: {
      fontFamily: 'DM Sans',
      fontSizePx: 38,
      fontWeight: 600,
      uppercase: false,
      italic: false,
      color: '#F8FAFC',
      useGradient: false,
      outlineWidth: 2,
      outlineColor: '#000000',
      shadowBlur: 6,
      shadowOffsetY: 2,
      shadowColor: 'rgba(0,0,0,0.85)',
      extrusion3DDepth: 0,
      bgMode: 'box',
      bgColor: '#000000',
      bgOpacity: 0.72,
      bgRadius: 8,
      highlightTextColor: '#F8FAFC',
      animation: 'fade',
    },
  },
  {
    id: 'gradient-pop',
    label: 'Degradado Pop',
    patch: {
      fontFamily: 'Anton',
      fontSizePx: 54,
      fontWeight: 700,
      uppercase: true,
      italic: false,
      useGradient: true,
      gradientFrom: '#38BDF8',
      gradientTo: '#F472B6',
      gradientAngle: 90,
      outlineWidth: 5,
      outlineColor: '#0B0E14',
      shadowBlur: 18,
      shadowOffsetY: 4,
      shadowColor: 'rgba(56,189,248,0.45)',
      extrusion3DDepth: 3,
      extrusion3DColor: '#1E1B4B',
      bgMode: 'none',
      highlightTextColor: '#FDE047',
      animation: 'pop',
    },
  },
  {
    id: '3d-comic',
    label: '3D Urbano',
    patch: {
      fontFamily: 'Bangers',
      fontSizePx: 56,
      fontWeight: 700,
      uppercase: false,
      italic: false,
      color: '#FDE047',
      useGradient: false,
      outlineWidth: 6,
      outlineColor: '#090D16',
      shadowBlur: 4,
      shadowOffsetY: 2,
      shadowColor: 'rgba(0,0,0,0.8)',
      extrusion3DDepth: 7,
      extrusion3DColor: '#E11D48',
      bgMode: 'none',
      highlightTextColor: '#FFFFFF',
      animation: 'slide-up',
    },
  },
  {
    id: 'editorial',
    label: 'Editorial Serif',
    patch: {
      fontFamily: 'Playfair Display',
      fontSizePx: 44,
      fontWeight: 700,
      uppercase: false,
      italic: true,
      color: '#FFFFFF',
      useGradient: false,
      outlineWidth: 0,
      shadowBlur: 14,
      shadowOffsetY: 3,
      shadowColor: 'rgba(0,0,0,0.9)',
      extrusion3DDepth: 0,
      bgMode: 'box',
      bgColor: '#0F172A',
      bgOpacity: 0.65,
      bgRadius: 14,
      highlightTextColor: '#FBBF24',
      animation: 'typewriter',
    },
  },
];

export const SUBTITLE_FONTS = [
  { label: 'Montserrat (Moderna)', value: 'Montserrat' },
  { label: 'Anton (Impacto)', value: 'Anton' },
  { label: 'Oswald (Condensada)', value: 'Oswald' },
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans' },
  { label: 'DM Sans (Limpia)', value: 'DM Sans' },
  { label: 'Playfair Display (Editorial)', value: 'Playfair Display' },
  { label: 'Bangers (Urbana)', value: 'Bangers' },
  { label: 'JetBrains Mono (Código)', value: 'JetBrains Mono' },
];

export const SUBTITLE_LANGUAGES = [
  { label: 'Español (España)', value: 'es-ES' },
  { label: 'Español (Latinoamérica)', value: 'es-419' },
  { label: 'Español (México)', value: 'es-MX' },
  { label: 'English (US)', value: 'en-US' },
  { label: 'English (UK)', value: 'en-GB' },
  { label: 'Português (Brasil)', value: 'pt-BR' },
  { label: 'Français', value: 'fr-FR' },
  { label: 'Deutsch', value: 'de-DE' },
  { label: 'Italiano', value: 'it-IT' },
];

function hexToRgba(hexOrRgba: string, alphaOverride?: number): string {
  if (hexOrRgba.startsWith('rgba') || hexOrRgba.startsWith('rgb')) {
    return hexOrRgba;
  }
  const clean = hexOrRgba.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const a = alphaOverride ?? 1;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}

interface WordToken {
  text: string;
  index: number;
  width: number;
}

interface WrappedLine {
  words: WordToken[];
  totalWidth: number;
}

function measureWordWithSpacing(
  ctx: CanvasRenderingContext2D,
  word: string,
  letterSpacing: number
): number {
  if (letterSpacing === 0) return ctx.measureText(word).width;
  let w = 0;
  for (let i = 0; i < word.length; i++) {
    w += ctx.measureText(word[i]).width;
    if (i < word.length - 1) w += letterSpacing;
  }
  return w;
}

function drawTextWithSpacing(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  mode: 'fill' | 'stroke'
) {
  if (letterSpacing === 0) {
    if (mode === 'fill') ctx.fillText(text, x, y);
    else ctx.strokeText(text, x, y);
    return;
  }
  let cursorX = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (mode === 'fill') ctx.fillText(ch, cursorX, y);
    else ctx.strokeText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + letterSpacing;
  }
}

export function findActiveCue(
  cues: SubtitleCue[],
  timeMs: number
): SubtitleCue | null {
  for (let i = cues.length - 1; i >= 0; i--) {
    const c = cues[i];
    if (timeMs >= c.startMs && timeMs <= c.endMs) {
      return c;
    }
  }
  return null;
}

/**
 * Renders a single subtitle cue (or preview text) onto any CanvasRenderingContext2D
 * with identical styling across live preview, editor preview, and exported video.
 */
export function renderSubtitleCueOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  cue: { text: string; startMs: number; endMs: number },
  currentTimeMs: number,
  style: SubtitleStyleConfig
): void {
  const rawText = cue.text.trim();
  if (!rawText) return;

  const scale = canvasHeight / 1080;
  const fontSize = Math.max(14, Math.round(style.fontSizePx * scale));
  const letterSpacing = style.letterSpacingPx * scale;
  const lineHeight = fontSize * 1.28;
  const maxWidth = canvasWidth * (style.maxWidthPct / 100);

  const fontStyle = style.italic ? 'italic ' : '';
  const fontString = `${fontStyle}${style.fontWeight} ${fontSize}px "${style.fontFamily}", "DM Sans", sans-serif`;

  ctx.save();
  ctx.font = fontString;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const displayText = style.uppercase ? rawText.toUpperCase() : rawText;
  const rawWords = displayText.split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) {
    ctx.restore();
    return;
  }

  // Compute cue animation progress
  const cueDuration = Math.max(200, cue.endMs - cue.startMs);
  const elapsed = Math.max(0, currentTimeMs - cue.startMs);
  const progress = Math.max(0, Math.min(1, elapsed / cueDuration));

  let globalAlpha = 1;
  let animScale = 1;
  let animOffsetY = 0;

  if (style.animation === 'fade') {
    const fadeWindow = Math.min(220, cueDuration * 0.25);
    const fadeIn = Math.min(1, elapsed / fadeWindow);
    const fadeOut = Math.min(1, Math.max(0, (cue.endMs - currentTimeMs) / fadeWindow));
    globalAlpha = Math.min(fadeIn, fadeOut);
  } else if (style.animation === 'pop') {
    const t = Math.min(1, elapsed / 180);
    // Elastic settle
    animScale = t < 1 ? 0.72 + 0.34 * Math.sin((t * Math.PI) / 1.4) : 1;
    globalAlpha = Math.min(1, elapsed / 90);
  } else if (style.animation === 'slide-up') {
    const t = Math.min(1, elapsed / 200);
    const eased = 1 - Math.pow(1 - t, 3);
    animOffsetY = (1 - eased) * 26 * scale;
    globalAlpha = eased;
  }

  // Determine visible words for typewriter / active word index for karaoke
  const visibleWordCount =
    style.animation === 'typewriter'
      ? Math.max(1, Math.ceil(progress * rawWords.length))
      : rawWords.length;

  const activeWordIndex =
    style.animation === 'karaoke'
      ? Math.min(rawWords.length - 1, Math.floor(progress * rawWords.length))
      : -1;

  const spaceWidth = Math.max(fontSize * 0.28, ctx.measureText(' ').width + letterSpacing);

  // Word wrap
  const lines: WrappedLine[] = [];
  let currentLineWords: WordToken[] = [];
  let currentLineWidth = 0;

  for (let i = 0; i < visibleWordCount; i++) {
    const wordText = rawWords[i];
    const wordW = measureWordWithSpacing(ctx, wordText, letterSpacing);
    const nextWidth =
      currentLineWords.length === 0 ? wordW : currentLineWidth + spaceWidth + wordW;

    if (currentLineWords.length > 0 && nextWidth > maxWidth) {
      lines.push({ words: currentLineWords, totalWidth: currentLineWidth });
      currentLineWords = [{ text: wordText, index: i, width: wordW }];
      currentLineWidth = wordW;
    } else {
      currentLineWords.push({ text: wordText, index: i, width: wordW });
      currentLineWidth = nextWidth;
    }
  }
  if (currentLineWords.length > 0) {
    lines.push({ words: currentLineWords, totalWidth: currentLineWidth });
  }

  const totalBlockHeight = lines.length * lineHeight;
  const maxLineWidth = Math.max(...lines.map((l) => l.totalWidth));

  // Anchor X
  const sideMargin = canvasWidth * 0.06;
  const anchorX =
    style.align === 'left'
      ? sideMargin
      : style.align === 'right'
        ? canvasWidth - sideMargin
        : canvasWidth / 2;

  // Anchor Y (center of subtitle block)
  const offsetPx = canvasHeight * (style.verticalOffsetPct / 100);
  let blockTopY = 0;
  if (style.position === 'top') {
    blockTopY = offsetPx;
  } else if (style.position === 'middle') {
    blockTopY = canvasHeight / 2 - totalBlockHeight / 2 + (offsetPx - canvasHeight * 0.08);
  } else {
    blockTopY = canvasHeight - offsetPx - totalBlockHeight;
  }
  blockTopY += animOffsetY;

  const blockCenterY = blockTopY + totalBlockHeight / 2;

  ctx.globalAlpha = Math.max(0, Math.min(1, globalAlpha));

  if (animScale !== 1) {
    ctx.translate(anchorX, blockCenterY);
    ctx.scale(animScale, animScale);
    ctx.translate(-anchorX, -blockCenterY);
  }

  const padX = style.bgPaddingX * scale;
  const padY = style.bgPaddingY * scale;
  const bgRadius = style.bgRadius * scale;

  // Draw full-cue background box
  if (style.bgMode === 'box') {
    const boxW = maxLineWidth + padX * 2;
    const boxH = totalBlockHeight + padY * 2 - (lineHeight - fontSize) * 0.35;
    const boxX =
      style.align === 'left'
        ? anchorX - padX
        : style.align === 'right'
          ? anchorX - maxLineWidth - padX
          : anchorX - boxW / 2;
    const boxY = blockTopY - padY * 0.7;

    ctx.save();
    ctx.fillStyle = hexToRgba(style.bgColor, style.bgOpacity);
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, bgRadius);
    ctx.fill();
    ctx.restore();
  }

  // Prepare text gradient if enabled
  const rad = (style.gradientAngle * Math.PI) / 180;
  const gradHalfW = maxLineWidth / 2 || 100;
  const gradHalfH = totalBlockHeight / 2 || 40;
  const gx0 = anchorX - Math.cos(rad) * gradHalfW;
  const gy0 = blockCenterY - Math.sin(rad) * gradHalfH;
  const gx1 = anchorX + Math.cos(rad) * gradHalfW;
  const gy1 = blockCenterY + Math.sin(rad) * gradHalfH;
  const textGradient = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
  textGradient.addColorStop(0, style.gradientFrom);
  textGradient.addColorStop(1, style.gradientTo);

  const extrudeDepth = Math.round(style.extrusion3DDepth * scale);
  const outlineW = style.outlineWidth * scale;

  // Render line by line, word by word
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    const lineY = blockTopY + lineIdx * lineHeight + lineHeight / 2;
    let cursorX =
      style.align === 'left'
        ? anchorX
        : style.align === 'right'
          ? anchorX - line.totalWidth
          : anchorX - line.totalWidth / 2;

    for (let wIdx = 0; wIdx < line.words.length; wIdx++) {
      const word = line.words[wIdx];
      const isHighlightedWord =
        activeWordIndex >= 0 && word.index === activeWordIndex;

      // Word highlight pill background
      if (
        style.bgMode === 'word-highlight' &&
        (isHighlightedWord || style.animation !== 'karaoke')
      ) {
        const pillPadX = padX * 0.55;
        const pillPadY = padY * 0.45;
        const pillX = cursorX - pillPadX;
        const pillY = lineY - fontSize * 0.54 - pillPadY;
        const pillW = word.width + pillPadX * 2;
        const pillH = fontSize * 1.08 + pillPadY * 2;

        ctx.save();
        ctx.fillStyle = hexToRgba(style.bgColor, style.bgOpacity);
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, bgRadius);
        ctx.fill();
        ctx.restore();
      }

      // 1. 3D Extrusion layers
      if (extrudeDepth > 0) {
        ctx.save();
        ctx.fillStyle = style.extrusion3DColor;
        ctx.strokeStyle = style.extrusion3DColor;
        ctx.lineWidth = outlineW;
        for (let d = extrudeDepth; d >= 1; d--) {
          const ox = cursorX + d * 0.7;
          const oy = lineY + d;
          if (outlineW > 0) {
            drawTextWithSpacing(ctx, word.text, ox, oy, letterSpacing, 'stroke');
          }
          drawTextWithSpacing(ctx, word.text, ox, oy, letterSpacing, 'fill');
        }
        ctx.restore();
      }

      // 2. Shadow + Outline
      if (outlineW > 0) {
        ctx.save();
        if (style.shadowBlur > 0 || style.shadowOffsetY > 0) {
          ctx.shadowColor = style.shadowColor;
          ctx.shadowBlur = style.shadowBlur * scale;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = style.shadowOffsetY * scale;
        }
        ctx.strokeStyle = style.outlineColor;
        ctx.lineWidth = outlineW * 2;
        drawTextWithSpacing(ctx, word.text, cursorX, lineY, letterSpacing, 'stroke');
        ctx.restore();
      }

      // 3. Main fill (with shadow if no outline)
      ctx.save();
      if (outlineW <= 0 && (style.shadowBlur > 0 || style.shadowOffsetY > 0)) {
        ctx.shadowColor = style.shadowColor;
        ctx.shadowBlur = style.shadowBlur * scale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = style.shadowOffsetY * scale;
      }

      if (isHighlightedWord && style.bgMode !== 'word-highlight') {
        ctx.fillStyle = style.highlightTextColor;
      } else if (isHighlightedWord && style.bgMode === 'word-highlight') {
        ctx.fillStyle = style.highlightTextColor;
      } else {
        ctx.fillStyle = style.useGradient ? textGradient : style.color;
      }

      drawTextWithSpacing(ctx, word.text, cursorX, lineY, letterSpacing, 'fill');
      ctx.restore();

      cursorX += word.width + spaceWidth;
    }
  }

  ctx.restore();
}

function formatSrtTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3600000);
  const m = Math.floor((safe % 3600000) / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const rem = safe % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(
    2,
    '0'
  )},${String(rem).padStart(3, '0')}`;
}

export function cuesToSrt(cues: SubtitleCue[]): string {
  return cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}\n${cue.text.trim()}`
    )
    .join('\n\n');
}
