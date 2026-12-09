import { describe, expect, it } from 'vitest';
import {
  buildAttachmentStoragePath,
  formatFileSizePtBr,
  getExtensionForMimeType,
  isMimeTypeAllowedForEntity,
} from './compressor';

describe('attachment helpers and storage path conventions', () => {
  it('builds private bucket paths following {period_id}/{entity_type}/{entity_id}/{attachment_id}.{ext}', () => {
    expect(
      buildAttachmentStoragePath({
        periodId: '2026-11',
        entityType: 'reading',
        entityId: '2026-11_colegio',
        attachmentId: 'abc-123',
        mimeType: 'image/webp',
      }),
    ).toBe('2026-11/reading/2026-11_colegio/abc-123.webp');

    expect(
      buildAttachmentStoragePath({
        periodId: '2026-11',
        entityType: 'cost',
        entityId: '2026-11_electricity',
        attachmentId: 'def-456',
        mimeType: 'application/pdf',
      }),
    ).toBe('2026-11/cost/2026-11_electricity/def-456.pdf');
  });

  it('allows PDF only for cost and payment, never for readings', () => {
    expect(isMimeTypeAllowedForEntity('image/webp', 'reading')).toBe(true);
    expect(isMimeTypeAllowedForEntity('image/jpeg', 'reading')).toBe(true);
    expect(isMimeTypeAllowedForEntity('image/png', 'reading')).toBe(true);
    expect(isMimeTypeAllowedForEntity('application/pdf', 'reading')).toBe(false);
    expect(isMimeTypeAllowedForEntity('application/pdf', 'cost')).toBe(true);
    expect(isMimeTypeAllowedForEntity('application/pdf', 'payment')).toBe(true);
    expect(isMimeTypeAllowedForEntity('text/plain', 'cost')).toBe(false);
  });

  it('maps MIME types to file extensions and formats sizes in pt-BR', () => {
    expect(getExtensionForMimeType('image/webp')).toBe('webp');
    expect(getExtensionForMimeType('image/jpeg')).toBe('jpg');
    expect(getExtensionForMimeType('image/png')).toBe('png');
    expect(getExtensionForMimeType('application/pdf')).toBe('pdf');

    expect(formatFileSizePtBr(512)).toBe('512 B');
    expect(formatFileSizePtBr(153600)).toBe('150 KB');
    expect(formatFileSizePtBr(1572864)).toBe('1,50 MB');
  });
});
