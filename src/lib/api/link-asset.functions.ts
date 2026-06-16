import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const uploadAssetFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    mime: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    dataBase64: z.string().min(1).max(1_500_000), // ~1MB em base64
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { uploadAsset } = await import('@/services/link-asset');
    const bytes = Buffer.from(data.dataBase64, 'base64');
    const { id } = await uploadAsset(getDb(), { userId: context.userId, mime: data.mime, bytes });
    return { id, url: `/api/link-asset/${id}` };
  });
