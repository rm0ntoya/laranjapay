import { useEffect, useState, type ReactNode } from 'react'

/**
 * Renderiza os filhos só no cliente (após montar). Necessário pros efeitos
 * WebGL/GSAP/canvas da landing (three, ogl, gsap) que quebram no SSR do
 * TanStack Start. O visual client-side fica idêntico.
 */
export default function ClientOnly({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return <>{children}</>
}
