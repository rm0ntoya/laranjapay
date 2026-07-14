export type TipoChave = 'CPF' | 'CNPJ' | 'E-mail' | 'Telefone' | 'Aleatória'
export type Contato = { id: string; nome: string; chave: string; tipoChave: TipoChave }

let seq = 100

let contatos: Contato[] = [
  { id: 'ct1', nome: 'Ana Costa', chave: '123.456.789-00', tipoChave: 'CPF' },
  { id: 'ct2', nome: 'Carlos Mendes', chave: 'carlos.mendes@gmail.com', tipoChave: 'E-mail' },
  { id: 'ct3', nome: 'Julia Teixeira', chave: '(11) 98877-6655', tipoChave: 'Telefone' },
  { id: 'ct4', nome: 'Pedro Alves', chave: '9f2a1c4e-8b3d-4a1f-9c2e-1a2b3c4d5e6f', tipoChave: 'Aleatória' },
  { id: 'ct5', nome: 'Studio Fintech Ltda', chave: '12.345.678/0001-90', tipoChave: 'CNPJ' },
]

const listeners = new Set<() => void>()
function emit() {
  contatos = [...contatos]
  listeners.forEach((l) => l())
}

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getContatos() {
  return contatos
}

export function criarContato(nome: string, chave: string, tipoChave: TipoChave) {
  const id = `ct${++seq}`
  contatos.push({ id, nome, chave, tipoChave })
  emit()
  return id
}

export function atualizarContato(id: string, patch: { nome: string; chave: string; tipoChave: TipoChave }) {
  contatos = contatos.map((c) => (c.id === id ? { ...c, ...patch } : c))
  emit()
}

export function removerContato(id: string) {
  contatos = contatos.filter((c) => c.id !== id)
  emit()
}
