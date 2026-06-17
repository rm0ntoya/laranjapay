import { jsPDF } from 'jspdf';
import type { Dossie } from '@/services/admin/usuarios';

const brl = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
const dt = (d: string | Date) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d));

export function dossiePdf(dossie: Dossie): void {
  const doc = new jsPDF();
  let y = 16;
  const line = (txt: string, size = 10, bold = false) => {
    doc.setFontSize(size); doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(txt, 14, y); y += size * 0.6;
    if (y > 280) { doc.addPage(); y = 16; }
  };
  const c = dossie.cadastro;
  line('Dossiê do Usuário — LaranjaPay', 16, true); y += 2;
  line(`Gerado em ${dt(dossie.geradoEm)}`, 9); y += 2;
  line('Cadastro', 12, true);
  line(`Nome: ${c.fullName ?? '—'}  |  Usuário: ${c.username ?? '—'}`);
  line(`Email: ${c.email}  |  CPF: ${c.cpf}`);
  line(`Status: ${c.status}  |  KYC: ${c.kycStatus}`);
  line(`Saldo: ${brl(c.saldoDisponivelCents)}  |  A liberar: ${brl(c.saldoALiberarCents)}  |  Limite diário: ${brl(c.dailyLimitCents)}`);
  y += 2; line('Dispositivos', 12, true);
  if (dossie.dispositivos.length === 0) line('—');
  dossie.dispositivos.forEach((d) => line(`${d.userAgent} — ${d.acessos} acesso(s), últ. ${dt(d.ultimoAcesso)} — IPs: ${d.ips.join(', ')}`, 9));
  y += 2; line('Logins recentes', 12, true);
  dossie.logins.slice(0, 30).forEach((l) => line(`${dt(l.createdAt)} — ${l.success ? 'OK' : 'FALHA'} — ${l.ip ?? '—'}`, 9));
  y += 2; line('Transações', 12, true);
  dossie.transacoes.slice(0, 50).forEach((t) =>
    line(`${dt(t.createdAt)} — ${t.direcao === 'cash_in' ? 'Entrada' : 'Saída'} — ${brl(t.valorBaseCents)} — ${t.estado}${t.contraparte ? ` — ${t.contraparte}` : ''}`, 9));
  doc.save(`dossie-${c.username ?? c.id}.pdf`);
}
