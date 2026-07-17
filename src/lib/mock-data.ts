// Mock data + pt-BR formatters for the LaranjaPay demo app (frontend only).

export const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));

export const formatDateLong = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));

export const user = {
  nome: "Ana Beatriz",
  primeiroNome: "Ana",
  saldo: 2847.3,
  entradasMes: 5320.0,
  saidasMes: 2472.7,
};

export type TxType = "recebido" | "enviado" | "taxa";
export type TxStatus = "concluido" | "pendente" | "falhou";

export interface Transacao {
  id: string;
  tipo: TxType;
  status: TxStatus;
  contraparte: string;
  banco?: string;
  documento?: string;
  descricao?: string;
  valor: number;
  valorBruto?: number;
  taxa?: number;
  valorLiquido?: number;
  data: string; // ISO
  geradaPorApi?: boolean;
}

export const transacoes: Transacao[] = [
  { id: "TX-90281", tipo: "recebido", status: "concluido", contraparte: "Mercado São João", banco: "Banco do Brasil", documento: "***.***.123-45", descricao: "Venda balcão", valor: 184.9, data: "2026-06-15T09:12:00" },
  { id: "TX-90255", tipo: "enviado", status: "concluido", contraparte: "Carlos Mendes", banco: "Nubank", documento: "***.***.998-12", descricao: "Aluguel garagem", valor: 350.0, data: "2026-06-15T08:01:00" },
  { id: "TX-90233", tipo: "recebido", status: "concluido", contraparte: "Loja Aurora", banco: "Inter", descricao: "Pedido #4821", valor: 1290.0, data: "2026-06-14T18:45:00" },
  { id: "TX-90210", tipo: "taxa", status: "concluido", contraparte: "LaranjaPay", descricao: "Taxa de transferência", valor: 2.7, data: "2026-06-14T18:45:00" },
  { id: "TX-90188", tipo: "enviado", status: "concluido", contraparte: "Fornecedora Vega", banco: "Itaú", descricao: "Insumos", valor: 820.0, data: "2026-06-13T15:20:00" },
  { id: "TX-90150", tipo: "recebido", status: "pendente", contraparte: "Pedro Lima", banco: "Caixa", valor: 95.0, data: "2026-06-13T11:03:00" },
  { id: "TX-90122", tipo: "enviado", status: "falhou", contraparte: "Studio Norte", banco: "Santander", descricao: "Saldo insuficiente", valor: 1500.0, data: "2026-06-12T20:10:00" },
  { id: "TX-90090", tipo: "recebido", status: "concluido", contraparte: "Marina Souza", banco: "C6 Bank", valor: 240.0, data: "2026-06-12T14:22:00" },
  { id: "TX-90041", tipo: "enviado", status: "concluido", contraparte: "Padaria Trigo", banco: "Bradesco", descricao: "Encomenda", valor: 76.5, data: "2026-06-11T09:40:00" },
  { id: "TX-90002", tipo: "recebido", status: "concluido", contraparte: "Cliente Premium", banco: "Inter", descricao: "Mensalidade", valor: 499.0, data: "2026-06-10T16:08:00" },
];

export interface Contato {
  id: string;
  nome: string;
  chave: string;
  tipoChave: string;
}

export const contatos: Contato[] = [
  { id: "c1", nome: "Carlos Mendes", chave: "***.***.998-12", tipoChave: "CPF" },
  { id: "c2", nome: "Marina Souza", chave: "marina@email.com", tipoChave: "E-mail" },
  { id: "c3", nome: "Fornecedora Vega", chave: "(11) 98877-1200", tipoChave: "Telefone" },
  { id: "c4", nome: "Loja Aurora", chave: "a1b2c3d4-e5f6-7890", tipoChave: "Aleatória" },
];

export interface Notificacao {
  id: string;
  titulo: string;
  mensagem: string;
  tempo: string;
  lida: boolean;
}

export const notificacoes: Notificacao[] = [
  { id: "n1", titulo: "PIX recebido", mensagem: "Você recebeu R$ 184,90 de Mercado São João.", tempo: "há 5 min", lida: false },
  { id: "n2", titulo: "PIX enviado", mensagem: "Transferência de R$ 350,00 para Carlos Mendes concluída.", tempo: "há 1 h", lida: false },
  { id: "n3", titulo: "Verificação concluída", mensagem: "Sua identidade foi confirmada com sucesso.", tempo: "ontem", lida: true },
];

export const reportData = [
  { dia: "09/06", entradas: 499, saidas: 0 },
  { dia: "10/06", entradas: 499, saidas: 76.5 },
  { dia: "11/06", entradas: 0, saidas: 76.5 },
  { dia: "12/06", entradas: 240, saidas: 1500 },
  { dia: "13/06", entradas: 95, saidas: 820 },
  { dia: "14/06", entradas: 1290, saidas: 2.7 },
  { dia: "15/06", entradas: 184.9, saidas: 350 },
];

export const saldoData = [
  { dia: "09/06", saldo: 1980 },
  { dia: "10/06", saldo: 2402 },
  { dia: "11/06", saldo: 2326 },
  { dia: "12/06", saldo: 1066 },
  { dia: "13/06", saldo: 341 },
  { dia: "14/06", saldo: 1628 },
  { dia: "15/06", saldo: 2847 },
];

