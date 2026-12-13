import { ArrayBufferTarget as Mp4ArrayBufferTarget, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmArrayBufferTarget, Muxer as WebmMuxer } from 'webm-muxer';
import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { ExportFormat, RecordedClip, SubtitleCue, SubtitleStyleConfig } from '../types/studio';
import { findActiveCue, renderSubtitleCueOnCanvas } from './subtitleRenderer';

export interface ExportOptions {
  format: ExportFormat;
  fps?: number;
  gifWidth?: number;
  quality?: 'standard' | 'high';
  burnSubtitles?: boolean;
  subtitles?: SubtitleCue[];
  subtitleStyle?: SubtitleStyleConfig;
  onProgress?: (percent: number, stage: string) => void;
  signal?: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  extension: string;
  mimeType: string;
}

export interface FormatMetadata {
  id: ExportFormat;
  label: string;
  extension: string;
  description: string;
  badge: string;
}

export const EXPORT_FORMATS: FormatMetadata[] = [
  {
    id: 'mp4',
    label: 'MP4',
    extension: 'mp4',
    description: 'Compatible con macOS, Windows, iOS, YouTube y editores de video.',
    badge: 'H.264 / VP9',
  },
  {
    id: 'webm',
    label: 'WebM',
    extension: 'webm',
    description: 'Formato web ligero de alta eficiencia con códec VP9 y audio Opus.',
    badge: 'VP9 + Opus',
  },
  {
    id: 'mkv',
    label: 'MKV (Matroska)',
    extension: 'mkv',
    description: 'Contenedor flexible estándar para OBS, VLC y postproducción.',
    badge: 'Matroska',
  },
  {
    id: 'gif',
    label: 'GIF Animado',
    extension: 'gif',
    description: 'Clip animado sin audio ideal para documentación, chat y web.',
    badge: 'Animación',
  },
  {
    id: 'wav',
    label: 'Audio WAV',
    extension: 'wav',
    description: 'Extrae únicamente la pista de audio mezclada en formato PCM sin pérdida.',
    badge: 'Solo audio',
  },
];

export function selectBestRecordingMimeType(preferredFormat?: 'webm' | 'mp4'): string {
  const candidates =
    preferredFormat === 'mp4'
      ? [
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4;codecs=avc1,mp4a.40.2',
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm',
        ]
      : [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=h264,opus',
          'video/webm',
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4',
        ];

  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function makeEven(n: number): number {
  const rounded = Math.max(2, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

async function loadVideoElement(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('No se pudo cargar el video grabado para exportar.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onLoaded);
    video.addEventListener('error', onError);
  });

  if (!Number.isFinite(video.duration) || video.duration === 0) {
    video.currentTime = 1e6;
    await new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener('seeked', done);
        resolve();
      };
      video.addEventListener('seeked', done);
      setTimeout(done, 400);
    });
    video.currentTime = 0;
    await new Promise<void>((resolve) => {
      const done = () => {
        video.removeEventListener('seeked', done);
        resolve();
      };
      video.addEventListener('seeked', done);
      setTimeout(done, 400);
    });
  }

  return video;
}

async function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  if (Math.abs(video.currentTime - timeSec) < 0.004 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', finish);
      resolve();
    };
    video.addEventListener('seeked', finish);
    video.currentTime = Math.max(0, timeSec);
    setTimeout(finish, 1200);
  });
}

async function decodeClipAudio(blob: Blob): Promise<AudioBuffer | null> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    try {
      const arr = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      return decoded;
    } finally {
      await ctx.close().catch(() => undefined);
    }
  } catch {
    return null;
  }
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

