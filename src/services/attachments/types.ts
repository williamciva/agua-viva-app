import type {
  AllowedAttachmentMimeType,
  AttachmentEntityType,
  AttachmentRole,
  Database,
} from '@/services/supabase';

export const ATTACHMENTS_BUCKET = 'attachments';
export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024; // 2 MB (2097152 bytes)
export const MAX_IMAGE_DIMENSION = 1280;
export const DEFAULT_IMAGE_QUALITY = 0.75;
export const SIGNED_URL_TTL_SECONDS = 900; // 15 minutes

export const ALLOWED_IMAGE_MIME_TYPES: readonly AllowedAttachmentMimeType[] = [
  'image/webp',
  'image/jpeg',
  'image/png',
];

export const ALLOWED_DOCUMENT_MIME_TYPES: readonly AllowedAttachmentMimeType[] = [
  'image/webp',
  'image/jpeg',
  'image/png',
  'application/pdf',
];

export type AttachmentRecord = Database['public']['Tables']['attachments']['Row'];

export interface PreparedAttachmentPayload {
  readonly blob: Blob;
  readonly mimeType: AllowedAttachmentMimeType;
  readonly sizeBytes: number;
  readonly width: number | null;
  readonly height: number | null;
}

export interface AttachmentUploadRequest {
  readonly file: File;
  readonly periodId: string;
  readonly entityType: AttachmentEntityType;
  readonly entityId: string;
  readonly role: AttachmentRole;
  readonly uploadedBy: string;
  readonly caption?: string | null;
}

export interface AttachmentStorageAdapter {
  listByEntity(
    entityType: AttachmentEntityType,
    entityId: string,
  ): Promise<readonly AttachmentRecord[]>;
  listByPeriodAndEntityType(
    periodId: string,
    entityType: AttachmentEntityType,
  ): Promise<readonly AttachmentRecord[]>;
  upload(request: AttachmentUploadRequest): Promise<AttachmentRecord>;
  getSignedUrl(storagePath: string, ttlSeconds?: number): Promise<string>;
  delete(attachment: Pick<AttachmentRecord, 'id' | 'storage_path'>): Promise<void>;
}
