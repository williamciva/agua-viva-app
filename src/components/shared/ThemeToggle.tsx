import { Monitor, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme, type ThemePreference } from '@/features/theme/theme-context';
import { cn } from '@/lib/utils';

const THEME_OPTIONS: readonly {
  readonly value: ThemePreference;
  readonly label: string;
  readonly icon: typeof Monitor;
}[] = [
  { value: 'system', label: 'Auto', icon: Monitor },
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Noite', icon: Moon },
];

function getPreferenceTooltip(preference: ThemePreference): string {
  switch (preference) {
    case 'system':
      return 'Tema: Automático (dispositivo)';
    case 'light':
      return 'Tema: Claro';
    case 'dark':
      return 'Tema: Modo Noite';
  }
}

interface ThemeToggleProps {
  readonly variant?: 'compact' | 'segmented';
  readonly className?: string;
}

export function ThemeToggle({ variant = 'compact', className }: ThemeToggleProps) {
  const { preference, setPreference, cyclePreference } = useTheme();

  if (variant === 'compact') {
    const label = getPreferenceTooltip(preference);
    const Icon = preference === 'dark' ? Moon : preference === 'light' ? Sun : Monitor;

    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={label}
        title={label}
        onClick={cyclePreference}
        className={className}
      >
        <Icon className="size-4" aria-hidden="true" />
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Selecionar tema"
      className={cn(
        'grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/50 p-1',
        className,
      )}
    >
      {THEME_OPTIONS.map((option) => {
        const Icon = option.icon;
        const selected = preference === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => setPreference(option.value)}
            className={cn(
              'flex min-h-9 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition-colors cursor-pointer',
              selected
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
