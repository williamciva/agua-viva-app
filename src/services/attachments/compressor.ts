import type { AllowedAttachmentMimeType, AttachmentEntityType } from '@/services/supabase';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  DEFAULT_IMAGE_QUALITY,
  MAX_ATTACHMENT_BYTES,
  MAX_IMAGE_DIMENSION,
  type PreparedAttachmentPayload,
} from './types';

export function getExtensionForMimeType(mimeType: AllowedAttachmentMimeType): string {
  switch (mimeType) {
    case 'image/webp':
      return 'webp';
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'application/pdf':
      return 'pdf';
  }
}

export function buildAttachmentStoragePath(params: {
  readonly periodId: string;
  readonly entityType: AttachmentEntityType;
  readonly entityId: string;
  readonly attachmentId: string;
  readonly mimeType: AllowedAttachmentMimeType;
}): string {
  const ext = getExtensionForMimeType(params.mimeType);
  return `${params.periodId}/${params.entityType}/${params.entityId}/${params.attachmentId}.${ext}`;
}

export function formatFileSizePtBr(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(0)} KB`;
  }
  return `${(kb / 1024).toFixed(2).replace('.', ',')} MB`;
}

export function isMimeTypeAllowedForEntity(
  mimeType: string,
  entityType: AttachmentEntityType,
): mimeType is AllowedAttachmentMimeType {
  const allowed: readonly string[] =
    entityType === 'reading' ? ALLOWED_IMAGE_MIME_TYPES : ALLOWED_DOCUMENT_MIME_TYPES;
  return allowed.includes(mimeType);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Validates and compresses attachments client-side before upload:
 * - PDFs (allowed only for 'cost' and 'payment'): checked against 2 MB ceiling.
 * - Images: resized to max 1280px and encoded as WebP (fallback JPEG) within 2 MB.
 */
export async function prepareAttachmentFile(
  file: File,
  entityType: AttachmentEntityType,
): Promise<PreparedAttachmentPayload> {
  if (!isMimeTypeAllowedForEntity(file.type, entityType)) {
    throw new Error(
      entityType === 'reading'
        ? 'Para leituras de hidrômetro, envie apenas imagens (WebP, JPEG ou PNG).'
        : 'Formato não suportado. Envie imagens (WebP, JPEG, PNG) ou PDF.',
    );
  }

  if (file.type === 'application/pdf') {
    if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
      throw new Error('O PDF excede o limite máximo de 2 MB.');
    }
    return {
      blob: file,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      width: null,
      height: null,
    };
  }

  const image = await loadImageFromFile(file);
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(image.width, image.height));
  const targetWidth = Math.max(1, Math.round(image.width * scale));
  const targetHeight = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (ctx === null) {
    throw new Error('Contexto 2D do navegador indisponível para compressão da imagem.');
  }
  ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

  const tryEncode = async (quality: number): Promise<PreparedAttachmentPayload | null> => {
    const webpBlob = await canvasToBlob(canvas, 'image/webp', quality);
    if (webpBlob !== null && webpBlob.type === 'image/webp') {
      return {
        blob: webpBlob,
        mimeType: 'image/webp',
        sizeBytes: webpBlob.size,
        width: targetWidth,
        height: targetHeight,
      };
    }

    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', quality);
    if (jpegBlob !== null) {
      return {
        blob: jpegBlob,
        mimeType: 'image/jpeg',
        sizeBytes: jpegBlob.size,
        width: targetWidth,
        height: targetHeight,
      };
    }

    return null;
  };

  let encoded = await tryEncode(DEFAULT_IMAGE_QUALITY);
  if (encoded !== null && encoded.sizeBytes > MAX_ATTACHMENT_BYTES) {
    encoded = await tryEncode(0.55);
  }

  if (encoded === null) {
    throw new Error('Falha ao comprimir imagem no navegador.');
  }

  if (encoded.sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw new Error('Mesmo após compressão, a imagem excede o limite de 2 MB.');
  }

  return encoded;
}
