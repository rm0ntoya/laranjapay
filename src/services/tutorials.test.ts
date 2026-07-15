import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  getCatalog, getVideo, saveProgress, getMyProgress,
  createModule, updateModule, deleteModule, moveModule,
  createVideo, updateVideo, deleteVideo, moveVideo, adminListTutorials,
} from './tutorials';

const YT = 'dQw4w9WgXcQ';

async function seedModule(over: { title?: string; published?: boolean } = {}) {
  const m = await createModule(testDb, { title: over.title ?? 'Primeiros passos' });
  if (over.published !== false) await updateModule(testDb, m.id, { published: true });
  return m;
}
async function seedVideo(moduleId: string, over: { title?: string; published?: boolean } = {}) {
  const v = await createVideo(testDb, { moduleId, title: over.title ?? 'Criando sua conta', youtubeId: YT });
  if (over.published !== false) await updateVideo(testDb, v.id, { published: true });
  return v;
}

describe('tutorials service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('catálogo só mostra published dentro de published, ordenado', async () => {
    const m1 = await seedModule({ title: 'A' });
    const m2 = await seedModule({ title: 'B' });
    const rascunhoMod = await seedModule({ title: 'C', published: false });
    await seedVideo(m1.id, { title: 'v1' });
    await seedVideo(m1.id, { title: 'v2' });
    await seedVideo(m1.id, { title: 'rascunho', published: false });
    await seedVideo(rascunhoMod.id); // módulo rascunho: some inteiro
    // m2 publicado mas sem vídeo publicado: some
    await seedVideo(m2.id, { published: false });

    const cat = await getCatalog(testDb);
    expect(cat.map((m) => m.title)).toEqual(['A']);
    expect(cat[0].videos.map((v) => v.title)).toEqual(['v1', 'v2']);
  });

  it('getVideo 404 pra despublicado (vídeo ou módulo) e traz irmãos ordenados', async () => {
    const m = await seedModule();
    const v1 = await seedVideo(m.id, { title: 'v1' });
    const v2 = await seedVideo(m.id, { title: 'v2' });
    const draft = await seedVideo(m.id, { title: 'v3', published: false });

    const d = await getVideo(testDb, v2.id);
    expect(d?.video.id).toBe(v2.id);
    expect(d?.moduleTitle).toBe('Primeiros passos');
    expect(d?.siblings.map((s) => s.title)).toEqual(['v1', 'v2']);
    expect(await getVideo(testDb, draft.id)).toBeNull();

    await updateModule(testDb, m.id, { published: false });
    expect(await getVideo(testDb, v1.id)).toBeNull();
  });

  it('saveProgress upsert; watched é terminal; vídeo inexistente é no-op', async () => {
    const { user } = await createUser();
    const m = await seedModule();
    const v = await seedVideo(m.id);

    await saveProgress(testDb, user.id, v.id, 30, false);
    await saveProgress(testDb, user.id, v.id, 300, true);
    await saveProgress(testDb, user.id, v.id, 10, false); // volta posição, watched fica
    const p = await getMyProgress(testDb, user.id);
    expect(p[v.id]).toEqual({ watched: true, seconds: 10 });

    await expect(saveProgress(testDb, user.id, '00000000-0000-0000-0000-000000000000', 5, false)).resolves.toBeUndefined();
  });

  it('move troca vizinhos; extremo é no-op', async () => {
    const m = await seedModule();
    const v1 = await seedVideo(m.id, { title: 'v1' });
    const v2 = await seedVideo(m.id, { title: 'v2' });
    const v3 = await seedVideo(m.id, { title: 'v3' });

    await moveVideo(testDb, v3.id, 'up');
    await moveVideo(testDb, v1.id, 'up'); // topo: no-op
    const cat = await getCatalog(testDb);
    expect(cat[0].videos.map((v) => v.title)).toEqual(['v1', 'v3', 'v2']);
  });

  it('deleteModule cascade e retorna contagem', async () => {
    const m = await seedModule();
    await seedVideo(m.id);
    await seedVideo(m.id);
    const r = await deleteModule(testDb, m.id);
    expect(r.deletedVideos).toBe(2);
    expect(await getCatalog(testDb)).toEqual([]);
  });

  it('adminListTutorials inclui rascunhos', async () => {
    const m = await seedModule({ published: false });
    await seedVideo(m.id, { published: false });
    const list = await adminListTutorials(testDb);
    expect(list).toHaveLength(1);
    expect(list[0].videos).toHaveLength(1);
  });
});
