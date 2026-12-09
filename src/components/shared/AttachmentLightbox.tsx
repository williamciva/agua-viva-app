import { ExternalLink, FileText, Loader2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  attachmentStorage,
  formatFileSizePtBr,
  type AttachmentRecord,
} from '@/services/attachments';

interface AttachmentLightboxProps {
  readonly attachment: AttachmentRecord | null;
  readonly onClose: () => void;
}

export function AttachmentLightbox({ attachment, onClose }: AttachmentLightboxProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (attachment === null) {
      setSignedUrl(null);
      setError(null);
      setZoom(1);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setZoom(1);

    attachmentStorage
      .getSignedUrl(attachment.storage_path)
      .then((url) => {
        if (!cancelled) {
          setSignedUrl(url);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao abrir anexo.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [attachment]);

  if (attachment === null) {
    return null;
  }

  const isPdf = attachment.mime_type === 'application/pdf';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visualizar anexo"
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 p-3 text-white backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2 pb-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {attachment.caption ?? (isPdf ? 'Documento PDF' : 'Foto de auditoria')}
          </p>
          <p className="text-xs text-slate-300">
            {formatFileSizePtBr(attachment.size_bytes)} • Link temporário seguro (15 min)
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isPdf && signedUrl && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Diminuir zoom"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                disabled={zoom <= 1}
              >
                <ZoomOut className="size-4" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Aumentar zoom"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                disabled={zoom >= 3}
              >
                <ZoomIn className="size-4" />
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Fechar visualização"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      <div
        className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 items-center justify-center overflow-auto rounded-xl bg-slate-900/60 p-2"
        onClick={(e) => e.stopPropagation()}
      >
        {loading && (
          <div className="flex flex-col items-center gap-2 text-slate-300">
            <Loader2 className="size-8 animate-spin" />
            <p className="text-sm">Gerando link seguro...</p>
          </div>
        )}

        {error && (
          <p className="max-w-md text-center text-sm text-red-300">{error}</p>
        )}

        {!loading && !error && signedUrl && isPdf && (
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <FileText className="size-16 text-sky-300" aria-hidden="true" />
            <p className="text-sm text-slate-200">
              Documento PDF pronto para visualização segura em nova aba.
            </p>
            <Button asChild variant="default">
              <a href={signedUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-4" />
                Abrir PDF
              </a>
            </Button>
          </div>
        )}

        {!loading && !error && signedUrl && !isPdf && (
          <img
            src={signedUrl}
            alt={attachment.caption ?? 'Anexo de auditoria'}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
            className="max-h-full max-w-full rounded-lg object-contain transition-transform duration-150"
          />
        )}
      </div>
    </div>
  );
}
