import { FileText, Image as ImageIcon, Upload, X } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { formatFileSizePtBr } from '@/services/attachments';

interface FilePickerFieldProps {
  readonly id?: string;
  readonly file: File | null;
  readonly accept: string;
  readonly placeholder?: string;
  readonly helperText?: string;
  readonly onChange: (file: File | null) => void;
}

export function FilePickerField({
  id,
  file,
  accept,
  placeholder = 'Selecionar arquivo',
  helperText = 'Foto (JPG, PNG, WebP) ou PDF · até 2 MB',
  onChange,
}: FilePickerFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = '';
    onChange(selected);
  };

  const isPdf = file?.type === 'application/pdf';

  return (
    <div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        onChange={handleSelect}
        className="hidden"
      />

      {file === null ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-dashed border-input bg-muted/30 px-4 py-3 text-left transition-colors hover:border-primary/60 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Upload className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">{placeholder}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{helperText}</p>
          </div>
        </button>
      ) : (
        <div className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {isPdf ? (
                <FileText className="size-4" aria-hidden="true" />
              ) : (
                <ImageIcon className="size-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
              <p className="text-xs text-muted-foreground">{formatFileSizePtBr(file.size)}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => inputRef.current?.click()}
            >
              Trocar
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Remover arquivo selecionado"
              onClick={() => onChange(null)}
            >
              <X className="size-4 text-destructive" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
