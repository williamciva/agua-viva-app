import { Camera, FileText, Loader2, Paperclip, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  attachmentStorage,
  formatFileSizePtBr,
  type AttachmentRecord,
} from '@/services/attachments';
import type { AttachmentEntityType, AttachmentRole } from '@/services/supabase';

interface AttachmentUploaderProps {
  readonly periodId: string;
  readonly entityType: AttachmentEntityType;
  readonly entityId: string;
  readonly role: AttachmentRole;
  readonly uploadedBy: string;
  readonly attachments: readonly AttachmentRecord[];
  readonly maxFiles: number;
  readonly canEdit: boolean;
  readonly buttonLabel?: string;
  readonly onUploaded: (record: AttachmentRecord) => void;
  readonly onDeleted: (attachmentId: string) => void;
  readonly onPreview: (attachment: AttachmentRecord) => void;
}

export function AttachmentUploader({
  periodId,
  entityType,
  entityId,
  role,
  uploadedBy,
  attachments,
  maxFiles,
  canEdit,
  buttonLabel,
  onUploaded,
  onDeleted,
  onPreview,
}: AttachmentUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accept =
    entityType === 'reading'
      ? 'image/webp,image/jpeg,image/png,image/*'
      : 'image/webp,image/jpeg,image/png,application/pdf';

  const canAddMore = canEdit && attachments.length < maxFiles;

  if (attachments.length === 0 && !canAddMore && !error) {
    return null;
  }

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const record = await attachmentStorage.upload({
        file,
        periodId,
        entityType,
        entityId,
        role,
        uploadedBy,
      });
      onUploaded(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar anexo.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (attachment: AttachmentRecord) => {
    setBusy(true);
    setError(null);
    try {
      await attachmentStorage.delete(attachment);
      onDeleted(attachment.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover anexo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        {attachments.map((att, idx) => {
          const isPdf = att.mime_type === 'application/pdf';
          return (
            <div
              key={att.id}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-muted/40 py-1 pr-1.5 pl-3 text-xs"
            >
              <button
                type="button"
                onClick={() => onPreview(att)}
                className="inline-flex min-h-8 items-center gap-2 font-medium text-primary hover:underline cursor-pointer"
              >
                {isPdf ? (
                  <FileText className="size-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Camera className="size-4 shrink-0" aria-hidden="true" />
                )}
                <span>{isPdf ? `PDF ${idx + 1}` : `Foto ${idx + 1}`}</span>
                <span className="text-muted-foreground font-normal">
                  {formatFileSizePtBr(att.size_bytes)}
                </span>
              </button>
              {canEdit && (
                <button
                  type="button"
                  aria-label="Remover anexo"
                  disabled={busy}
                  onClick={() => void handleDelete(att)}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-destructive cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {canAddMore && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept={accept}
              capture={entityType === 'reading' ? 'environment' : undefined}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 rounded-xl px-3.5"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : entityType === 'reading' ? (
                <Camera className="size-4" aria-hidden="true" />
              ) : (
                <Paperclip className="size-4" aria-hidden="true" />
              )}
              <span>
                {busy
                  ? 'Enviando...'
                  : (buttonLabel ?? (entityType === 'reading' ? 'Foto' : 'Anexar'))}
              </span>
              {!busy && maxFiles > 1 && (
                <span className="text-xs text-muted-foreground">
                  ({attachments.length}/{maxFiles})
                </span>
              )}
            </Button>
          </>
        )}
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
