import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface PhasePlaceholderPageProps {
  readonly title: string;
  readonly description: string;
  readonly phaseLabel: string;
}

export function PhasePlaceholderPage({
  title,
  description,
  phaseLabel,
}: PhasePlaceholderPageProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
        <Badge variant="secondary">{phaseLabel}</Badge>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Em construção</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          A autenticação, as políticas RLS no PostgreSQL e o controle de papéis já estão ativos
          para esta rota.
        </CardContent>
      </Card>
    </div>
  );
}