export const faqs = [
  { categoria: "PIX", pergunta: "Quanto tempo leva para o PIX cair?", resposta: "Transferências PIX são processadas em segundos, 24 horas por dia, 7 dias por semana, inclusive em feriados." },
  { categoria: "PIX", pergunta: "Existe limite de valor para transferências?", resposta: "O limite padrão é de R$ 5.000,00 por transação. Você pode solicitar alteração nas configurações de segurança." },
  { categoria: "Segurança", pergunta: "O que é a chave de segurança?", resposta: "É uma senha de 6 dígitos, diferente da senha de login, exigida para confirmar cada transferência PIX." },
  { categoria: "Segurança", pergunta: "Como meus dados são protegidos?", resposta: "Usamos criptografia de ponta a ponta e verificação de identidade em conformidade com o Banco Central." },
  { categoria: "Conta", pergunta: "Como verifico minha identidade?", resposta: "No primeiro acesso, enviamos você ao fluxo de verificação com documento e selfie. Leva cerca de 2 minutos." },
  { categoria: "Conta", pergunta: "Posso ter mais de uma conta?", resposta: "Cada CPF pode ter apenas uma conta LaranjaPay ativa." },
];

// ----- Onboarding ("Primeiros passos") -----
export interface PassoOnboarding {
  id: string;
  titulo: string;
  descricao: string;
  icon: "doc" | "pin" | "2fa";
  concluido: boolean;
}

export const onboardingSteps: PassoOnboarding[] = [
  { id: "doc", titulo: "Enviar documentos", descricao: "Validação de identidade (KYC).", icon: "doc", concluido: true },
  { id: "pin", titulo: "Configurar PIN de transações", descricao: "Senha de 6 dígitos para confirmar envios.", icon: "pin", concluido: true },
  { id: "2fa", titulo: "Ativar autenticação 2FA", descricao: "Camada extra de segurança no login.", icon: "2fa", concluido: false },
];

// ----- Saldos por moeda -----
export interface SaldoMoeda {
  sigla: string;
  nome: string;
  valor: string;
  pct: number;
  cor: string; // tailwind classes for the coin badge
}

export const saldosMoeda: SaldoMoeda[] = [
  { sigla: "BRL", nome: "Real brasileiro", valor: "R$ 2.847,30", pct: 86, cor: "bg-success/15 text-success" },
  { sigla: "USDT", nome: "Tether", valor: "US$ 64,00", pct: 9, cor: "bg-lp-orange-light/20 text-lp-orange-deep" },
  { sigla: "BTC", nome: "Bitcoin", valor: "0,00042 BTC", pct: 4, cor: "bg-warning/20 text-warning-foreground" },
  { sigla: "ETH", nome: "Ethereum", valor: "0,012 ETH", pct: 1, cor: "bg-lp-orange/15 text-lp-orange-deep" },
];

// ----- Métricas resumo -----
export const dashboardStats = [
  { label: "Saldo a receber", valor: "R$ 1.385,00", sub: "Valores pendentes de liberação", icon: "receivable" },
  { label: "Ticket médio", valor: "R$ 320,40", sub: "Valor médio por transação", icon: "ticket" },
  { label: "Média diária", valor: "R$ 760,00", sub: "Média diária de entradas", icon: "daily" },
  { label: "Qtd. de transações", valor: "10", sub: "Total no período", icon: "count" },
] as const;

// ----- Gerente de contas -----
export const gerente = {
  nome: "Ruan Pablo",
  cargo: "Gerente de contas",
  horario: "Segunda a sexta, 9h às 18h",
  whatsapp: "5511952029464"
};

// ----- Links de pagamento -----
export interface PaymentLink {
  id: string;
  titulo: string;
  valor: number;
  url: string;
  ativo: boolean;
  pagamentos: number;
  recebido: number;
  criadoEm: string; // ISO
}

export const paymentLinks: PaymentLink[] = [
  { id: "CC85AF", titulo: "Mensalidade Premium", valor: 499.0, url: "ultra.pay/p/CC85AF60", ativo: true, pagamentos: 12, recebido: 5988.0, criadoEm: "2026-06-14T22:36:00" },
  { id: "A12B9D", titulo: "Consultoria 1h", valor: 250.0, url: "ultra.pay/p/A12B9D33", ativo: true, pagamentos: 3, recebido: 750.0, criadoEm: "2026-06-12T10:10:00" },
  { id: "F7E210", titulo: "E-book PIX na prática", valor: 39.9, url: "ultra.pay/p/F7E21088", ativo: false, pagamentos: 41, recebido: 1635.9, criadoEm: "2026-06-02T16:00:00" },
];

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

// Deterministic avatar tint from name.
export function avatarTint(name: string) {
  const tints = [
    "bg-lp-orange-light/20 text-lp-orange-deep",
    "bg-lp-orange/15 text-lp-orange-deep",
    "bg-success/15 text-success",
    "bg-accent text-accent-foreground",
  ];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % tints.length;
  return tints[h];
}