async function encodeAudioWithEncoder(
  audioBuffer: AudioBuffer,
  audioCodec: 'aac' | 'opus',
  onChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void
): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined') return false;
  const codecString = audioCodec === 'aac' ? 'mp4a.40.2' : 'opus';
  const numberOfChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioCodec === 'opus' ? 48000 : audioBuffer.sampleRate;

  let workingBuffer = audioBuffer;
  if (audioBuffer.sampleRate !== sampleRate && typeof OfflineAudioContext !== 'undefined') {
    const offline = new OfflineAudioContext(
      numberOfChannels,
      Math.ceil(audioBuffer.duration * sampleRate),
      sampleRate
    );
    const src = offline.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(offline.destination);
    src.start(0);
    workingBuffer = await offline.startRendering();
  }

  const support = await AudioEncoder.isConfigSupported({
    codec: codecString,
    numberOfChannels,
    sampleRate: workingBuffer.sampleRate,
    bitrate: 128_000,
  });

  if (!support.supported) return false;

  const encoder = new AudioEncoder({
    output: (chunk, meta) => onChunk(chunk, meta),
    error: (err) => console.warn('AudioEncoder error:', err),
  });

  encoder.configure({
    codec: codecString,
    numberOfChannels,
    sampleRate: workingBuffer.sampleRate,
    bitrate: 128_000,
  });

  const frameSize = 1024;
  const totalFrames = workingBuffer.length;
  for (let offset = 0; offset < totalFrames; offset += frameSize) {
    const frames = Math.min(frameSize, totalFrames - offset);
    const planar = new Float32Array(frames * numberOfChannels);
    for (let ch = 0; ch < numberOfChannels; ch++) {
      const channelData = workingBuffer.getChannelData(ch);
      planar.set(channelData.subarray(offset, offset + frames), ch * frames);
    }
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate: workingBuffer.sampleRate,
      numberOfFrames: frames,
      numberOfChannels,
      timestamp: Math.round((offset / workingBuffer.sampleRate) * 1_000_000),
      data: planar,
    });
    encoder.encode(audioData);
    audioData.close();
  }

  await encoder.flush();
  encoder.close();
  return true;
}

