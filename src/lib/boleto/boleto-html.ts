// Template do boleto LaranjaPay: recibo do pagador brandado + ficha de
// compensação no layout FEBRABAN. Recebe dados já estruturados (Asaas) —
// nunca altera valores, apenas re-apresenta o boleto registrado.

import { formatarLinhaDigitavel, somenteDigitos } from "./linha-digitavel";

export interface BoletoTemplateDados {
  numeroDocumento: string;
  /** Nosso número do banco emissor — null exibe "—" (não inventamos valor). */
  nossoNumero: string | null;
  dataEmissao: Date;
  /** Vencimento em ISO (YYYY-MM-DD), como armazenado em boleto_cobrancas. */
  dueDateIso: string;
  valorCents: number;
  descricao: string | null;
  instrucoes: string[];
  /** Beneficiário legal = titular da conta no banco emissor. */
  beneficiarioNome: string;
  beneficiarioDocumento: string | null;
  /** Sacador/avalista = merchant que originou a cobrança na plataforma. */
  sacadorNome: string | null;
  sacadorDocumento: string | null;
  pagadorNome: string;
  pagadorDocumento: string;
  /** Linha digitável (47 dígitos, com ou sem máscara). */
  linhaDigitavel: string;
  /** Código de barras (44 dígitos). */
  codigoBarras: string;
  /** QR Pix da cobrança (bolepix Asaas) — PNG base64 sem prefixo data:. */
  pixQrCodeBase64?: string | null;
  /** Copia-e-cola do Pix. */
  pixCopiaECola?: string | null;
  /** true = boleto já pago; renderiza marca d'água "PAGO". */
  pago?: boolean;
}

export interface BoletoTemplateOpcoes {
  logoUrl?: string;
  suporteEmail?: string;
  siteLabel?: string;
  agenciaCodigo?: string | null;
  beneficiarioEndereco?: string | null;
  carteira?: string;
}

const BANCOS: Record<string, string> = {
  "001": "Banco do Brasil",
  "033": "Santander",
  "104": "Caixa Econômica Federal",
  "237": "Bradesco",
  "341": "Itaú Unibanco",
  "461": "Asaas IP S.A.",
  "748": "Sicredi",
  "756": "Sicoob",
};

const brl = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

const dataBr = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" }).format(d);

const isoParaBr = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------------------------------------------------------------------------
// Código de barras ITF (Interleaved 2 of 5) — padrão do boleto bancário
// ---------------------------------------------------------------------------

const ITF_PATTERNS: Record<string, string> = {
  "0": "nnwwn", "1": "wnnnw", "2": "nwnnw", "3": "wwnnn", "4": "nnwnw",
  "5": "wnwnn", "6": "nwwnn", "7": "nnnww", "8": "wnnwn", "9": "nwnwn",
};

export function itfBarcodeSvg(
  code: string,
  { narrow = 1.2, wideRatio = 3, height = 50 } = {},
): string {
  if (!/^\d+$/.test(code) || code.length % 2 !== 0) {
    throw new Error("código de barras ITF exige quantidade par de dígitos");
  }
  const wide = narrow * wideRatio;
  const elems: Array<{ bar: boolean; w: number }> = [
    { bar: true, w: narrow }, { bar: false, w: narrow },
    { bar: true, w: narrow }, { bar: false, w: narrow },
  ];
  for (let i = 0; i < code.length; i += 2) {
    const bars = ITF_PATTERNS[code[i]];
    const spaces = ITF_PATTERNS[code[i + 1]];
    for (let j = 0; j < 5; j++) {
      elems.push({ bar: true, w: bars[j] === "w" ? wide : narrow });
      elems.push({ bar: false, w: spaces[j] === "w" ? wide : narrow });
    }
  }
  elems.push({ bar: true, w: wide }, { bar: false, w: narrow }, { bar: true, w: narrow });

  const total = elems.reduce((a, e) => a + e.w, 0);
  let x = 0;
  let rects = "";
  for (const e of elems) {
    if (e.bar) {
      rects += `<rect x="${x.toFixed(2)}" y="0" width="${e.w.toFixed(2)}" height="${height}" fill="#000"/>`;
    }
    x += e.w;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total.toFixed(0)}" height="${height}" viewBox="0 0 ${total.toFixed(2)} ${height}">${rects}</svg>`;
}

