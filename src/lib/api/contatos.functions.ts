import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

const PIX_KEY_TYPE_TO_LABEL: Record<string, string> = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  phone: 'Telefone',
  random: 'Aleatória',
};

const LABEL_TO_PIX_KEY_TYPE: Record<string, 'cpf' | 'cnpj' | 'email' | 'phone' | 'random'> = {
  cpf: 'cpf',
  cnpj: 'cnpj',
  'e-mail': 'email',
  email: 'email',
  telefone: 'phone',
  phone: 'phone',
  aleatória: 'random',
  aleatoria: 'random',
  random: 'random',
};

function pixKeyTypeToLabel(pixKeyType: string): string {
  return PIX_KEY_TYPE_TO_LABEL[pixKeyType] ?? pixKeyType;
}

function labelToPixKeyType(tipoChave: string): 'cpf' | 'cnpj' | 'email' | 'phone' | 'random' {
  const mapped = LABEL_TO_PIX_KEY_TYPE[tipoChave.trim().toLowerCase()];
  return mapped ?? 'random';
}

export const listarContatosFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarContatos } = await import('@/services/contatos');

    const db = getDb();
    const userId = context.userId;

    const contatos = await listarContatos(db, userId);

    return contatos.map((c) => ({
      id: c.id,
      nome: c.nome,
      chave: c.pixKey,
      tipoChave: pixKeyTypeToLabel(c.pixKeyType),
    }));
  });

export const criarContatoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    nome: z.string().min(1),
    chave: z.string().min(1),
    tipoChave: z.string(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { salvarContato } = await import('@/services/contatos');

    const db = getDb();
    const userId = context.userId;

    const contato = await salvarContato(db, userId, {
      nome: data.nome,
      pixKey: data.chave,
      pixKeyType: labelToPixKeyType(data.tipoChave),
      banco: null,
    });

    return {
      id: contato.id,
      nome: contato.nome,
      chave: contato.pixKey,
      tipoChave: pixKeyTypeToLabel(contato.pixKeyType),
    };
  });

export const removerContatoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    id: z.string(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { excluirContato } = await import('@/services/contatos');

    const db = getDb();
    const userId = context.userId;

    await excluirContato(db, userId, data.id);

    return { ok: true };
  });
