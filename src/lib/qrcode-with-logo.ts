import QRCode from "qrcode";
import laranjaPayIconUrl from "@/assets/laranajapay-icon.png";

let iconImagePromise: Promise<HTMLImageElement> | null = null;

function loadIconImage(): Promise<HTMLImageElement> {
  if (!iconImagePromise) {
    iconImagePromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = laranjaPayIconUrl;
    });
  }
  return iconImagePromise;
}

function loadQrImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

/**
 * Gera (no browser) um data URL de QR code PIX com o ícone da LaranjaPay
 * centralizado, desenhado via canvas offscreen.
 *
 * Usa errorCorrectionLevel 'H' (o mais alto) porque cobrir o centro do QR com
 * um logo reduz a área útil de decodificação — só é seguro fazer isso com o
 * nível de correção de erro mais alto disponível.
 */
export async function generateQrWithLogoDataUrl(data: string, opts?: { width?: number; margin?: number }): Promise<string> {
  const width = opts?.width ?? 220;
  const margin = opts?.margin ?? 1;

  const [qrDataUrl, iconImg] = await Promise.all([
    QRCode.toDataURL(data, { margin, width, errorCorrectionLevel: "H" }),
    loadIconImage(),
  ]);
  const qrImg = await loadQrImage(qrDataUrl);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width;
  const ctx = canvas.getContext("2d");
  if (!ctx) return qrDataUrl;

  ctx.drawImage(qrImg, 0, 0, width, width);

  const logoSize = Math.round(width * 0.22);
  const padding = Math.round(logoSize * 0.15);
  const backingSize = logoSize + padding * 2;
  const backingPos = Math.round((width - backingSize) / 2);
  const logoPos = Math.round((width - logoSize) / 2);
  const radius = Math.round(backingSize * 0.15);

  // Fundo branco (arredondado) atrás do logo, para não se misturar com os módulos do QR adjacentes.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(backingPos + radius, backingPos);
  ctx.arcTo(backingPos + backingSize, backingPos, backingPos + backingSize, backingPos + backingSize, radius);
  ctx.arcTo(backingPos + backingSize, backingPos + backingSize, backingPos, backingPos + backingSize, radius);
  ctx.arcTo(backingPos, backingPos + backingSize, backingPos, backingPos, radius);
  ctx.arcTo(backingPos, backingPos, backingPos + backingSize, backingPos, radius);
  ctx.closePath();
  ctx.fill();

  ctx.drawImage(iconImg, logoPos, logoPos, logoSize, logoSize);

  return canvas.toDataURL("image/png");
}
