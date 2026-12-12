import { validateImageInput } from './reportHelpers';

export interface ProcessedImage {
  imageBase64: string;
  mimeType: string;
  previewDataUrl: string;
  thumbnailDataUrl: string;
  fileName: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk diproses.'));
    img.src = src;
  });
}

function renderResizedDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number,
): string {
  const { naturalWidth, naturalHeight } = img;
  const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan kanvas gambar.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(blob);
  });
}

export async function processImageFile(file: File): Promise<ProcessedImage> {
  const check = validateImageInput(file.type, file.size);
  if (!check.valid) {
    throw new Error(check.error ?? 'File gambar tidak valid.');
  }

  const rawDataUrl = await readBlobAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const previewDataUrl = renderResizedDataUrl(img, 1400, 0.86);
  const thumbnailDataUrl = renderResizedDataUrl(img, 320, 0.72);
  const imageBase64 = previewDataUrl.split(',')[1] ?? '';

  return {
    imageBase64,
    mimeType: 'image/jpeg',
    previewDataUrl,
    thumbnailDataUrl,
    fileName: file.name,
  };
}

export async function processImageFromUrl(url: string, label: string): Promise<ProcessedImage> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Gagal memuat gambar contoh bawaan.');
  }
  const blob = await response.blob();
  const rawDataUrl = await readBlobAsDataUrl(blob);
  const img = await loadImageElement(rawDataUrl);

  const previewDataUrl = renderResizedDataUrl(img, 1400, 0.86);
  const thumbnailDataUrl = renderResizedDataUrl(img, 320, 0.72);
  const imageBase64 = previewDataUrl.split(',')[1] ?? '';

  return {
    imageBase64,
    mimeType: 'image/jpeg',
    previewDataUrl,
    thumbnailDataUrl,
    fileName: label.startsWith('Contoh:') ? label : `${label}.jpg`,
  };
}
