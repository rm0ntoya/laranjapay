import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

let _cachedLen = 0;
let _stylesInjected = false;

const KEYFRAMES = `
@keyframes lpDrawStroke {
  0%   { stroke-dashoffset: var(--pl); animation-timing-function: ease-in-out; }
  50%  { stroke-dashoffset: 0;         animation-timing-function: ease-in-out; }
  100% { stroke-dashoffset: calc(var(--pl) * -1); }
}
@keyframes lpShimmer {
  0%   { background-position: -200% center; }
  100% { background-position:  200% center; }
}
`;

interface AnimatedLoaderProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
}

export const AnimatedLoader = React.forwardRef<SVGSVGElement, AnimatedLoaderProps>(
  ({ className, size = 18, strokeWidth = 2.5, ...props }, ref) => {
    const pathRef = useRef<SVGPathElement>(null);
    const [len, setLen] = useState(_cachedLen);

    useEffect(() => {
      if (!_stylesInjected) {
        _stylesInjected = true;
        const s = document.createElement("style");
        s.innerHTML = KEYFRAMES;
        document.head.appendChild(s);
      }
      if (!_cachedLen && pathRef.current) {
        _cachedLen = pathRef.current.getTotalLength();
        setLen(_cachedLen);
      }
    }, []);

    const ready = len > 0;

    return (
      <svg
        ref={ref}
        role="status"
        aria-label="Carregando..."
        viewBox="0 0 19 19"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        className={cn("shrink-0 text-current", className)}
        {...props}
      >
        <path
          ref={pathRef}
          d="M4.43431 2.42415C-0.789139 6.90104 1.21472 15.2022 8.434 15.9242C15.5762 16.6384 18.8649 9.23035 15.9332 4.5183C14.1316 1.62255 8.43695 0.0528911 7.51841 3.33733C6.48107 7.04659 15.2699 15.0195 17.4343 16.9241"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          style={
            ready
              ? ({ strokeDasharray: len, "--pl": len } as React.CSSProperties)
              : undefined
          }
          className={cn(
            "transition-opacity duration-300",
            ready ? "animate-[lpDrawStroke_2.5s_infinite] opacity-100" : "opacity-0",
          )}
        />
      </svg>
    );
  },
);
AnimatedLoader.displayName = "AnimatedLoader";

interface ButtonLoadingContentProps {
  text?: string;
  className?: string;
}

export function ButtonLoadingContent({
  text = "Carregando",
  className,
}: ButtonLoadingContentProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <AnimatedLoader size={16} strokeWidth={2.5} />
      <span
        className="bg-clip-text text-transparent"
        style={{
          backgroundImage:
            "linear-gradient(90deg,rgba(255,255,255,.55) 0%,rgba(255,255,255,.55) 35%,rgba(255,255,255,1) 50%,rgba(255,255,255,.55) 65%,rgba(255,255,255,.55) 100%)",
          backgroundSize: "200% auto",
          animation: "lpShimmer 1.8s ease-in-out infinite",
        }}
      >
        {text}
      </span>
    </span>
  );
}
