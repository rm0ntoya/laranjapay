import { cn } from "@/lib/utils";
import loaderAsset from "@/assets/ultrapay-loader.webm.asset.json";

interface BrandLoaderProps {
  /** Size of the loader in pixels. Defaults to 48. */
  size?: number;
  className?: string;
}

/**
 * Branded loading animation built from the chroma-keyed UltraPay logo video
 * (green background removed, transparent WebM with alpha channel).
 */
export function BrandLoader({ size = 48, className }: BrandLoaderProps) {
  return (
    <video
      src={loaderAsset.url}
      width={size}
      height={size}
      autoPlay
      loop
      muted
      playsInline
      aria-label="Carregando"
      role="status"
      className={cn("object-contain motion-reduce:hidden", className)}
      style={{ width: size, height: size }}
    />
  );
}

interface BrandLoaderOverlayProps {
  label?: string;
  size?: number;
  className?: string;
}

/** Full-screen branded loading overlay. */
export function BrandLoaderOverlay({
  label = "Carregando...",
  size = 96,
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
