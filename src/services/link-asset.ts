import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { linkAssets } from '@/db/schema';
import { DomainError } from '@/lib/errors';

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 1_048_576; // 1 MB

export interface UploadAssetArgs {
  userId: string;
  mime: string;
  bytes: Buffer;
}

export async function uploadAsset(db: DB, args: UploadAssetArgs): Promise<{ id: string }> {
  if (!ALLOWED_MIME.has(args.mime)) {
    throw new DomainError('tipo de imagem não suportado (use PNG, JPEG ou WebP)', 'INVALID_MIME');
  }
  if (args.bytes.length === 0) throw new DomainError('imagem vazia', 'EMPTY_FILE');
  if (args.bytes.length > MAX_BYTES) throw new DomainError('imagem acima de 1 MB', 'FILE_TOO_LARGE');

  const [row] = await db.insert(linkAssets).values({
    userId: args.userId, mime: args.mime, sizeBytes: args.bytes.length, data: args.bytes,
  }).returning({ id: linkAssets.id });
  return { id: row.id };
}

export async function getAsset(db: DB, id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const [row] = await db.select({ mime: linkAssets.mime, data: linkAssets.data })
    .from(linkAssets).where(eq(linkAssets.id, id));
  return row ? { mime: row.mime, data: row.data } : null;
}
