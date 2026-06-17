import { jsPDF } from "jspdf";
import logoUrl from "@/assets/laranajapay-logo.png";

export interface ComprovanteDados {
  transacaoId: string;
  valor: number; // reais
  taxa: number; // reais
  destinatario: string;
  chave: string;
  tipoChave: string; // rótulo pt-BR
  data: Date;
  status: string; // rótulo pt-BR
}

const brl = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const dataHora = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(d);

async function carregarLogo(): Promise<string> {
  const res = await fetch(logoUrl);
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}

/** Gera e baixa um comprovante PIX em PDF, com a marca LaranjaPay. */
export async function gerarComprovantePdf(d: ComprovanteDados): Promise<void> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const green = [15, 59, 48] as const; // #0f3b30
  const muted = [110, 120, 118] as const;
  let y = 22;

  // Logo (mantém proporção; largura fixa, altura calculada da imagem)
  try {
    const logo = await carregarLogo();
    const img = new Image();
    img.src = logo;
    await new Promise((r) => (img.onload = r));
    const lw = 34;
    const lh = (img.height / img.width) * lw;
    doc.addImage(logo, "PNG", (W - lw) / 2, y, lw, lh);
    y += lh + 8;
  } catch {
    doc.setFontSize(22).setTextColor(...green).setFont("helvetica", "bold");
    doc.text("LaranjaPay", W / 2, y, { align: "center" });
    y += 10;
  }

  doc.setFont("helvetica", "bold").setFontSize(15).setTextColor(...green);
  doc.text("Comprovante de transferência PIX", W / 2, y, { align: "center" });
  y += 7;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...muted);
  doc.text(dataHora(d.data), W / 2, y, { align: "center" });
  y += 10;

  // Valor em destaque
  doc.setDrawColor(225, 230, 228).line(20, y, W - 20, y);
  y += 12;
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...muted);
  doc.text("Valor enviado", W / 2, y, { align: "center" });
  y += 8;
  doc.setFont("helvetica", "bold").setFontSize(22).setTextColor(20, 20, 20);
  doc.text(brl(d.valor), W / 2, y, { align: "center" });
  y += 12;
  doc.setDrawColor(225, 230, 228).line(20, y, W - 20, y);
  y += 14;

  // Linhas de detalhe
  const linha = (rotulo: string, valor: string) => {
    doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...muted);
    doc.text(rotulo, 22, y);
    doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(30, 30, 30);
    doc.text(valor, W - 22, y, { align: "right" });
    y += 9;
  };
  linha("Destinatário", d.destinatario);
  linha("Chave PIX", d.chave);
  linha("Tipo de chave", d.tipoChave);
  linha("Taxa", brl(d.taxa));
  linha("Total debitado", brl(d.valor + d.taxa));
  linha("Status", d.status);
  linha("ID da transação", d.transacaoId);

  y += 6;
  doc.setDrawColor(225, 230, 228).line(20, y, W - 20, y);
  y += 8;
  doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...muted);
  doc.text(
    "Comprovante gerado por LaranjaPay. Guarde para sua segurança.",
    W / 2, y, { align: "center" },
  );

  doc.save(`comprovante-ultrapay-${d.transacaoId.slice(0, 8)}.pdf`);
}
