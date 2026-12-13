import { pipeline } from '@huggingface/transformers';
import { SubtitleCue } from '../types/studio';
import { splitTextIntoSubtitleCues } from './subtitleRenderer';

type AsrChunk = {
  text: string;
  timestamp: [number | null, number | null];
};

type AsrOutput = {
  text?: string;
  chunks?: AsrChunk[];
};

type AsrPipeline = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<AsrOutput>;

let cachedPipelinePromise: Promise<AsrPipeline> | null = null;
let cachedDevice: 'webgpu' | 'wasm' | null = null;

function mapBcp47ToWhisperLang(lang: string): string {
  const code = lang.split('-')[0].toLowerCase();
  const map: Record<string, string> = {
    es: 'spanish',
    en: 'english',
    pt: 'portuguese',
    fr: 'french',
    de: 'german',
    it: 'italian',
  };
  return map[code] || 'spanish';
}

async function extractMono16kAudio(blob: Blob): Promise<Float32Array> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Tu navegador no soporta AudioContext para procesar audio.');
  }

  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    const arr = await blob.arrayBuffer();
    decoded = await ctx.decodeAudioData(arr);
  } finally {
    await ctx.close().catch(() => undefined);
  }

  const targetSampleRate = 16000;
  const targetLength = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
  const offline = new OfflineAudioContext(1, targetLength, targetSampleRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

async function getWhisperPipeline(
  onProgress?: (percent: number, stage: string) => void
): Promise<AsrPipeline> {
  if (cachedPipelinePromise) {
    return cachedPipelinePromise;
  }

  const hasWebGpu =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as unknown as { gpu?: unknown }).gpu);
  const device: 'webgpu' | 'wasm' = hasWebGpu ? 'webgpu' : 'wasm';
  cachedDevice = device;

  const loadWithDevice = async (dev: 'webgpu' | 'wasm') => {
    const createPipeline = pipeline as unknown as (
      task: string,
      model: string,
      opts: Record<string, unknown>
    ) => Promise<AsrPipeline>;

    return createPipeline('automatic-speech-recognition', 'onnx-community/whisper-tiny', {
      device: dev,
      dtype: dev === 'webgpu' ? 'fp32' : 'q8',
      progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
        if (info.status === 'progress' && typeof info.progress === 'number') {
          const pct = Math.min(70, Math.round(info.progress * 0.7));
          onProgress?.(pct, `Descargando modelo Whisper local (${Math.round(info.progress)}%)...`);
        } else if (info.status === 'ready') {
          onProgress?.(72, 'Modelo Whisper listo en navegador...');
        }
      },
    });
  };

  cachedPipelinePromise = loadWithDevice(device).catch(async (err) => {
    if (device === 'webgpu') {
      cachedDevice = 'wasm';
      return loadWithDevice('wasm');
    }
    cachedPipelinePromise = null;
    throw err;
  });

  return cachedPipelinePromise;
}

export async function transcribeBlobWithBrowserWhisper(
  blob: Blob,
  language: string,
  durationMs: number,
  onProgress?: (percent: number, stage: string) => void
): Promise<SubtitleCue[]> {
  onProgress?.(5, 'Preparando pista de audio (16 kHz)...');
  const audioData = await extractMono16kAudio(blob);

  onProgress?.(12, 'Cargando Whisper en tu navegador...');
  const transcriber = await getWhisperPipeline(onProgress);

  onProgress?.(
    78,
    `Transcribiendo audio localmente (${cachedDevice === 'webgpu' ? 'WebGPU' : 'WASM'})...`
  );

  const result = await transcriber(audioData, {
    language: mapBcp47ToWhisperLang(language),
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
  });

  onProgress?.(96, 'Generando líneas de subtítulos...');

  const chunks = result.chunks ?? [];
  if (chunks.length > 0) {
    const cues: SubtitleCue[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i];
      const text = ch.text?.trim() ?? '';
      if (!text) continue;
      const startSec = ch.timestamp?.[0] ?? 0;
      const endSec =
        ch.timestamp?.[1] ??
        (chunks[i + 1]?.timestamp?.[0] ?? Math.min(durationMs / 1000, startSec + 3.5));

      const startMs = Math.max(0, Math.round(startSec * 1000));
      const endMs = Math.max(startMs + 350, Math.round(endSec * 1000));
      cues.push(...splitTextIntoSubtitleCues(text, startMs, endMs, 9, `whisper-${i}`));
    }
    onProgress?.(100, 'Transcripción completada');
    return cues;
  }

  const fallbackText = result.text?.trim();
  if (!fallbackText) {
    onProgress?.(100, 'Sin voz detectada');
    return [];
  }

  onProgress?.(100, 'Transcripción completada');
  return splitTextIntoSubtitleCues(
    fallbackText,
    0,
    Math.max(1500, durationMs),
    9,
    'whisper'
  );
}
