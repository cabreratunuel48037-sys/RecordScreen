export type CaptureMode = 'monitor' | 'window' | 'area';

export type MaskShape = 'circle' | 'rounded-rect' | 'polygon';

export type PolygonPreset =
  | 'triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star'
  | 'custom';

export type ResolutionPreset = 'native' | '1080p' | '720p' | '4k';

export type BitratePreset = 'standard' | 'high' | 'studio';

export type RecordingStatus = 'idle' | 'countdown' | 'recording' | 'paused';

export type ExportFormat = 'mp4' | 'webm' | 'mkv' | 'gif' | 'wav';

export type WorkspaceTab = 'studio' | 'library';

export type SubtitleVerticalPosition = 'top' | 'middle' | 'bottom';
export type SubtitleAlign = 'left' | 'center' | 'right';
export type SubtitleBgMode = 'none' | 'box' | 'word-highlight';
export type SubtitleAnimation =
  | 'none'
  | 'fade'
  | 'pop'
  | 'slide-up'
  | 'typewriter'
  | 'karaoke';

export interface SubtitleCue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
}

export interface SubtitleStyleConfig {
  dictationEnabled: boolean;
  language: string;
  showPreviewOnStage: boolean;
  position: SubtitleVerticalPosition;
  verticalOffsetPct: number; // 4 to 45 (% from edge or center)
  align: SubtitleAlign;
  maxWidthPct: number; // 40 to 95
  maxLines: number; // 1 to 6 rows max on screen at once
  fontFamily: string;
  fontSizePx: number; // reference size at 1080p height (24 to 96)
  fontWeight: 600 | 700 | 800;
  italic: boolean;
  uppercase: boolean;
  letterSpacingPx: number;
  color: string;
  useGradient: boolean;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number; // degrees
  outlineWidth: number; // 0 to 12
  outlineColor: string;
  shadowBlur: number; // 0 to 28
  shadowOffsetY: number; // 0 to 12
  shadowColor: string;
  extrusion3DDepth: number; // 0 to 12
  extrusion3DColor: string;
  bgMode: SubtitleBgMode;
  bgColor: string;
  bgOpacity: number; // 0.1 to 1
  bgRadius: number; // 0 to 24
  bgPaddingX: number; // 6 to 28
  bgPaddingY: number; // 4 to 18
  highlightTextColor: string;
  animation: SubtitleAnimation;
}

export interface CameraOverlayConfig {
  enabled: boolean;
  deviceId: string;
  /** Normalized 0..1 relative to output canvas width/height */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 0.1 to 1.0 */
  opacity: number;
  mirror: boolean;
  maskShape: MaskShape;
  /** 0 to 50 (% of min side) for rounded-rect */
  cornerRadius: number;
  /** 3 to 12 sides for polygon */
  polygonSides: number;
  /** -180 to 180 degrees */
  polygonRotation: number;
  /** 0 to 0.7 star inset depth */
  polygonStarInset: number;
  /** 0 to 0.45 vertex corner smoothing for polygons */
  polygonCornerSmooth: number;
  /** 0 to 12 px border on output */
  borderWidth: number;
  borderColor: string;
}

export interface CropArea {
  /** Normalized 0..1 relative to source screen video dimensions */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AudioConfig {
  micEnabled: boolean;
  micDeviceId: string;
  micVolume: number; // 0 to 1.5
  systemAudioEnabled: boolean;
  systemVolume: number; // 0 to 1.5
}

export interface OutputConfig {
  resolution: ResolutionPreset;
  fps: 24 | 30 | 60;
  bitrate: BitratePreset;
  countdownSeconds: 0 | 3 | 5;
  canvasBackdrop: string;
  preferredContainer: 'webm' | 'mp4';
}

export interface RecordedClip {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  mimeType: string;
  durationMs: number;
  width: number;
  height: number;
  createdAt: number;
  hasAudio: boolean;
  sizeBytes: number;
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyleConfig;
}

export interface MediaDeviceLists {
  cameras: MediaDeviceInfo[];
  microphones: MediaDeviceInfo[];
}
