import { useEffect, useState, type ReactNode } from 'react'

/**
 * Renderiza os filhos apenas no cliente (após a montagem). Usado pra efeitos
 * WebGL (Dither/three, SideRays/ogl) que quebram no SSR do TanStack Start.
 * O visual client-side é idêntico — só o primeiro paint SSR fica sem o efeito.
 */
export default function ClientOnly({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return <>{children}</>
}