// ---------------------------------------------------------------------------
// Template
// ---------------------------------------------------------------------------

export function renderBoletoHtml(d: BoletoTemplateDados, opts: BoletoTemplateOpcoes = {}): string {
  const logoUrl = opts.logoUrl ?? "/laranjapay-logo.png";
  const suporte = opts.suporteEmail ?? "suporte@laranjapay.com";
  const site = opts.siteLabel ?? "laranjapay.com";

  const bancoCodigo = somenteDigitos(d.linhaDigitavel).slice(0, 3);
  const bancoNome = BANCOS[bancoCodigo] ?? `Banco ${bancoCodigo}`;
  const linhaFmt = formatarLinhaDigitavel(d.linhaDigitavel);
  const barcode = itfBarcodeSvg(d.codigoBarras);
  const vencimentoBr = isoParaBr(d.dueDateIso);
  const descricao = d.descricao?.trim() || "Cobrança LaranjaPay";
  const instrucoesHtml = d.instrucoes.length
    ? d.instrucoes.map((i) => `— ${esc(i)}`).join("<br />")
    : "— Boleto registrado. Pagável em qualquer canal bancário até o vencimento.";
  const sacadorHtml = d.sacadorNome
    ? `${esc(d.sacadorNome)}${d.sacadorDocumento ? ` — ${esc(d.sacadorDocumento)}` : ""}`
    : "&nbsp;";
  const temPix = !!(d.pixQrCodeBase64 && d.pixCopiaECola);

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Boleto ${esc(d.numeroDocumento)} — LaranjaPay</title>
<style>
  :root { --brand:#FF6A00; --brand-soft:#FFF3EA; --ink:#1a1a1a; --ink-soft:#555; --line:#1a1a1a; }
  * { margin:0; padding:0; box-sizing:border-box; }
  html { background:#e9e6e3; }
  .page {
    font-family:"Inter","Helvetica Neue",Helvetica,Arial,sans-serif;
    color:var(--ink); width:210mm; min-height:280mm; padding:12mm 14mm;
    margin:24px auto; background:#fff; box-shadow:0 4px 24px rgba(0,0,0,.12);
    position:relative; overflow:hidden;
    -webkit-print-color-adjust:exact; print-color-adjust:exact;
  }
  .toolbar { position:fixed; top:16px; right:16px; z-index:10; display:flex; gap:8px; }
  .toolbar button {
    font-family:inherit; font-size:14px; font-weight:700; color:#fff;
    background:var(--brand); border:none; border-radius:10px; padding:10px 18px; cursor:pointer;
    box-shadow:0 2px 10px rgba(255,106,0,.4);
  }
  .watermark {
    position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
    pointer-events:none; z-index:5;
  }
  .watermark span {
    font-size:140px; font-weight:900; color:rgba(34,160,90,.13);
    transform:rotate(-28deg); letter-spacing:.1em; border:14px solid rgba(34,160,90,.13);
    border-radius:24px; padding:0 40px;
  }
  .header { display:flex; justify-content:space-between; align-items:center; padding-bottom:14px; border-bottom:3px solid var(--brand); margin-bottom:18px; }
  .header img { height:34px; }
  .header .doc-meta { text-align:right; }
  .header .title { font-size:15px; font-weight:700; letter-spacing:.02em; }
  .header .sub { font-size:9.5px; color:var(--ink-soft); margin-top:3px; }
  .recibo-label { font-size:8px; font-weight:700; letter-spacing:.18em; color:var(--brand); text-transform:uppercase; margin-bottom:8px; }
  .recibo { border:1px solid #e5e0dc; border-radius:10px; overflow:hidden; margin-bottom:6px; }
  .recibo-hero { display:flex; justify-content:space-between; background:var(--brand-soft); padding:14px 18px; }
  .hero-label { font-size:8px; font-weight:600; letter-spacing:.12em; text-transform:uppercase; color:#b05012; }
  .recibo-hero .hero-value { font-size:13px; font-weight:600; margin-top:3px; max-width:105mm; }
  .recibo-hero .money { text-align:right; }
  .recibo-hero .valor { font-size:24px; font-weight:800; color:var(--brand); margin-top:2px; letter-spacing:-.01em; }
  .recibo-hero .venc { font-size:10px; color:var(--ink-soft); margin-top:2px; }
  .recibo-hero .venc b { color:var(--ink); }
  .recibo-grid { display:grid; grid-template-columns:1.4fr 1.4fr 1fr 1fr; }
  .recibo-grid .cell { padding:10px 18px; border-top:1px solid #eee8e3; }
  .recibo-grid .cell + .cell { border-left:1px solid #eee8e3; }
  .cell .label { font-size:7.5px; font-weight:600; letter-spacing:.1em; text-transform:uppercase; color:#999; margin-bottom:3px; }
  .cell .value { font-size:10px; font-weight:600; line-height:1.35; }
  .cell .value small { font-weight:400; color:var(--ink-soft); font-size:9px; }
  .recibo-foot { display:flex; justify-content:space-between; border-top:1px solid #eee8e3; padding:8px 18px; font-size:8px; color:var(--ink-soft); }
  .pix { display:flex; gap:16px; align-items:center; border:1px solid #e5e0dc; border-radius:10px; padding:12px 18px; margin:12px 0 6px; }
  .pix img { width:96px; height:96px; flex-shrink:0; image-rendering:pixelated; }
  .pix .pix-title { font-size:11px; font-weight:700; margin-bottom:4px; }
  .pix .pix-sub { font-size:9px; color:var(--ink-soft); line-height:1.5; margin-bottom:6px; }
  .pix .pix-code { font-size:7.5px; font-family:ui-monospace,Menlo,monospace; color:#444; word-break:break-all; line-height:1.5; background:#faf8f6; border:1px solid #eee8e3; border-radius:6px; padding:6px 8px; }
  .pix .pix-badge { display:inline-flex; align-items:center; gap:4px; font-size:8px; font-weight:700; color:#0aa06e; margin-bottom:4px; text-transform:uppercase; letter-spacing:.08em; }
  .cut { display:flex; align-items:center; gap:8px; color:#aaa; margin:16px 0 14px; font-size:10px; }
  .cut .dash { flex:1; border-top:1.5px dashed #c9c2bc; }
  .ficha { border-bottom:1.5px solid var(--line); }
  .ficha-top { display:flex; align-items:flex-end; border-bottom:2.5px solid var(--line); padding-bottom:5px; gap:12px; }
  .ficha-top .bank-name { font-size:13px; font-weight:800; min-width:34mm; }
  .ficha-top .bank-code { font-size:15px; font-weight:800; border-left:2px solid var(--line); border-right:2px solid var(--line); padding:0 12px; line-height:1.1; }
  .ficha-top .linha-digitavel { flex:1; text-align:right; font-size:13px; font-weight:800; font-variant-numeric:tabular-nums; white-space:nowrap; }
  table.f { width:100%; border-collapse:collapse; table-layout:fixed; }
  table.f td { border-right:1px solid var(--line); border-bottom:1px solid var(--line); padding:3px 6px 4px; vertical-align:top; overflow:hidden; }
  table.f td:last-child { border-right:none; }
  table.f .lbl { display:block; font-size:6.5px; letter-spacing:.04em; color:#333; margin-bottom:2px; }
  table.f .val { display:block; font-size:9px; font-weight:700; min-height:11px; }
  table.f .right { text-align:right; }
  td.money-col { width:42mm; }
  .pagador-nome { font-size:9.5px; font-weight:700; }
  .pagador-extra { font-size:8.5px; color:#222; line-height:1.4; }
  .ficha-bottom { display:flex; justify-content:space-between; align-items:flex-start; padding-top:10px; padding-bottom:4px; }
  .barcode svg { display:block; max-width:110mm; }
  .auth { text-align:right; font-size:7.5px; color:#333; padding-top:2px; }
  .auth b { font-size:8px; }
  .brand-footer { margin-top:14px; display:flex; justify-content:space-between; font-size:8px; color:#aaa; }
  .brand-footer .dot { color:var(--brand); font-weight:700; }
  @page { size:A4; margin:0; }
  @media print {
    html { background:#fff; }
    .page { margin:0; box-shadow:none; width:auto; min-height:auto; }
    .toolbar { display:none; }
  }
</style>
</head>
<body>
  <div class="toolbar"><button onclick="window.print()">Imprimir / Salvar PDF</button></div>
  <div class="page">
    ${d.pago ? '<div class="watermark"><span>PAGO</span></div>' : ""}
    <div class="header">
      <img src="${esc(logoUrl)}" alt="LaranjaPay" />
      <div class="doc-meta">
        <div class="title">Boleto Bancário</div>
        <div class="sub">Documento ${esc(d.numeroDocumento)} &nbsp;·&nbsp; Emitido em ${dataBr(d.dataEmissao)}</div>
      </div>
    </div>

    <div class="recibo-label">Recibo do Pagador</div>
    <div class="recibo">
      <div class="recibo-hero">
        <div class="desc">
          <div class="hero-label">Referente a</div>
          <div class="hero-value">${esc(descricao)}</div>
        </div>
        <div class="money">
          <div class="hero-label">Valor a pagar</div>
          <div class="valor">${brl(d.valorCents)}</div>
          <div class="venc">Vencimento <b>${vencimentoBr}</b></div>
        </div>
      </div>
      <div class="recibo-grid">
        <div class="cell"><div class="label">Beneficiário</div><div class="value">${esc(d.beneficiarioNome)}${d.beneficiarioDocumento ? `<br /><small>${esc(d.beneficiarioDocumento)}</small>` : ""}</div></div>
        <div class="cell"><div class="label">Pagador</div><div class="value">${esc(d.pagadorNome)}<br /><small>${esc(d.pagadorDocumento)}</small></div></div>
        <div class="cell"><div class="label">Nosso número</div><div class="value">${d.nossoNumero ? esc(d.nossoNumero) : "—"}</div></div>
        <div class="cell"><div class="label">Nº do documento</div><div class="value">${esc(d.numeroDocumento)}</div></div>
      </div>
      <div class="recibo-foot">
        <span>Pague pelo aplicativo do seu banco usando a linha digitável ou o código de barras abaixo.</span>
        <span>${esc(suporte)}</span>
      </div>
    </div>

    ${temPix ? `<div class="pix">
      <img src="data:image/png;base64,${d.pixQrCodeBase64}" alt="QR Code Pix" />
      <div style="flex:1;">
        <div class="pix-badge">◆ Pix</div>
        <div class="pix-title">Pague este boleto na hora com Pix</div>
        <div class="pix-sub">Escaneie o QR Code no aplicativo do seu banco ou copie o código abaixo. A confirmação é imediata — sem esperar a compensação do boleto.</div>
        <div class="pix-code">${esc(d.pixCopiaECola!)}</div>
      </div>
    </div>` : ""}

    <div class="cut"><span>✂</span><span class="dash"></span></div>

    <div class="ficha">
      <div class="ficha-top">
        <div class="bank-name">${esc(bancoNome)}</div>
        <div class="bank-code">${esc(bancoCodigo)}</div>
        <div class="linha-digitavel">${esc(linhaFmt)}</div>
      </div>
      <table class="f">
        <tr>
          <td colspan="4"><span class="lbl">Local de pagamento</span><span class="val">PAGÁVEL EM QUALQUER BANCO OU PELO APLICATIVO DO SEU BANCO ATÉ O VENCIMENTO</span></td>
          <td class="money-col right"><span class="lbl">Vencimento</span><span class="val">${vencimentoBr}</span></td>
        </tr>
        <tr>
          <td colspan="4"><span class="lbl">Beneficiário</span><span class="val">${esc(d.beneficiarioNome)}${d.beneficiarioDocumento ? ` — ${esc(d.beneficiarioDocumento)}` : ""}${opts.beneficiarioEndereco ? `<br /><span style="font-weight:400;font-size:8px;">${esc(opts.beneficiarioEndereco)}</span>` : ""}</span></td>
          <td class="money-col right"><span class="lbl">Agência / Código do beneficiário</span><span class="val">${opts.agenciaCodigo ? esc(opts.agenciaCodigo) : "—"}</span></td>
        </tr>
        <tr>
          <td><span class="lbl">Data do documento</span><span class="val">${dataBr(d.dataEmissao)}</span></td>
          <td><span class="lbl">Nº do documento</span><span class="val">${esc(d.numeroDocumento)}</span></td>
          <td><span class="lbl">Espécie doc.</span><span class="val">DM</span></td>
          <td><span class="lbl">Aceite</span><span class="val">N</span></td>
          <td class="money-col right"><span class="lbl">Nosso número</span><span class="val">${d.nossoNumero ? esc(d.nossoNumero) : "—"}</span></td>
        </tr>
        <tr>
          <td><span class="lbl">Uso do banco</span><span class="val">&nbsp;</span></td>
          <td><span class="lbl">Carteira</span><span class="val">${opts.carteira ? esc(opts.carteira) : "&nbsp;"}</span></td>
          <td><span class="lbl">Espécie moeda</span><span class="val">R$</span></td>
          <td><span class="lbl">Quantidade</span><span class="val">&nbsp;</span></td>
          <td class="money-col right"><span class="lbl">(=) Valor do documento</span><span class="val">${brl(d.valorCents)}</span></td>
        </tr>
        <tr>
          <td colspan="4" rowspan="4" style="vertical-align:top;">
            <span class="lbl">Instruções (texto de responsabilidade do beneficiário)</span>
            <span class="val" style="font-weight:400;font-size:8.5px;line-height:1.6;">${instrucoesHtml}</span>
          </td>
          <td class="money-col right"><span class="lbl">(-) Desconto / Abatimento</span><span class="val">&nbsp;</span></td>
        </tr>
        <tr><td class="money-col right"><span class="lbl">(-) Outras deduções</span><span class="val">&nbsp;</span></td></tr>
        <tr><td class="money-col right"><span class="lbl">(+) Mora / Multa</span><span class="val">&nbsp;</span></td></tr>
        <tr><td class="money-col right"><span class="lbl">(=) Valor cobrado</span><span class="val">&nbsp;</span></td></tr>
        <tr>
          <td colspan="5">
            <span class="lbl">Pagador</span>
            <span class="pagador-nome">${esc(d.pagadorNome)} — ${esc(d.pagadorDocumento)}</span>
          </td>
        </tr>
        <tr>
          <td colspan="5" style="border-bottom:none;"><span class="lbl">Sacador / Avalista</span><span class="val" style="font-weight:400;">${sacadorHtml}</span></td>
        </tr>
      </table>
      <div class="ficha-bottom">
        <div class="barcode">${barcode}</div>
        <div class="auth">Autenticação mecânica<br /><b>Ficha de Compensação</b></div>
      </div>
    </div>

    <div class="brand-footer">
      <span><span class="dot">●</span> Emitido via LaranjaPay · ${esc(site)}</span>
      <span>Este boleto foi registrado junto ao banco emissor. Confira os dados antes de pagar.</span>
    </div>
  </div>
</body>
</html>`;
}
