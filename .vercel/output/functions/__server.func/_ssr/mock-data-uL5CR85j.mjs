const formatBRL = (value) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
const formatDate = (iso) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(
  new Date(iso)
);
const formatDateLong = (iso) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(
  new Date(iso)
);
const formatTime = (iso) => new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const user = {
  saldo: 2847.3
};
const contatos = [
  { id: "c1", nome: "Carlos Mendes", chave: "***.***.998-12", tipoChave: "CPF" },
  { id: "c2", nome: "Marina Souza", chave: "marina@email.com", tipoChave: "E-mail" },
  { id: "c3", nome: "Fornecedora Vega", chave: "(11) 98877-1200", tipoChave: "Telefone" },
  { id: "c4", nome: "Loja Aurora", chave: "a1b2c3d4-e5f6-7890", tipoChave: "Aleatória" }
];
const faqs = [
  { categoria: "PIX", pergunta: "Quanto tempo leva para o PIX cair?", resposta: "Transferências PIX são processadas em segundos, 24 horas por dia, 7 dias por semana, inclusive em feriados." },
  { categoria: "PIX", pergunta: "Existe limite de valor para transferências?", resposta: "O limite padrão é de R$ 5.000,00 por transação. Você pode solicitar alteração nas configurações de segurança." },
  { categoria: "Segurança", pergunta: "O que é a chave de segurança?", resposta: "É uma senha de 6 dígitos, diferente da senha de login, exigida para confirmar cada transferência PIX." },
  { categoria: "Segurança", pergunta: "Como meus dados são protegidos?", resposta: "Usamos criptografia de ponta a ponta e verificação de identidade em conformidade com o Banco Central." },
  { categoria: "Conta", pergunta: "Como verifico minha identidade?", resposta: "No primeiro acesso, enviamos você ao fluxo de verificação com documento e selfie. Leva cerca de 2 minutos." },
  { categoria: "Conta", pergunta: "Posso ter mais de uma conta?", resposta: "Cada CPF pode ter apenas uma conta LaranjaPay ativa." }
];
const saldosMoeda = [
  { sigla: "BRL", nome: "Real brasileiro", valor: "R$ 2.847,30", pct: 86, cor: "bg-success/15 text-success" },
  { sigla: "USDT", nome: "Tether", valor: "US$ 64,00", pct: 9, cor: "bg-lp-orange-light/20 text-lp-orange-deep" },
  { sigla: "BTC", nome: "Bitcoin", valor: "0,00042 BTC", pct: 4, cor: "bg-warning/20 text-warning-foreground" },
  { sigla: "ETH", nome: "Ethereum", valor: "0,012 ETH", pct: 1, cor: "bg-lp-orange/15 text-lp-orange-deep" }
];
const gerente = {
  nome: "Ruan Pablo",
  cargo: "Gerente de contas",
  horario: "Segunda a sexta, 9h às 18h",
  whatsapp: "5511952029464"
};
function initials(name) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
}
function avatarTint(name) {
  const tints = [
    "bg-lp-orange-light/20 text-lp-orange-deep",
    "bg-lp-orange/15 text-lp-orange-deep",
    "bg-success/15 text-success",
    "bg-accent text-accent-foreground"
  ];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % tints.length;
  return tints[h];
}
export {
  formatDateLong as a,
  formatTime as b,
  contatos as c,
  avatarTint as d,
  faqs as e,
  formatBRL as f,
  gerente as g,
  formatDate as h,
  initials as i,
  saldosMoeda as s,
  user as u
};
