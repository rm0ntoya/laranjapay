export type ApiScope = 'pix.receive' | 'pix.send' | 'balance.read' | 'transactions.read' | 'profile.read'
export type ApiUseCase = 'checkout' | 'ecommerce' | 'fintech' | 'igaming' | 'infoproduto' | 'marketplace' | 'saas' | 'outro'

export type ApiApp = {
  id: string
  name: string
  clientId: string
  active: boolean
  scopes: ApiScope[]
  description: string
  useCase: ApiUseCase
  webhookUrl: string
  ipWhitelist: string[]
  createdAt: string
}

let seq = 100

let apps: ApiApp[] = [
  {
    id: 'app1',
    name: 'Checkout principal',
    clientId: 'cli_8f2a1c9e0b3d',
    active: true,
    scopes: ['pix.receive', 'balance.read', 'transactions.read'],
    description: 'Integração do checkout do site com recebimento via PIX.',
    useCase: 'checkout',
    webhookUrl: 'https://loja.exemplo.com/webhooks/laranjapay',
    ipWhitelist: [],
    createdAt: '2026-05-02T10:00:00.000Z',
  },
  {
    id: 'app2',
    name: 'Bot de vendas Telegram',
    clientId: 'cli_3b7e94a2d1f0',
    active: true,
    scopes: ['pix.receive', 'pix.send', 'balance.read'],
    description: 'Automação de cobrança e saque dentro do fluxo do bot.',
    useCase: 'infoproduto',
    webhookUrl: '',
    ipWhitelist: ['189.45.12.9'],
    createdAt: '2026-06-18T14:30:00.000Z',
  },
  {
    id: 'app3',
    name: 'Integração antiga (descontinuada)',
    clientId: 'cli_1a0f6c5b8e77',
    active: false,
    scopes: ['profile.read'],
    description: '',
    useCase: 'outro',
    webhookUrl: '',
    ipWhitelist: [],
    createdAt: '2026-01-10T09:15:00.000Z',
  },
]

const listeners = new Set<() => void>()
function emit() {
  apps = [...apps]
  listeners.forEach((l) => l())
}

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getApps() {
  return apps
}

export function getApp(id: string) {
  return apps.find((a) => a.id === id)
}

function randomHex(len: number) {
  const chars = 'abcdef0123456789'
  let out = ''
  for (let i = 0; i < len; i++) out += chars[(i * 7 + seq) % chars.length]
  return out
}

export function criarApp(input: {
  name: string
  description: string
  useCase: ApiUseCase
  webhookUrl: string
  scopes: ApiScope[]
}) {
  const id = `app${++seq}`
  const clientId = `cli_${randomHex(12)}`
  apps.push({
    id,
    name: input.name,
    clientId,
    active: true,
    scopes: input.scopes,
    description: input.description,
    useCase: input.useCase,
    webhookUrl: input.webhookUrl,
    ipWhitelist: [],
    createdAt: new Date().toISOString(),
  })
  emit()
  return { id, clientId, clientSecret: `sk_${randomHex(24)}`, signingKey: `whsec_${randomHex(24)}` }
}

export function toggleActive(id: string) {
  apps = apps.map((a) => (a.id === id ? { ...a, active: !a.active } : a))
  emit()
}

export function atualizarApp(id: string, patch: Partial<Pick<ApiApp, 'name' | 'description' | 'useCase' | 'webhookUrl' | 'scopes' | 'ipWhitelist'>>) {
  apps = apps.map((a) => (a.id === id ? { ...a, ...patch } : a))
  emit()
}

export function rolarCredenciais(_id: string) {
  ++seq
  return { clientSecret: `sk_${randomHex(24)}`, signingKey: `whsec_${randomHex(24)}` }
}
