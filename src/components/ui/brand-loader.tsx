import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface BrandLoaderProps {
  /** Size of the loader in pixels. Defaults to 48. */
  size?: number;
  className?: string;
}

/** Spinner padrão (círculo girando). Substitui o loader em vídeo. */
export function BrandLoader({ size = 48, className }: BrandLoaderProps) {
  return (
    <Loader2
      role="status"
      aria-label="Carregando"
      className={cn("animate-spin text-primary motion-reduce:animate-none", className)}
      style={{ width: size, height: size }}
    />
  );
}

interface BrandLoaderOverlayProps {
  label?: string;
  size?: number;
  className?: string;
}

/** Full-screen loading overlay com spinner padrão. */
export function BrandLoaderOverlay({
  label = "Carregando...",
  size = 56,
  className,
}: BrandLoaderOverlayProps) {
  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background/90 backdrop-blur-sm",
        className,
      )}
    >
      <BrandLoader size={size} />
      {label && (
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
      )}
    </div>
  );
}
