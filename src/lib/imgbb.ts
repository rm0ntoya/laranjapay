/** Upload de imagem pro imgbb (api.imgbb.com) — usado por banner/avatar/prévias do link
 *  de pagamento (substitui o armazenamento anterior em `link_assets`, ver Task 2 do plano
 *  de personalização de checkout). `dataBase64` é o conteúdo puro em base64, sem o prefixo
 *  `data:image/...;base64,`. */
export async function uploadToImgbb(apiKey: string, dataBase64: string): Promise<{ url: string }> {
  const form = new URLSearchParams();
  form.set('key', apiKey);
  form.set('image', dataBase64);

  const res = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: form });
  const json = await res.json().catch(() => null) as { data?: { url?: string } } | null;

  if (!res.ok || !json?.data?.url) {
    throw new Error(`imgbb: upload falhou (status ${res.status})`);
  }
  return { url: json.data.url };
}
