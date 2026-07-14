export type Oferta = { id: string; internalName: string; priceCents: number | null }
export type Produto = { id: string; name: string; description: string; ofertas: Oferta[] }

let seq = 100

let produtos: Produto[] = [
  {
    id: 'p1',
    name: 'Curso de Marketing Digital',
    description: 'Formação completa em growth e aquisição pra criadores.',
    ofertas: [
      { id: 'o1', internalName: 'Lançamento', priceCents: 29700 },
      { id: 'o2', internalName: 'Carrinho fechado', priceCents: 49700 },
    ],
  },
  {
    id: 'p2',
    name: 'Mentoria em grupo',
    description: 'Turma mensal com encontros ao vivo.',
    ofertas: [{ id: 'o3', internalName: 'Turma 05', priceCents: 35000 }],
  },
  {
    id: 'p3',
    name: 'E-book: Growth pra criadores',
    description: '',
    ofertas: [{ id: 'o4', internalName: 'Padrão', priceCents: null }],
  },
]

const listeners = new Set<() => void>()
function emit() {
  produtos = [...produtos]
  listeners.forEach((l) => l())
}

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getProdutos() {
  return produtos
}

export function getProduto(id: string) {
  return produtos.find((p) => p.id === id)
}

export function criarProduto(name: string, description: string) {
  const id = `p${++seq}`
  produtos.push({ id, name, description, ofertas: [] })
  emit()
  return id
}

export function atualizarProduto(id: string, patch: { name: string; description: string }) {
  produtos = produtos.map((p) => (p.id === id ? { ...p, ...patch } : p))
  emit()
}

export function arquivarProduto(id: string) {
  produtos = produtos.filter((p) => p.id !== id)
  emit()
}

export function criarOferta(produtoId: string, internalName: string, priceCents: number | null) {
  const id = `o${++seq}`
  produtos = produtos.map((p) =>
    p.id === produtoId ? { ...p, ofertas: [...p.ofertas, { id, internalName, priceCents }] } : p
  )
  emit()
}

export function atualizarOfertaPreco(produtoId: string, ofertaId: string, priceCents: number) {
  produtos = produtos.map((p) =>
    p.id === produtoId
      ? { ...p, ofertas: p.ofertas.map((o) => (o.id === ofertaId ? { ...o, priceCents } : o)) }
      : p
  )
  emit()
}

export function excluirOferta(produtoId: string, ofertaId: string) {
  produtos = produtos.map((p) =>
    p.id === produtoId ? { ...p, ofertas: p.ofertas.filter((o) => o.id !== ofertaId) } : p
  )
  emit()
}
