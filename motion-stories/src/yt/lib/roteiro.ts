import {TY} from './timings-yt';

export type Beat = {
  cena: keyof typeof TY;
  fala: string;
};

/**
 * Falas de narração, uma por cena. O vídeo renderiza MUDO: este texto vira
 * ROTEIRO-YT-LOVABLE.md com timecodes (npm run roteiro) pra ser gravado por
 * cima. A checagem de densidade (<= 3 palavras/segundo) mora no teste.
 */
export const ROTEIRO: Beat[] = [
  {cena: 'y01', fala: 'Os créditos do Lovable acabam rápido — e o upgrade é caro.'},
  {
    cena: 'y02',
    fala: 'Você tá no meio de um projeto, o contador zera, e aparece a tela de upgrade.',
  },
  {
    cena: 'y03',
    fala: 'Existe uma extensão que destrava créditos infinitos. E dentro do LaranjaPay, criar a conta dela é de graça.',
  },
  {cena: 'y04', fala: 'Passo um: criar sua conta.'},
  {
    cena: 'y05',
    fala: 'Entra em laranja.site, abre o painel e vai em Créditos Infinitos Lovable.',
  },
  {
    cena: 'y06',
    fala: 'Digita o e-mail que vai usar, o nome é opcional, escolhe a validade — pode ser vitalícia — e clica em Criar conta. Pronto: conta criada, sem pagar nada.',
  },
  {
    cena: 'y07',
    fala: 'A senha aparece uma única vez. Copia e guarda agora, porque não tem como recuperar depois.',
  },
  {cena: 'y08', fala: 'Passo dois: usar a extensão.'},
  {
    cena: 'y09',
    fala: 'Baixa a extensão ali no topo da página, instala, e entra com o e-mail e a senha que você acabou de criar. Do lado do Lovable, o contador vira infinito. Sem paywall.',
  },
  {cena: 'y10', fala: 'E dá pra vender isso.'},
  {
    cena: 'y11',
    fala: 'Na mesma tela você gera um link de revenda. Põe o preço — noventa e sete reais, por exemplo — escolhe quantos dias de acesso o comprador leva, e clica em Gerar link. A plataforma fica com vinte por cento, e você recebe setenta e sete e sessenta por venda.',
  },
  {
    cena: 'y12',
    fala: 'Quando alguém paga pelo seu link, o sistema cria a conta e manda a credencial por e-mail sozinho. A conta vai sem dispositivo — quem vincula o computador é o comprador, no primeiro login dele.',
  },
  {
    cena: 'y13',
    fala: 'Depois, você continua no controle: estende trinta dias, torna vitalícia, ou desvincula o dispositivo se o cliente trocar de computador.',
  },
  {
    cena: 'y14',
    fala: 'Resumindo: a extensão é grátis, você cria quantas contas quiser, e ainda pode revender com link próprio ficando com oitenta por cento de cada venda.',
  },
  {cena: 'y15', fala: 'Cria sua conta grátis no laranja.site — link na descrição.'},
];
