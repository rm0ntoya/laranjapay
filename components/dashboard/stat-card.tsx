import type { LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface StatCardProps {
  titulo: string;
  valor: string;
  icon: LucideIcon;
  iconClassName?: string;
  sub?: string;
  children?: React.ReactNode;
}

export default function StatCard({ titulo, valor, icon: Icon, iconClassName, sub, children }: StatCardProps) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-fg-muted">{titulo}</CardTitle>
        <Icon className={cn('size-4 text-fg-subtle', iconClassName)} />
      </CardHeader>
      <CardContent>
        <div className="tnum text-2xl font-bold text-foreground">{valor}</div>
        {sub && <p className="mt-1 text-xs text-fg-muted">{sub}</p>}
        {children}
      </CardContent>
    </Card>
  );
}
