import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import {
  createScript, updateScript, deleteScript,
  listAllScripts, listActiveScripts, getActiveScriptBySlug,
} from './scripts';

const base = {
  title: 'Bot de Cobrança',
  shortDescription: 'Cobra clientes automático',
  description: 'Descrição completa do bot.',
  imageUrl: 'https://img/x.png',
  downloadUrl: 'https://drive/x.zip',
};

describe('services/scripts', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria com slug derivado do título', async () => {
    const s = await createScript(testDb, base);
    expect(s.slug).toBe('bot-de-cobranca');
    expect(s.active).toBe(true);
  });

  it('gera slug único quando o título repete', async () => {
    const a = await createScript(testDb, base);
    const b = await createScript(testDb, base);
    expect(a.slug).toBe('bot-de-cobranca');
    expect(b.slug).toBe('bot-de-cobranca-2');
  });

  it('listActiveScripts esconde inativos; listAllScripts mostra todos', async () => {
    await createScript(testDb, base);
    const inativo = await createScript(testDb, { ...base, title: 'Outro' });
    await updateScript(testDb, inativo.id, { ...base, title: 'Outro', active: false });
    expect((await listActiveScripts(testDb)).length).toBe(1);
    expect((await listAllScripts(testDb)).length).toBe(2);
  });

  it('getActiveScriptBySlug retorna null pra inativo/inexistente', async () => {
    const s = await createScript(testDb, base);
    await updateScript(testDb, s.id, { ...base, active: false });
    expect(await getActiveScriptBySlug(testDb, s.slug)).toBeNull();
    expect(await getActiveScriptBySlug(testDb, 'nao-existe')).toBeNull();
  });

  it('update re-sluga ao mudar título (sem colidir consigo mesmo)', async () => {
    const s = await createScript(testDb, base);
    const upd = await updateScript(testDb, s.id, { ...base, title: 'Novo Nome' });
    expect(upd?.slug).toBe('novo-nome');
  });

  it('delete remove', async () => {
    const s = await createScript(testDb, base);
    expect(await deleteScript(testDb, s.id)).toBe(true);
    expect(await listAllScripts(testDb)).toHaveLength(0);
  });
});
