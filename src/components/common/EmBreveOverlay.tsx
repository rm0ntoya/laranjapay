import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export function EmBreveOverlay({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      <div aria-hidden className="pointer-events-none select-none blur-sm">{children}</div>
      <div className="absolute inset-0 grid place-items-center">
        <span className="rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
          Em breve
        </span>
      </div>
    </div>
  );
}
