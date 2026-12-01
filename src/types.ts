export type ImageSource = 'local' | 'capture' | 'sample';

export type AppView = 'viewer' | 'annotate' | 'source';

export type OcrLang = 'chi_sim+eng' | 'eng';

export type AnnotationTool =
  | 'select'
  | 'rect'
  | 'ellipse'
  | 'arrow'
  | 'pen'
  | 'text'
  | 'step'
  | 'mosaic'
  | 'blur'
  | 'highlighter'
  | 'spotlight';

export interface Point {
  x: number;
  y: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BaseAnnotation {
  id: string;
  color: string;
  strokeWidth: number;
}

export interface RectAnnotation extends BaseAnnotation {
  type: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  filled?: boolean;
}

export interface EllipseAnnotation extends BaseAnnotation {
  type: 'ellipse';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ArrowAnnotation extends BaseAnnotation {
  type: 'arrow';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PenAnnotation extends BaseAnnotation {
  type: 'pen';
  points: Point[];
}

export interface HighlighterAnnotation extends BaseAnnotation {
  type: 'highlighter';
  points: Point[];
}

export interface TextAnnotation extends BaseAnnotation {
  type: 'text';
  x: number;
  y: number;
  text: string;
  fontSize: number;
}

export interface StepAnnotation extends BaseAnnotation {
  type: 'step';
  x: number;
  y: number;
  number: number;
  radius: number;
}

export interface MosaicAnnotation extends BaseAnnotation {
  type: 'mosaic';
  x: number;
  y: number;
  width: number;
  height: number;
  blockSize: number;
}

export interface BlurAnnotation extends BaseAnnotation {
  type: 'blur';
  x: number;
  y: number;
  width: number;
  height: number;
  blurRadius: number;
}

export interface SpotlightAnnotation extends BaseAnnotation {
  type: 'spotlight';
  x: number;
  y: number;
  width: number;
  height: number;
}

export type AnnotationItem =
  | RectAnnotation
  | EllipseAnnotation
  | ArrowAnnotation
  | PenAnnotation
  | HighlighterAnnotation
  | TextAnnotation
  | StepAnnotation
  | MosaicAnnotation
  | BlurAnnotation
  | SpotlightAnnotation;

export interface OcrLine {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
}

export interface OcrState {
  status: 'idle' | 'loading' | 'recognizing' | 'ready' | 'error';
  progress: number;
  statusText: string;
  lang: OcrLang;
  roi: CropRect | null;
  fullText: string;
  lines: OcrLine[];
  error?: string;
}

export interface GalleryItem {
  id: string;
  name: string;
  source: ImageSource;
  dataUrl: string;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  createdAt: number;
  annotations: AnnotationItem[];
  ocr: OcrState;
}

export type ExportFormat = 'png' | 'jpeg' | 'webp';

export interface ExportOptions {
  format: ExportFormat;
  quality: number;
  scale: 1 | 2;
  backdrop: boolean;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}
