import {
  avif,
  dng,
  encode,
  extension,
  gainMapJpeg,
  hdrMime,
  jxl,
  psd,
  tiff,
  tiff16,
  tiff32f,
  watermark,
} from './encoders';
import type { HdrTransfer } from './colorOutput';
import { exportSource } from './develop';
import { renderPhoto } from './renderer';
import { getSuggestedExportName } from './imageLoader';
import { applyOutputSharpening, formatExportTemplate } from './enhance';
import type { EditState, PhotoMeta } from '../types/editor';

export type ExportFormat =
  | typeof psd
  | typeof tiff
  | typeof tiff16
  | typeof tiff32f
  | typeof dng
  | typeof hdrMime
  | typeof avif
  | typeof jxl
  | typeof gainMapJpeg
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp';

function stripInvalidFileChars(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) continue;
    const ch = raw[i];
    if ('/\\:*?"<>|'.includes(ch)) continue;
    out += ch;
  }
  return out;
}

export function sanitizeDownloadName(raw: string, extWithDot: string): string {
  const cleaned = stripInvalidFileChars(raw)
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .trim();
  const base =
    cleaned
      .replace(/\.[^/.]+$/, '')
      .trim()
      .slice(0, 120) || 'photo-edited';
  return `${base}${extWithDot}`;
}

export const EXPORT_FORMATS: Array<{ id: ExportFormat; label: string }> = [
  { id: 'image/jpeg', label: 'JPEG' },
  { id: gainMapJpeg, label: 'HDR JPEG' },
  { id: 'image/png', label: 'PNG' },
  { id: 'image/webp', label: 'WebP' },
  { id: avif, label: 'AVIF' },
  { id: jxl, label: 'JXL' },
  { id: tiff, label: 'TIFF' },
  { id: tiff16, label: 'TIFF 16' },
  { id: tiff32f, label: 'Float TIFF' },
  { id: dng, label: 'DNG' },
  { id: hdrMime, label: 'HDR' },
  { id: psd, label: 'Flat PSD' },
];

export function probeUnsupportedFormats(): Set<string> {
  const probe = document.createElement('canvas');
  probe.width = probe.height = 4;
  return new Set(
    ['image/webp', avif, jxl].filter((mime) => {
      try {
        return !probe.toDataURL(mime).startsWith('data:' + mime + ';');
      } catch {
        return true;
      }
    }),
  );
}

export function isLossyFormat(format: ExportFormat): boolean {
  return (
    format === 'image/jpeg' ||
    format === gainMapJpeg ||
    format === 'image/webp' ||
    format === avif ||
    format === jxl
  );
}

export type ExportRunParams = {
  blob: Blob;
  meta: PhotoMeta;
  bitmap: ImageBitmap;
  editState: EditState;
  width: number;
  height: number;
  format: ExportFormat;
  transfer: HdrTransfer;
  sharpen: 'none' | 'low' | 'standard' | 'high';
  mark: string;
  quality: number;
  limitKb: string;
  fileName: string;
  onProgress: (text: string) => void;
};

export type ExportRunResult =
  { ok: true; blob: Blob; finalName: string } | { ok: false; error: string };

export async function runPhotoExport(params: ExportRunParams): Promise<ExportRunResult> {
  const {
    blob: snapBlob,
    meta: snapMeta,
    bitmap: snapBitmap,
    editState: snapState,
    width,
    height,
    format,
    transfer,
    sharpen,
    mark,
    quality,
    limitKb,
    fileName,
    onProgress,
  } = params;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;

  // Full-resolution render using the exact same pipeline as preview
  renderPhoto({
    source: await exportSource(snapBlob, snapMeta, snapState, snapBitmap),
    target: outCanvas,
    editState: snapState,
    width,
    height,
    includeCrop: true,
    includeText: true,
    fillBackground: format === 'image/jpeg' || format === gainMapJpeg ? '#FFFFFF' : undefined,
  });

  onProgress('Encoding…');

  applyOutputSharpening(outCanvas, sharpen);
  watermark(outCanvas, mark);
  let blob = await encode(outCanvas, format, quality, { transfer });
  const maxKb = Number(limitKb);
  if (Number.isFinite(maxKb) && maxKb > 0 && isLossyFormat(format)) {
    const max = maxKb * 1024;
    for (let q = quality - 5; blob && blob.size > max && q >= 5; q -= 5) {
      blob = await encode(outCanvas, format, q, { transfer });
    }
    if (blob && blob.size > max) {
      return { ok: false, error: 'Reduce the dimensions or increase the file size limit.' };
    }
  }
  if (!blob) {
    return {
      ok: false,
      error:
        "Couldn't encode the image at this size. Try choosing a smaller long edge or another format.",
    };
  }

  const actualMime = blob.type;
  if ((format === 'image/webp' || format === avif || format === jxl) && actualMime !== format) {
    return {
      ok: false,
      error: 'This browser could not encode that format. Choose PNG or JPEG.',
    };
  }
  const expectedExt = extension(format);
  const expandedName = formatExportTemplate(
    fileName.trim() || getSuggestedExportName(snapMeta.name, actualMime),
    { name: snapMeta.name, filter: snapState.filter?.id ?? 'original' },
  );
  return {
    ok: true,
    blob,
    finalName: sanitizeDownloadName(expandedName, expectedExt),
  };
}