async function transcodeWithWebCodecs(
  clip: RecordedClip,
  targetContainer: 'mp4' | 'webm' | 'mkv',
  fps: number,
  quality: 'standard' | 'high',
  burnSubtitles: boolean,
  subtitles: SubtitleCue[],
  subtitleStyle: SubtitleStyleConfig,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<Blob> {
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('Tu navegador no soporta WebCodecs VideoEncoder para procesar el video.');
  }

  // Ensure document fonts are loaded before rendering Canvas 2D subtitles
  if (burnSubtitles && subtitles.length > 0 && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  onProgress?.(4, 'Analizando pista de video...');
  const video = await loadVideoElement(clip.url);
  const width = makeEven(video.videoWidth || clip.width || 1280);
  const height = makeEven(video.videoHeight || clip.height || 720);
  const durationSec = Math.max(
    0.2,
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : clip.durationMs / 1000
  );

  const videoCodecCandidates: Array<{
    webcodecs: string;
    mp4Muxer: 'avc' | 'vp9' | 'av1';
    webmMuxer: 'V_VP9' | 'V_VP8' | 'V_AV1';
  }> =
    targetContainer === 'mp4'
      ? [
          { webcodecs: 'avc1.4d002a', mp4Muxer: 'avc', webmMuxer: 'V_VP9' },
          { webcodecs: 'avc1.42001f', mp4Muxer: 'avc', webmMuxer: 'V_VP9' },
          { webcodecs: 'vp09.00.10.08', mp4Muxer: 'vp9', webmMuxer: 'V_VP9' },
          { webcodecs: 'av01.0.08M.08', mp4Muxer: 'av1', webmMuxer: 'V_AV1' },
        ]
      : [
          { webcodecs: 'vp09.00.10.08', mp4Muxer: 'vp9', webmMuxer: 'V_VP9' },
          { webcodecs: 'vp8', mp4Muxer: 'vp9', webmMuxer: 'V_VP8' },
        ];

  const bitrate = quality === 'high' ? 8_000_000 : 4_000_000;
  let chosenCodec: (typeof videoCodecCandidates)[number] | null = null;

  for (const candidate of videoCodecCandidates) {
    const support = await VideoEncoder.isConfigSupported({
      codec: candidate.webcodecs,
      width,
      height,
      bitrate,
      framerate: fps,
    });
    if (support.supported) {
      chosenCodec = candidate;
      break;
    }
  }

  if (!chosenCodec) {
    throw new Error('No se encontró un códec de video compatible en este navegador.');
  }

  onProgress?.(10, 'Procesando pista de audio...');
  const audioBuffer = clip.hasAudio ? await decodeClipAudio(clip.blob) : null;

  let audioConfig:
    | { muxCodec: 'aac' | 'opus'; sampleRate: number; numberOfChannels: number }
    | undefined;
  if (audioBuffer && typeof AudioEncoder !== 'undefined') {
    const ch = Math.min(2, audioBuffer.numberOfChannels);
    const tryCodecs: Array<'aac' | 'opus'> =
      targetContainer === 'mp4' ? ['aac', 'opus'] : ['opus'];
    for (const ac of tryCodecs) {
      const sr = ac === 'opus' ? 48000 : audioBuffer.sampleRate;
      const sup = await AudioEncoder.isConfigSupported({
        codec: ac === 'aac' ? 'mp4a.40.2' : 'opus',
        numberOfChannels: ch,
        sampleRate: sr,
        bitrate: 128_000,
      });
      if (sup.supported) {
        audioConfig = { muxCodec: ac, sampleRate: sr, numberOfChannels: ch };
        break;
      }
    }
  }

  const mp4Muxer =
    targetContainer === 'mp4'
      ? new Mp4Muxer({
          target: new Mp4ArrayBufferTarget(),
          video: {
            codec: chosenCodec.mp4Muxer,
            width,
            height,
          },
          audio: audioConfig
            ? {
                codec: audioConfig.muxCodec,
                numberOfChannels: audioConfig.numberOfChannels,
                sampleRate: audioConfig.sampleRate,
              }
            : undefined,
          fastStart: 'in-memory',
          firstTimestampBehavior: 'offset',
        })
      : null;

  const webmMuxer =
    targetContainer !== 'mp4'
      ? new WebmMuxer({
          target: new WebmArrayBufferTarget(),
          video: {
            codec: chosenCodec.webmMuxer,
            width,
            height,
          },
          audio: audioConfig
            ? {
                codec: 'A_OPUS',
                numberOfChannels: audioConfig.numberOfChannels,
                sampleRate: audioConfig.sampleRate,
              }
            : undefined,
          firstTimestampBehavior: 'offset',
        })
      : null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
      if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      console.error('VideoEncoder error:', err);
    },
  });

  videoEncoder.configure({
    codec: chosenCodec.webcodecs,
    width,
    height,
    bitrate,
    framerate: fps,
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Error al inicializar contexto de dibujo.');

  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) {
      videoEncoder.close();
      throw new DOMException('Exportación cancelada', 'AbortError');
    }

    const t = Math.min(durationSec - 0.005, i / fps);
    await seekVideo(video, t);
    ctx.drawImage(video, 0, 0, width, height);

    if (burnSubtitles && subtitles.length > 0) {
      const timeMs = t * 1000;
      const cue = findActiveCue(subtitles, timeMs);
      if (cue) {
        renderSubtitleCueOnCanvas(ctx, width, height, cue, timeMs, subtitleStyle);
      }
    }

    const frame = new VideoFrame(canvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });
    const keyFrame = i % (fps * 2) === 0;
    videoEncoder.encode(frame, { keyFrame });
    frame.close();

    if (videoEncoder.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 8));
    }

    const pct = 15 + Math.round(((i + 1) / totalFrames) * 70);
    onProgress?.(
      pct,
      burnSubtitles && subtitles.length > 0
        ? `Incrustando subtítulos y codificando (${i + 1}/${totalFrames})...`
        : `Codificando fotograma ${i + 1} de ${totalFrames}...`
    );
  }

  await videoEncoder.flush();
  videoEncoder.close();

  if (audioBuffer && audioConfig) {
    onProgress?.(88, 'Mezclando pista de audio...');
    await encodeAudioWithEncoder(audioBuffer, audioConfig.muxCodec, (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
      if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
    });
  }

  onProgress?.(96, 'Empaquetando archivo final...');

  if (mp4Muxer) {
    mp4Muxer.finalize();
    return new Blob([mp4Muxer.target.buffer], { type: 'video/mp4' });
  }

  webmMuxer!.finalize();
  return new Blob([webmMuxer!.target.buffer], {
    type: targetContainer === 'mkv' ? 'video/x-matroska' : 'video/webm',
  });
}

