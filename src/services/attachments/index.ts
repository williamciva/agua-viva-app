export {
  buildAttachmentStoragePath,
  formatFileSizePtBr,
  getExtensionForMimeType,
  isMimeTypeAllowedForEntity,
  prepareAttachmentFile,
} from './compressor';
export { attachmentStorage } from './supabaseAttachmentAdapter';
export {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  ATTACHMENTS_BUCKET,
  DEFAULT_IMAGE_QUALITY,
  MAX_ATTACHMENT_BYTES,
  MAX_IMAGE_DIMENSION,
  SIGNED_URL_TTL_SECONDS,
} from './types';
export type {
  AttachmentRecord,
  AttachmentStorageAdapter,
  AttachmentUploadRequest,
  PreparedAttachmentPayload,
} from './types';
