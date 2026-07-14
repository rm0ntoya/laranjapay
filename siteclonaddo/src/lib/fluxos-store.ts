export type FunilStatus = 'draft' | 'active' | 'paused' | 'archived'
export type Funil = { id: string; name: string; status: FunilStatus; plansCount: number }

let seq = 10

let funis: Funil[] = [
  { id: 'f1', name: 'Funil VIP', status: 'active', plansCount: 3 },
  { id: 'f2', name: 'Funil Grupo de Sinais', status: 'active', plansCount: 2 },
  { id: 'f3', name: 'Funil Mentoria', status: 'draft', plansCount: 0 },
  { id: 'f4', name: 'Funil Antigo — pausado', status: 'paused', plansCount: 1 },
]

const listeners = new Set<() => void>()
function emit() {
  funis = [...funis]
  listeners.forEach((l) => l())
}

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getFunis() {
  return funis
}

export function getFunil(id: string) {
  return funis.find((f) => f.id === id)
}

export function criarFunil(name: string) {
  const id = `f${++seq}`
  funis.push({ id, name, status: 'draft', plansCount: 0 })
  emit()
  return id
}

export function atualizarStatus(id: string, status: FunilStatus) {
  funis = funis.map((f) => (f.id === id ? { ...f, status } : f))
  emit()
}

export function atualizarPlansCount(id: string, plansCount: number) {
  funis = funis.map((f) => (f.id === id ? { ...f, plansCount } : f))
  emit()
}
