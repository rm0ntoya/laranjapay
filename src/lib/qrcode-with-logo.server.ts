import sharp from 'sharp';
import QRCode from 'qrcode';
import { LARANJAPAY_ICON_BASE64 } from '@/lib/laranjapay-icon-base64';

/**
 * Gera um QR code PIX (server-side, PNG) com o ícone da LaranjaPay centralizado.
 *
 * Usa errorCorrectionLevel 'H' (o mais alto) porque cobrir o centro do QR com um
 * logo reduz a área útil de decodificação — só é seguro fazer isso com o nível
 * de correção de erro mais alto disponível.
 *
 * O ícone fica embutido como base64 em `laranjapay-icon-base64.ts` (ver esse
 * arquivo para o porquê) em vez de lido do disco em runtime, já que esta rota
 * roda como Vercel Serverless Function e não há garantia de que o PNG bruto em
 * `src/assets/` esteja disponível como arquivo no bundle da function.
 */
export async function generateQrWithLogoPng(data: string, opts?: { width?: number }): Promise<Buffer> {
  const width = opts?.width ?? 400;
  const qrBuffer = await QRCode.toBuffer(data, { margin: 1, width, errorCorrectionLevel: 'H' });

  const logoSize = Math.round(width * 0.22);
  const padding = Math.round(logoSize * 0.15);
  const backingSize = logoSize + padding * 2;

  const iconBuffer = Buffer.from(LARANJAPAY_ICON_BASE64, 'base64');
  const logoResized = await sharp(iconBuffer).resize(logoSize, logoSize).toBuffer();

  // Fundo branco quadrado atrás do logo, para não se misturar com os módulos do QR adjacentes.
  const backing = await sharp({
    create: { width: backingSize, height: backingSize, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  })
    .png()
    .toBuffer();

  const logoCenter = Math.round((backingSize - logoSize) / 2);
  const backingWithLogo = await sharp(backing)
    .composite([{ input: logoResized, left: logoCenter, top: logoCenter }])
    .png()
    .toBuffer();

  const center = Math.round((width - backingSize) / 2);
  return sharp(qrBuffer)
    .composite([{ input: backingWithLogo, left: center, top: center }])
    .png()
    .toBuffer();
}
