import { getSupabaseClient, type AttachmentEntityType } from '@/services/supabase';
import { buildAttachmentStoragePath, prepareAttachmentFile } from './compressor';
import {
  ATTACHMENTS_BUCKET,
  SIGNED_URL_TTL_SECONDS,
  type AttachmentRecord,
  type AttachmentStorageAdapter,
  type AttachmentUploadRequest,
} from './types';

class SupabaseAttachmentStorageAdapter implements AttachmentStorageAdapter {
  async listByEntity(
    entityType: AttachmentEntityType,
    entityId: string,
  ): Promise<readonly AttachmentRecord[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('attachments')
      .select('*')
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .order('uploaded_at', { ascending: false });

    if (error) {
      throw new Error(`Erro ao carregar anexos: ${error.message}`);
    }

    return data ?? [];
  }

  async listByPeriodAndEntityType(
    periodId: string,
    entityType: AttachmentEntityType,
  ): Promise<readonly AttachmentRecord[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('attachments')
      .select('*')
      .eq('period_id', periodId)
      .eq('entity_type', entityType)
      .order('uploaded_at', { ascending: false });

    if (error) {
      throw new Error(`Erro ao carregar anexos do período: ${error.message}`);
    }

    return data ?? [];
  }

  async upload(request: AttachmentUploadRequest): Promise<AttachmentRecord> {
    const supabase = getSupabaseClient();
    const prepared = await prepareAttachmentFile(request.file, request.entityType);
    const attachmentId = crypto.randomUUID();
    const storagePath = buildAttachmentStoragePath({
      periodId: request.periodId,
      entityType: request.entityType,
      entityId: request.entityId,
      attachmentId,
      mimeType: prepared.mimeType,
    });

    const uploadRes = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .upload(storagePath, prepared.blob, {
        contentType: prepared.mimeType,
        upsert: false,
      });

    if (uploadRes.error) {
      throw new Error(`Erro ao enviar anexo para o Storage: ${uploadRes.error.message}`);
    }

    const insertRes = await supabase
      .from('attachments')
      .insert({
        id: attachmentId,
        period_id: request.periodId,
        entity_type: request.entityType,
        entity_id: request.entityId,
        role: request.role,
        storage_path: storagePath,
        mime_type: prepared.mimeType,
        size_bytes: prepared.sizeBytes,
        width: prepared.width,
        height: prepared.height,
        caption: request.caption?.trim() || null,
        uploaded_by: request.uploadedBy,
      })
      .select('*')
      .single();

    if (insertRes.error) {
      // Clean up Storage object so no orphan remains if metadata insert fails
      await supabase.storage.from(ATTACHMENTS_BUCKET).remove([storagePath]);
      throw new Error(`Erro ao registrar metadados do anexo: ${insertRes.error.message}`);
    }

    return insertRes.data;
  }

  async getSignedUrl(
    storagePath: string,
    ttlSeconds: number = SIGNED_URL_TTL_SECONDS,
  ): Promise<string> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUrl(storagePath, ttlSeconds);

    if (error || !data?.signedUrl) {
      throw new Error(
        `Não foi possível gerar link temporário do anexo: ${error?.message ?? 'URL vazia'}`,
      );
    }

    return data.signedUrl;
  }

  async delete(attachment: Pick<AttachmentRecord, 'id' | 'storage_path'>): Promise<void> {
    const supabase = getSupabaseClient();

    const { error: dbError } = await supabase
      .from('attachments')
      .delete()
      .eq('id', attachment.id);

    if (dbError) {
      throw new Error(`Erro ao remover registro do anexo: ${dbError.message}`);
    }

    const { error: storageError } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .remove([attachment.storage_path]);

    if (storageError) {
      throw new Error(`Registro removido, mas houve erro ao limpar arquivo: ${storageError.message}`);
    }
  }
}

export const attachmentStorage: AttachmentStorageAdapter =
  new SupabaseAttachmentStorageAdapter();