async function exportGif(
  clip: RecordedClip,
  fps: number,
  targetWidth: number,
  burnSubtitles: boolean,
  subtitles: SubtitleCue[],
  subtitleStyle: SubtitleStyleConfig,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<Blob> {
  if (burnSubtitles && subtitles.length > 0 && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  onProgress?.(5, 'Preparando fotogramas para GIF...');
  const video = await loadVideoElement(clip.url);
  const srcW = video.videoWidth || clip.width || 1280;
  const srcH = video.videoHeight || clip.height || 720;
  const scale = Math.min(1, targetWidth / srcW);
  const width = makeEven(srcW * scale);
  const height = makeEven(srcH * scale);
  const durationSec = Math.max(
    0.2,
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : clip.durationMs / 1000
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No se pudo crear el lienzo para GIF.');

  const gif = GIFEncoder();
  const totalFrames = Math.max(1, Math.min(450, Math.ceil(durationSec * fps)));
  const delayMs = Math.round(1000 / fps);

  for (let i = 0; i < totalFrames; i++) {
    if (signal?.aborted) {
      throw new DOMException('Exportación cancelada', 'AbortError');
    }
    const t = Math.min(durationSec - 0.005, i / fps);
    await seekVideo(video, t);
    ctx.drawImage(video, 0, 0, width, height);

    if (burnSubtitles && subtitles.length > 0) {
      const timeMs = t * 1000;
      const cue = findActiveCue(subtitles, timeMs);
      if (cue) {
        renderSubtitleCueOnCanvas(ctx, width, height, cue, timeMs, subtitleStyle);
      }
    }

    const { data } = ctx.getImageData(0, 0, width, height);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, width, height, { palette, delay: delayMs });

    const pct = 10 + Math.round(((i + 1) / totalFrames) * 85);
    onProgress?.(pct, `Comprimiendo GIF (${i + 1}/${totalFrames})...`);
    if (i % 4 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress?.(98, 'Finalizando archivo GIF...');
  gif.finish();
  const bytes = gif.bytes();
  return new Blob(
    [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
    {
      type: 'image/gif',
    }
  );
}

export async function exportClipToFormat(
  clip: RecordedClip,
  options: ExportOptions
): Promise<ExportResult> {
  const {
    format,
    fps = 30,
    gifWidth = 720,
    quality = 'high',
    burnSubtitles = false,
    subtitles = clip.subtitles ?? [],
    subtitleStyle = clip.subtitleStyle,
    onProgress,
    signal,
  } = options;

  const shouldBurn = Boolean(burnSubtitles && subtitles.length > 0 && subtitleStyle);

  if (format === 'wav') {
    onProgress?.(20, 'Decodificando pista de audio...');
    const audioBuffer = await decodeClipAudio(clip.blob);
    if (!audioBuffer) {
      throw new Error('Esta grabación no contiene pistas de audio exportables.');
    }
    onProgress?.(75, 'Generando archivo WAV PCM...');
    const wavBlob = encodeWavFromAudioBuffer(audioBuffer);
    onProgress?.(100, 'Listo');
    return { blob: wavBlob, extension: 'wav', mimeType: 'audio/wav' };
  }

  if (format === 'gif') {
    const gifBlob = await exportGif(
      clip,
      Math.min(20, fps),
      gifWidth,
      shouldBurn,
      subtitles,
      subtitleStyle,
      onProgress,
      signal
    );
    onProgress?.(100, 'Listo');
    return { blob: gifBlob, extension: 'gif', mimeType: 'image/gif' };
  }

  // Instant direct download ONLY if container matches AND we don't need to burn subtitles
  if (!shouldBurn && format === 'webm' && clip.mimeType.includes('webm')) {
    onProgress?.(100, 'Listo');
    return { blob: clip.blob, extension: 'webm', mimeType: 'video/webm' };
  }

  if (!shouldBurn && format === 'mp4' && clip.mimeType.includes('mp4')) {
    onProgress?.(100, 'Listo');
    return { blob: clip.blob, extension: 'mp4', mimeType: 'video/mp4' };
  }

  const blob = await transcodeWithWebCodecs(
    clip,
    format,
    fps,
    quality,
    shouldBurn,
    subtitles,
    subtitleStyle,
    onProgress,
    signal
  );
  onProgress?.(100, 'Listo');
  const mimeMap: Record<'mp4' | 'webm' | 'mkv', string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mkv: 'video/x-matroska',
  };
  return {
    blob,
    extension: format,
    mimeType: mimeMap[format],
  };
}
