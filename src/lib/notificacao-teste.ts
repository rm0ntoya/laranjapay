/** Templates de notificação usados pela ferramenta de teste de envio no admin
 *  (`/admin/notificacoes-teste`). Espelham o texto real que os usuários recebem
 *  em produção (ver `notifyCobrancaPaid` em `src/services/cobranca.ts`), mas com
 *  uma contraparte/label genérica já que aqui não existe uma transação real. */

export const NOTIFICACAO_TEMPLATES = ['pix_recebido', 'saque_enviado', 'cobranca_paga'] as const;
export type NotificacaoTemplate = (typeof NOTIFICACAO_TEMPLATES)[number];

export const NOTIFICACAO_TEMPLATE_LABELS: Record<NotificacaoTemplate, string> = {
  pix_recebido: 'PIX recebido',
  saque_enviado: 'Saque enviado',
  cobranca_paga: 'Cobrança paga',
};

export function buildNotificacaoTeste(
  template: NotificacaoTemplate,
  valorReais: number,
): { title: string; body: string } {
  const valor = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valorReais);
  switch (template) {
    case 'pix_recebido':
      return { title: 'PIX recebido', body: `Você recebeu ${valor} de Cliente Teste` };
    case 'saque_enviado':
      return { title: 'Saque enviado', body: `Seu saque de ${valor} foi processado` };
    case 'cobranca_paga':
      return { title: 'Cobrança paga', body: `Sua cobrança de ${valor} foi paga` };
  }
}

export interface IntervaloConfig {
  quantidade: number;
  intervaloModo: 'fixo' | 'aleatorio';
  intervaloMinMinutos: number;
  intervaloMaxMinutos?: number;
}

/** Calcula o delay acumulado (em segundos) de cada notificação: a primeira
 *  dispara na hora (delay 0), as seguintes são espaçadas pelo intervalo fixo
 *  ou por um sorteio uniforme entre min/max minutos. `random` é injetável
 *  para tornar o modo aleatório determinístico em teste. */
export function computeDelaysSegundos(config: IntervaloConfig, random: () => number = Math.random): number[] {
  const delaysSegundos: number[] = [];
  let acumulado = 0;
  for (let i = 0; i < config.quantidade; i++) {
    if (i > 0) {
      const minutos =
        config.intervaloModo === 'fixo'
          ? config.intervaloMinMinutos
          : config.intervaloMinMinutos + random() * ((config.intervaloMaxMinutos ?? config.intervaloMinMinutos) - config.intervaloMinMinutos);
      acumulado += Math.round(minutos * 60);
    }
    delaysSegundos.push(acumulado);
  }
  return delaysSegundos;
}
