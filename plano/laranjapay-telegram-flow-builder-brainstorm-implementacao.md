# LaranjaPay Telegram Flow Builder — Brainstorming completo e plano de implementação

> Arquivo preparado para ser usado como briefing técnico no Claude Code.
> Objetivo: transformar a LaranjaPay em uma plataforma de criação de bots e funis profissionais para Telegram, com automações visuais, cobrança PIX, confirmação automática de pagamento, liberação de conteúdo, remarketing, afiliados e analytics.

---

## 1. Visão geral da ideia

A LaranjaPay deve evoluir de um gateway de pagamentos para uma plataforma completa de automação de vendas no Telegram.

A ideia é criar um módulo dentro do sistema chamado, provisoriamente:

- **LaranjaBot**
- **Laranja Flow**
- **LaranjaPay Automations**
- **Telegram Funnels**
- **Bot Builder LaranjaPay**

Esse módulo permitirá que cada usuário/lojista da LaranjaPay cadastre um bot do Telegram e crie fluxos visuais de mensagens usando um sistema de nós, semelhante a plataformas como ManyChat, mas focado em venda de conteúdo digital, grupos VIP, canais pagos, cobranças PIX e funis de conversão no Telegram.

O usuário final da LaranjaPay deve conseguir montar automações como:

```txt
Usuário inicia o bot no Telegram
↓
Bot envia mensagem de boas-vindas
↓
Bot apresenta uma oferta
↓
Usuário clica em “Quero comprar”
↓
Sistema gera cobrança PIX pela LaranjaPay
↓
Bot envia QR Code e PIX copia e cola
↓
Sistema aguarda pagamento
↓
Pagamento aprovado via webhook
↓
Bot libera link privado do grupo/canal/conteúdo
↓
Sistema registra venda, comissão de afiliado e analytics
```

A proposta é permitir que o lojista venda produtos, comunidades, conteúdos e assinaturas diretamente pelo Telegram, sem precisar contratar ferramentas externas de automação, programadores, gateways separados ou plataformas de checkout.

---

## 2. Referências de mercado e inspiração

### 2.1 SharkBot

Referência citada pelo usuário: https://sharkbot.com.br/

O SharkBot se posiciona como uma plataforma de bot de vendas no Telegram com PIX automático, gestão de leads, campanhas, remarketing e rastreamento de conversões.

A LaranjaPay pode usar esse mercado como referência, mas deve ir além criando um produto mais completo:

- Não apenas um bot pronto de venda.
- Não apenas PIX automático.
- Não apenas campanhas.
- Sim um **construtor visual de funis**.
- Sim uma plataforma com **nós customizáveis**.
- Sim uma integração nativa com gateway, afiliados, privacidade, cobranças, webhooks e analytics.

### 2.2 ManyChat

Referência de UX e automação visual:

- Flow Builder visual.
- Blocos de mensagem.
- Delay inteligente.
- Coleta de dados.
- Condições.
- Requisições externas/API.
- Segmentação.
- Automação por eventos.

A LaranjaPay deve se inspirar no conceito de arrastar nós e conectar ações, mas com foco em:

- Telegram.
- PIX.
- Conteúdo pago.
- Grupos e canais VIP.
- Afiliados.
- Comissões.
- Pagamentos aprovados/pendentes/expirados.
- Recuperação de PIX abandonado.
- Privacidade do recebedor.

### 2.3 Telegram Bot API

A implementação deve usar a Telegram Bot API para:

- Receber mensagens.
- Receber comandos.
- Receber callbacks de botões inline.
- Enviar mensagens.
- Enviar fotos.
- Enviar vídeos.
- Enviar documentos.
- Enviar áudios.
- Enviar voice messages.
- Enviar video notes.
- Criar botões inline.
- Gerenciar comandos.
- Gerenciar grupos/canais quando o bot for admin.
- Criar links de convite quando possível.
- Consultar membros de grupo/canal quando o bot tiver permissão.

Fonte principal: https://core.telegram.org/bots/api

---

## 3. Posicionamento do produto

A frase central do produto deve ser:

> A LaranjaPay permite criar bots e funis de venda no Telegram com mensagens automáticas, cobrança PIX, confirmação de pagamento e liberação de conteúdo, tudo em um construtor visual profissional.

Outra versão mais comercial:

> Venda conteúdos, grupos VIP e assinaturas no Telegram com PIX automático e automações visuais, sem programar.

Outra versão para desenvolvedores:

> Um Flow Builder integrado ao gateway LaranjaPay, permitindo criar automações conversacionais no Telegram com eventos, nós, webhooks, pagamentos PIX, afiliados e entrega automática.

---

## 4. Público-alvo

O produto deve atender principalmente:

1. Donos de grupos VIP no Telegram.
2. Criadores de conteúdo.
3. Vendedores de cursos, comunidades e mentorias.
4. Afiliados e infoprodutores.
5. Donos de canais de sinais, análises ou conteúdo recorrente.
6. Pequenos negócios que vendem pelo Telegram.
7. Desenvolvedores que querem automatizar vendas e pagamentos via bot.
8. Clientes da LaranjaPay que querem um checkout conversacional.

---

## 5. Diferencial da LaranjaPay

A LaranjaPay não deve copiar apenas o SharkBot. O diferencial é juntar:

```txt
Gateway PIX + Automação Telegram + Funil visual + Afiliados + Privacidade + Analytics
```

Diferenciais importantes:

1. **PIX nativo via LaranjaPay**
   - O cliente não precisa integrar gateway externo.
   - Cobranças, confirmações e webhooks ficam dentro do ecossistema LaranjaPay.

2. **Privacidade no pagamento**
   - A comunicação comercial pode destacar que o recebedor não precisa expor seu nome diretamente ao pagador, seguindo a proposta da LaranjaPay.

3. **Funil visual estilo ManyChat**
   - Fluxos com nós, conexões, condições, delays e eventos.

4. **Venda direta de conteúdo no Telegram**
   - Produto, pagamento, entrega e renovação no mesmo lugar.

5. **Sistema de afiliados integrado**
   - O lead pode entrar no bot por link com parâmetro de afiliado.
   - A venda gera comissão automaticamente.
   - A comissão deve ser configurável no painel admin.
   - A comissão do afiliado deve ser calculada sobre a margem real da LaranjaPay, não sobre o valor bruto.

6. **Modo demo/real para afiliados e criadores**
   - Um botão secreto/discreto permite alternar entre conta real e conta demo.
   - O modo demo pode mostrar saldo fictício para gravações.
   - O modo real mostra ganhos verdadeiros.

7. **Analytics por nó**
   - Saber onde o lead abandonou.
   - Ver conversão por etapa.
   - Ver receita por fluxo, produto e campanha.

---

## 6. Modelo de taxa e afiliados

A plataforma deve preservar a lógica de taxas definida para a LaranjaPay:

- Taxa cobrada do cliente/lojista: **4,5%**.
- Custo do provedor/gateway upstream: **3,5%**.
- Margem líquida real da LaranjaPay: **1,0%**.
- Comissão do afiliado: uma porcentagem configurável **sobre a margem líquida de 1,0%**, não sobre a taxa cheia de 4,5% e não sobre o valor bruto da transação.

Exemplo:

```txt
Venda: R$ 100,00
Taxa cobrada: 4,5% = R$ 4,50
Custo upstream: 3,5% = R$ 3,50
Margem LaranjaPay: R$ 1,00
Comissão do afiliado: 50% da margem = R$ 0,50
Lucro líquido final da LaranjaPay após afiliado: R$ 0,50
```

O painel admin deve permitir configurar:

- Taxa padrão por lojista.
- Custo estimado ou real do provedor.
- Margem líquida.
- Percentual de comissão por afiliado.
- Comissão por produto.
- Comissão por campanha.
- Comissão fixa ou variável.
- Período de atribuição.
- Regra de elegibilidade.
- Comissão apenas em pagamento aprovado.
- Estorno de comissão em caso de reembolso/chargeback/MED.

---

## 7. Experiência do usuário no painel

### 7.1 Menu principal sugerido

Dentro da LaranjaPay, criar uma área chamada **Bots & Fluxos**.

Menu:

```txt
Bots & Fluxos
├── Dashboard
├── Meus Bots
├── Fluxos
├── Produtos
├── Leads
├── Campanhas
├── Grupos e Canais
├── Pagamentos
├── Afiliados
├── Templates
├── Logs
└── Configurações
```

---

### 7.2 Tela “Meus Bots”

Função: permitir que o lojista cadastre e gerencie bots do Telegram.

Campos do cadastro:

- Nome interno do bot.
- Token do BotFather.
- Username do bot.
- Nome público.
- Descrição curta.
- Descrição completa.
- Foto/avatar.
- Bot ativo/inativo.
- Conta LaranjaPay vinculada.
- Produto padrão.
- Fluxo padrão de `/start`.
- Timezone.
- Idioma.
- Webhook status.
- Último evento recebido.
- Total de leads.
- Total de vendas.
- Receita gerada.

Ações:

- Validar token.
- Conectar bot.
- Reconfigurar webhook.
- Pausar bot.
- Testar bot.
- Abrir bot no Telegram.
- Duplicar bot.
- Excluir bot.

Regras:

- O token deve ser criptografado no banco.
- Nunca exibir token completo após salvar.
- Permitir rotação de token.
- Registrar logs de alteração.

---

### 7.3 Tela “Fluxos”

Função: listar e criar automações.

Cada fluxo deve ter:

- Nome.
- Descrição.
- Bot vinculado.
- Status: rascunho, publicado, pausado, arquivado.
- Versão atual.
- Última edição.
- Última publicação.
- Entradas no fluxo.
- Receita atribuída.
- Conversão.

Ações:

- Criar fluxo.
- Editar fluxo.
- Duplicar fluxo.
- Testar fluxo.
- Publicar fluxo.
- Reverter versão.
- Exportar JSON.
- Importar JSON.
- Arquivar.

---

### 7.4 Flow Builder visual

O Flow Builder é o coração do produto.

Requisitos visuais:

- Canvas com nós arrastáveis.
- Conexões por setas.
- Zoom in/out.
- Mini mapa.
- Auto-organização.
- Seleção múltipla.
- Duplicar nó.
- Copiar/colar nós.
- Agrupar nós.
- Comentários.
- Cores por categoria.
- Busca de nós.
- Validação antes de publicar.
- Histórico de versões.
- Simulador.

Bibliotecas possíveis:

- React Flow / xyflow para canvas visual.
- Zustand ou Redux para estado do editor.
- Zod para validação de schemas.
- TanStack Query para chamadas API.
- Tailwind para UI.

A identidade visual deve seguir o estilo LaranjaPay:

- Laranja principal: `#FF6A00`.
- Branco.
- Grafite/preto suave.
- UI limpa, fintech, profissional.
- Cards, dashboards, linhas de conexão e badges claros.

---

## 8. Tipos de nós do Flow Builder

A arquitetura deve tratar cada nó como um tipo com schema próprio.

Cada nó deve ter:

```ts
interface FlowNode {
  id: string
  type: string
  name: string
  position: { x: number; y: number }
  config: Record<string, unknown>
  outputs: NodeOutput[]
  metadata?: Record<string, unknown>
}
```

Cada conexão deve ter:

```ts
interface FlowEdge {
  id: string
  sourceNodeId: string
  sourceHandle: string
  targetNodeId: string
  targetHandle: string
  conditionLabel?: string
}
```

---

## 9. Nós de gatilho

### 9.1 Trigger: `/start`

Inicia fluxo quando o usuário abre o bot.

Configurações:

- Aceitar qualquer `/start`.
- Aceitar `/start` com parâmetro.
- Salvar parâmetro em variável.
- Identificar afiliado/campanha pelo parâmetro.

Variáveis:

```txt
{{telegram.id}}
{{telegram.chat_id}}
{{telegram.first_name}}
{{telegram.last_name}}
{{telegram.username}}
{{telegram.language_code}}
{{telegram.start_parameter}}
{{lead.origin}}
{{affiliate.code}}
```

Exemplo de link:

```txt
https://t.me/NomeDoBot?start=aff_123
https://t.me/NomeDoBot?start=campanha_tiktok_01
```

---

### 9.2 Trigger: mensagem recebida

Inicia fluxo quando o usuário envia uma mensagem.

Filtros:

- Qualquer mensagem.
- Texto contém palavra.
- Texto é exatamente igual.
- Texto começa com.
- Texto termina com.
- Mensagem é número.
- Mensagem é e-mail.
- Mensagem é telefone.
- Mensagem é CPF/CNPJ.
- Mensagem contém mídia.
- Mensagem contém foto.
- Mensagem contém documento.
- Mensagem contém áudio.
- Mensagem contém voice message.
- Mensagem contém localização.
- Mensagem contém contato.
- Mensagem contém comando.

---

### 9.3 Trigger: palavra-chave

Exemplos:

```txt
"vip" → iniciar fluxo de venda VIP
"suporte" → iniciar atendimento
"cancelar" → iniciar cancelamento
"renovar" → iniciar renovação
```

Configurações:

- Case-sensitive: sim/não.
- Remover acentos: sim/não.
- Palavra exata ou contém.
- Prioridade entre palavras-chave.

---

### 9.4 Trigger: clique em botão

Acionado por callback query de botão inline.

Exemplos:

```txt
[Quero comprar]
[Ver planos]
[Tenho dúvida]
[Já paguei]
[Gerar novo PIX]
```

Configurações:

- Callback data.
- Identificador interno do botão.
- Caminho de saída.

---

### 9.5 Trigger: pagamento aprovado

Acionado quando a LaranjaPay recebe webhook de pagamento aprovado.

Eventos:

- `payment.created`
- `payment.pending`
- `payment.paid`
- `payment.expired`
- `payment.cancelled`
- `payment.refunded`
- `payment.chargeback`
- `payment.med_blocked`

---

### 9.6 Trigger: assinatura vencendo

Para produtos recorrentes.

Exemplos:

```txt
Assinatura vence em 3 dias → enviar aviso
Assinatura vence amanhã → gerar PIX de renovação
Assinatura venceu → remover acesso
```

---

### 9.7 Trigger: usuário entrou/saiu do grupo

Quando possível pelo Telegram e permissões do bot.

Uso:

- Boas-vindas.
- Registrar entrada.
- Registrar saída.
- Reativação.
- Controle de acesso.

---

## 10. Nós de mensagem

### 10.1 Enviar mensagem de texto

Configurações:

- Texto.
- Suporte a variáveis.
- Markdown/HTML.
- Link preview ligado/desligado.
- Envio silencioso.
- Responder mensagem anterior.
- Proteger conteúdo.
- Botões inline.

Exemplo:

```txt
Olá {{telegram.first_name}}, seja bem-vindo ao nosso VIP.

Hoje a entrada está por apenas R$ {{product.price}}.

Clique abaixo para gerar seu PIX.
```

---

### 10.2 Enviar imagem/foto

Configurações:

- Upload.
- URL externa.
- File ID do Telegram.
- Legenda.
- Botões.
- Proteger conteúdo.

Uso:

- Banner de oferta.
- Capa de produto.
- Print de resultado.
- Depoimento.

---

### 10.3 Enviar vídeo

Configurações:

- Upload.
- URL.
- File ID.
- Legenda.
- Botões.
- Thumbnail.
- Proteger conteúdo.

Uso:

- VSL curta.
- Tutorial.
- Prova social.
- Demonstração.

---

### 10.4 Enviar áudio

Configurações:

- Upload.
- URL.
- File ID.
- Legenda opcional.

Uso:

- Mensagem humanizada.
- Explicação de oferta.
- Follow-up.

---

### 10.5 Enviar voice message

Enviar áudio como mensagem de voz.

Uso:

- Dar sensação mais pessoal.
- Recuperação de lead.
- Atendimento simulado.

---

### 10.6 Enviar video note

Enviar nota de vídeo circular.

Uso:

- Apresentação curta.
- Mensagem mais humana.
- Oferta pessoal.

---

### 10.7 Enviar documento/arquivo

Configurações:

- Upload.
- URL.
- File ID.
- Legenda.
- Botões.

Uso:

- PDF.
- E-book.
- Planilha.
- Aula.
- Material bônus.
- Comprovante.

---

### 10.8 Enviar localização

Uso:

- Evento presencial.
- Loja física.
- Encontro.

---

### 10.9 Enviar contato

Uso:

- Suporte.
- Atendimento humano.
- Comercial.

---

### 10.10 Enviar enquete/poll

Uso:

- Pesquisa rápida.
- Qualificação.
- Engajamento.

---

## 11. Nós de entrada/coleta de dados

### 11.1 Aguardar resposta

O bot pergunta algo e espera o usuário responder.

Configurações:

- Pergunta.
- Campo onde salvar resposta.
- Tipo esperado.
- Tempo máximo de espera.
- Mensagem se inválido.
- Número máximo de tentativas.
- Caminho se respondeu.
- Caminho se não respondeu.

Tipos de validação:

- Texto livre.
- Número.
- E-mail.
- Telefone.
- CPF.
- CNPJ.
- Data.
- URL.
- Instagram.
- Arquivo.
- Foto.
- Áudio.
- Localização.

Exemplo:

```txt
Pergunta: Qual é o seu melhor e-mail?
Salvar em: lead.email
Validar como: e-mail
Timeout: 10 minutos
Se não responder: enviar follow-up
```

---

### 11.2 Pergunta com botões

Exemplo:

```txt
Qual plano você quer?

[7 dias - R$ 19,90]
[30 dias - R$ 49,90]
[Vitalício - R$ 97,00]
```

Cada botão deve levar para uma saída diferente.

---

### 11.3 Formulário conversacional

Um nó composto para perguntas sequenciais.

Exemplo:

```txt
1. Perguntar nome
2. Perguntar e-mail
3. Perguntar telefone
4. Perguntar interesse
5. Salvar lead
6. Continuar para oferta
```

---

## 12. Nós de condição

### 12.1 Condição simples

Exemplo:

```txt
Se {{lead.email}} existe → continuar
Senão → pedir e-mail
```

Operadores:

- Existe.
- Não existe.
- Igual.
- Diferente.
- Contém.
- Não contém.
- Maior que.
- Menor que.
- Entre.
- Começa com.
- Termina com.
- Está em lista.
- Não está em lista.

---

### 12.2 Condição por pagamento

Exemplo:

```txt
Se payment.status = paid → liberar acesso
Se payment.status = pending → aguardar
Se payment.status = expired → gerar novo PIX
```

---

### 12.3 Condição por tag

Tags possíveis:

```txt
lead_quente
comprou_vip
abandonou_pix
pediu_suporte
assinante_ativo
assinante_vencido
aff_123
blacklist
```

---

### 12.4 Condição por origem

Exemplo:

```txt
Se origin = campanha_tiktok → oferta A
Se origin = afiliado_123 → atribuir comissão
Se origin = organic → oferta padrão
```

---

### 12.5 Condição por tempo

Exemplo:

```txt
Se última interação > 7 dias → campanha de reativação
Se assinatura vence amanhã → renovar
```

---

## 13. Nós de pagamento LaranjaPay

### 13.1 Gerar cobrança PIX

Configurações:

- Produto.
- Valor fixo.
- Valor dinâmico.
- Descrição.
- Expiração.
- Cliente/lead vinculado.
- Afiliado vinculado.
- Metadata.
- URL de callback interna.
- Split/comissão.
- Taxa aplicada.
- Cupom aplicado.

Saídas geradas:

```txt
{{payment.id}}
{{payment.amount}}
{{payment.status}}
{{payment.pix_copy_paste}}
{{payment.qrcode_url}}
{{payment.expires_at}}
{{payment.checkout_url}}
{{payment.created_at}}
```

Regras técnicas:

- Valor sempre em centavos internamente.
- Idempotência obrigatória.
- Metadata deve conter `tenant_id`, `bot_id`, `flow_id`, `node_id`, `lead_id`, `affiliate_id`, `product_id`.
- Webhook deve deduplicar por `providerEventId`.
- Nunca processar o mesmo pagamento duas vezes.

---

### 13.2 Enviar cobrança PIX

Esse nó envia automaticamente:

- Texto com instruções.
- QR Code como imagem.
- PIX copia e cola.
- Botão “Já paguei”.
- Botão “Gerar novo PIX”.
- Botão “Falar com suporte”.

Exemplo de mensagem:

```txt
Perfeito, {{telegram.first_name}}.

Seu PIX de R$ {{payment.amount_formatted}} foi gerado.

PIX copia e cola:
{{payment.pix_copy_paste}}

Depois do pagamento, seu acesso será liberado automaticamente.
```

---

### 13.3 Aguardar pagamento

Configurações:

- Tempo máximo.
- Caminho se pago.
- Caminho se pendente.
- Caminho se expirado.
- Caminho se cancelado.
- Caminho se houve erro.

Exemplo:

```txt
Aguardar por 15 minutos.
Se pago → liberar acesso.
Se não pago → enviar recuperação.
```

---

### 13.4 Confirmar pagamento

Acionado por webhook ou atualização interna.

Ações:

- Atualizar status.
- Enviar confirmação.
- Adicionar tag de comprador.
- Registrar comissão.
- Liberar acesso.
- Notificar lojista.
- Iniciar fluxo de pós-venda.

---

### 13.5 Recuperação de PIX abandonado

Fluxo padrão:

```txt
Gerou PIX
↓
Não pagou em 10 minutos
↓
Enviar lembrete
↓
Não pagou em 1 hora
↓
Enviar bônus
↓
Não pagou em 24 horas
↓
Enviar última oferta
```

---

### 13.6 Gerar desconto/cupom

Configurações:

- Tipo: percentual ou fixo.
- Valor.
- Validade.
- Limite de uso.
- Produto aplicável.
- Condição de ativação.

Exemplo:

```txt
Se não pagar em 15 minutos → oferecer 10% de desconto.
```

---

## 14. Nós de entrega/liberação de acesso

### 14.1 Enviar link privado

Configurações:

- Link fixo.
- Link único.
- Link expira em X minutos.
- Link de uso único.
- Mensagem personalizada.

---

### 14.2 Gerar link de convite do Telegram

Quando o bot for admin no grupo/canal e tiver permissão.

Configurações:

- Grupo/canal.
- Expiração.
- Limite de uso.
- Revogar após entrada.
- Registrar acesso.

---

### 14.3 Liberar arquivo/conteúdo

Exemplos:

- PDF.
- Aula.
- Link de área de membros.
- Bônus.
- Planilha.

---

### 14.4 Adicionar acesso por período

Exemplo:

```txt
Produto: Grupo VIP mensal
Duração: 30 dias
Pagamento aprovado: criar access_grant válido até +30 dias
```

---

### 14.5 Remover acesso

Uso:

- Assinatura vencida.
- Estorno.
- Chargeback.
- MED/bloqueio.
- Cancelamento manual.

Ação:

- Revogar link.
- Remover do grupo/canal quando possível.
- Marcar lead como vencido.
- Enviar aviso.

---

## 15. Nós de automação avançada

### 15.1 Delay

Configurações:

- Esperar X segundos/minutos/horas/dias.
- Esperar até data/hora específica.
- Respeitar horário permitido de envio.
- Cancelar se usuário responder antes.

---

### 15.2 Se não responder em X tempo

Exemplo:

```txt
Perguntar: Você quer entrar hoje?
Timeout: 10 minutos
Se respondeu: continuar
Se não respondeu: enviar follow-up
```

---

### 15.3 Se não pagar em X tempo

Exemplo:

```txt
Pagamento pendente por 15 minutos → enviar lembrete
Pagamento pendente por 1 hora → oferecer bônus
Pagamento expirado → gerar novo PIX
```

---

### 15.4 Horário permitido de envio

Configuração:

```txt
Enviar apenas entre 08:00 e 22:00 no fuso do lojista.
Se cair fora do horário, reagendar para próximo horário permitido.
```

---

### 15.5 Randomizador/A-B test

Exemplo:

```txt
50% → Mensagem A
50% → Mensagem B
```

Métricas:

- CTR.
- Conversão em PIX gerado.
- Conversão em PIX pago.
- Receita por variação.

---

### 15.6 Pular para outro fluxo

Exemplo:

```txt
Se comprou → iniciar fluxo de onboarding.
Se pediu suporte → iniciar fluxo de atendimento.
```

---

### 15.7 Encerrar fluxo

Finaliza execução atual.

---

### 15.8 Nota interna

Nó visual apenas para organização.

---

## 16. Nós de atendimento humano

### 16.1 Notificar atendente

Canais possíveis:

- Painel LaranjaPay.
- Telegram interno do lojista.
- E-mail.
- Webhook externo.

Exemplo:

```txt
Lead {{telegram.first_name}} pediu suporte no produto {{product.name}}.
```

---

### 16.2 Pausar bot

Configurações:

- Pausar por tempo.
- Pausar até atendente liberar.
- Pausar apenas um fluxo.
- Pausar todas as automações do lead.

---

### 16.3 Caixa de entrada humana

Criar uma inbox dentro da LaranjaPay:

- Conversas abertas.
- Dados do lead.
- Tags.
- Histórico.
- Pagamentos.
- Última cobrança.
- Botão para assumir conversa.
- Botão para devolver ao bot.

---

## 17. Nós de integração externa

### 17.1 HTTP Request/Webhook

Configurações:

- Método: GET, POST, PUT, PATCH, DELETE.
- URL.
- Headers.
- Body JSON.
- Timeout.
- Retry.
- Mapeamento de resposta.
- Caminho de sucesso.
- Caminho de erro.

Exemplo:

```json
{
  "telegram_id": "{{telegram.id}}",
  "name": "{{telegram.first_name}}",
  "email": "{{lead.email}}",
  "payment_id": "{{payment.id}}",
  "payment_status": "{{payment.status}}"
}
```

---

### 17.2 Google Sheets/CRM futuramente

Não precisa estar no MVP, mas a arquitetura deve permitir integrações futuras.

---

## 18. Variáveis do sistema

### 18.1 Variáveis Telegram

```txt
{{telegram.id}}
{{telegram.chat_id}}
{{telegram.first_name}}
{{telegram.last_name}}
{{telegram.username}}
{{telegram.language_code}}
{{telegram.start_parameter}}
{{telegram.last_message_text}}
{{telegram.last_callback_data}}
```

### 18.2 Variáveis do lead

```txt
{{lead.id}}
{{lead.name}}
{{lead.email}}
{{lead.phone}}
{{lead.tags}}
{{lead.origin}}
{{lead.created_at}}
{{lead.last_interaction_at}}
```

### 18.3 Variáveis de pagamento

```txt
{{payment.id}}
{{payment.amount}}
{{payment.amount_formatted}}
{{payment.status}}
{{payment.pix_copy_paste}}
{{payment.qrcode_url}}
{{payment.expires_at}}
{{payment.paid_at}}
```

### 18.4 Variáveis de produto

```txt
{{product.id}}
{{product.name}}
{{product.price}}
{{product.price_formatted}}
{{product.description}}
{{product.access_days}}
{{product.delivery_type}}
```

### 18.5 Variáveis de afiliado

```txt
{{affiliate.id}}
{{affiliate.name}}
{{affiliate.code}}
{{affiliate.commission_percent}}
{{affiliate.commission_amount}}
```

### 18.6 Variáveis do fluxo

```txt
{{flow.id}}
{{flow.name}}
{{node.id}}
{{node.name}}
{{execution.id}}
{{last_response}}
{{last_button_clicked}}
```

---

## 19. Produtos e vendas

Criar módulo de produtos integrado aos fluxos.

### 19.1 Campos do produto

- Nome.
- Descrição.
- Preço.
- Imagem.
- Status.
- Tipo de entrega.
- Duração do acesso.
- Grupo/canal vinculado.
- Arquivo vinculado.
- Link externo.
- Produto recorrente: sim/não.
- Comissão de afiliado.
- Taxa customizada.
- Bônus.

### 19.2 Tipos de entrega

```txt
Link privado
Grupo Telegram
Canal Telegram
Arquivo
Mensagem protegida
Sequência de conteúdos
Link externo
Acesso manual
```

---

## 20. Assinaturas

Para vender grupos/canais recorrentes.

Recursos:

- Plano semanal.
- Plano mensal.
- Plano trimestral.
- Plano anual.
- Vitalício.
- Renovação manual via PIX.
- Cobrança antes do vencimento.
- Aviso de vencimento.
- Remoção automática se não renovar.
- Histórico de pagamentos.
- Prorrogação manual pelo admin.

Fluxo de assinatura:

```txt
Pagamento aprovado
↓
Criar assinatura ativa
↓
Liberar acesso por 30 dias
↓
3 dias antes: avisar vencimento
↓
1 dia antes: gerar PIX de renovação
↓
Se pagar: renovar
↓
Se não pagar: remover acesso
```

---

## 21. Afiliados

### 21.1 Atribuição por link

Exemplo:

```txt
https://t.me/BotDoCliente?start=aff_123
```

Ao entrar:

- Salvar `affiliate_id`.
- Salvar origem.
- Salvar campanha.
- Salvar timestamp.
- Aplicar regra de atribuição.

### 21.2 Regras de atribuição

- Primeiro clique.
- Último clique.
- Janela de atribuição em dias.
- Bloquear autoindicação.
- Bloquear fraude básica.
- Comissão apenas se pagamento aprovado.
- Estorno remove comissão.

### 21.3 Dashboard do afiliado

Mostrar:

- Cliques.
- Leads gerados.
- PIX gerados.
- PIX pagos.
- Receita bruta gerada.
- Margem LaranjaPay gerada.
- Comissão acumulada.
- Comissão pendente.
- Comissão liberada.
- Comissão paga.
- Link do afiliado.
- Produtos permitidos.

### 21.4 Modo demo/real

Recurso importante para criadores e afiliados.

- Conta real: mostra dados reais.
- Conta demo: mostra dados fictícios.
- Botão secreto/discreto disponível apenas para afiliado autenticado.
- O botão não deve aparecer em gravações comuns.
- O admin pode configurar saldo fictício, vendas fictícias e gráficos fictícios.
- Saldo demo nunca permite saque.

---

## 22. Campanhas e remarketing

### 22.1 Segmentos automáticos

```txt
Gerou PIX e não pagou
Clicou em comprar
Viu oferta
Comprou uma vez
Comprou mais de uma vez
Assinatura vencida
Usuário inativo há 7 dias
Lead veio do afiliado X
Lead respondeu “caro”
Lead pediu desconto
Lead pediu suporte
```

### 22.2 Criar campanha

Campos:

- Nome.
- Bot.
- Segmento.
- Mensagem.
- Mídia.
- Botões.
- Horário de envio.
- Limite diário.
- Respeitar opt-out.
- Status.

### 22.3 Sequências

Exemplo:

```txt
Dia 0: Boas-vindas
Dia 1: Prova social
Dia 2: Oferta
Dia 3: Bônus
Dia 5: Última chamada
```

---

## 23. Analytics

### 23.1 Métricas por fluxo

- Entradas no fluxo.
- Leads únicos.
- Mensagens enviadas.
- Botões clicados.
- Taxa de resposta.
- PIX gerados.
- PIX pagos.
- Conversão em pagamento.
- Receita bruta.
- Taxa cobrada.
- Margem estimada.
- Comissão de afiliados.
- Receita líquida.
- Tempo médio até pagamento.
- Abandono por etapa.

### 23.2 Métricas por nó

No próprio canvas, cada nó deve mostrar:

```txt
1.240 passaram aqui
430 clicaram
210 geraram PIX
89 pagaram
Conversão: 7,1%
Receita: R$ 8.900,00
```

### 23.3 Métricas por produto

- Vendas.
- Receita.
- Conversão.
- Reembolso.
- Assinantes ativos.
- Churn.
- Renovações.

### 23.4 Métricas por afiliado

- Cliques.
- Leads.
- Vendas.
- Receita.
- Comissão.
- Taxa de conversão.

---

## 24. Arquitetura técnica sugerida

### 24.1 Visão geral

```txt
Telegram Webhook
   ↓
Telegram Gateway Service
   ↓
Event Normalizer
   ↓
Flow Engine
   ↓
Node Executor
   ├── Telegram Sender
   ├── Payment Service LaranjaPay
   ├── Scheduler/Queue
   ├── Affiliate Service
   ├── Access Control Service
   └── Webhook/Integration Service
   ↓
Database + Logs + Analytics
```

---

### 24.2 Serviços principais

#### Telegram Gateway Service

Responsável por:

- Receber updates do Telegram.
- Validar bot pelo token/webhook secret.
- Identificar tenant e bot.
- Normalizar evento.
- Enviar evento para fila.
- Responder rapidamente ao Telegram.

#### Flow Engine

Responsável por:

- Carregar versão publicada do fluxo.
- Identificar estado atual do lead.
- Executar nós.
- Resolver variáveis.
- Avaliar condições.
- Criar espera por resposta/pagamento.
- Continuar execução quando evento futuro chegar.

#### Node Executor

Responsável por executar cada tipo de nó.

Exemplo:

```ts
interface NodeExecutor<TConfig> {
  type: string
  execute(ctx: ExecutionContext, config: TConfig): Promise<NodeExecutionResult>
}
```

#### Scheduler/Queue

Necessário para:

- Delays.
- Timeouts.
- Follow-ups.
- Expiração de PIX.
- Renovação de assinatura.
- Remoção de acesso.
- Campanhas em massa.

Sugestões:

- BullMQ + Redis.
- Cloud Tasks.
- SQS.
- RabbitMQ.

#### Payment Service

Responsável por:

- Criar cobrança.
- Receber webhook.
- Atualizar status.
- Deduplicar evento.
- Calcular taxa.
- Calcular comissão.
- Disparar evento interno.

#### Access Control Service

Responsável por:

- Criar acesso.
- Liberar link.
- Controlar validade.
- Remover acesso.
- Revogar convite.

#### Analytics Service

Responsável por:

- Registrar eventos.
- Agregar métricas.
- Mostrar conversão por nó.
- Gerar relatórios.

---

## 25. Modelo de dados sugerido

### 25.1 Tabelas principais

```txt
tenants
users
telegram_bots
telegram_contacts
telegram_chats
flows
flow_versions
flow_nodes
flow_edges
flow_executions
flow_execution_states
flow_events
contact_fields
contact_tags
products
payments
payment_events
subscriptions
telegram_groups
access_grants
affiliates
affiliate_attributions
affiliate_commissions
campaigns
campaign_deliveries
message_logs
webhook_logs
audit_logs
```

---

### 25.2 telegram_bots

Campos:

```txt
id
tenant_id
name
username
bot_token_encrypted
webhook_secret
status
default_flow_id
timezone
language
last_update_at
created_at
updated_at
```

---

### 25.3 telegram_contacts

Campos:

```txt
id
tenant_id
bot_id
telegram_user_id
chat_id
first_name
last_name
username
language_code
origin
affiliate_id
tags
custom_fields
last_message_at
created_at
updated_at
```

---

### 25.4 flows

Campos:

```txt
id
tenant_id
bot_id
name
description
status
published_version_id
created_at
updated_at
```

---

### 25.5 flow_versions

Campos:

```txt
id
flow_id
version_number
status
nodes_json
edges_json
created_by
published_at
created_at
```

---

### 25.6 flow_executions

Campos:

```txt
id
tenant_id
bot_id
flow_id
flow_version_id
contact_id
status
current_node_id
variables_json
waiting_for
waiting_until
started_at
finished_at
created_at
updated_at
```

`waiting_for` exemplos:

```txt
message
button
payment
timeout
external_webhook
```

---

### 25.7 payments

Campos:

```txt
id
tenant_id
bot_id
flow_id
execution_id
contact_id
product_id
affiliate_id
amount_cents
fee_percent
provider_cost_percent
platform_margin_cents
affiliate_commission_cents
status
pix_copy_paste
qrcode_url
expires_at
paid_at
metadata_json
created_at
updated_at
```

---

### 25.8 payment_events

Campos:

```txt
id
payment_id
provider_event_id
event_type
payload_json
processed_at
created_at
```

Regra:

- `provider_event_id` deve ser único para deduplicação.

---

### 25.9 affiliate_commissions

Campos:

```txt
id
tenant_id
affiliate_id
payment_id
amount_cents
base_margin_cents
commission_percent
status
available_at
paid_at
created_at
updated_at
```

Status:

```txt
pending
available
paid
cancelled
reversed
blocked
```

---

## 26. API interna sugerida

### 26.1 Bots

```http
GET    /api/bots
POST   /api/bots
GET    /api/bots/:botId
PATCH  /api/bots/:botId
DELETE /api/bots/:botId
POST   /api/bots/:botId/validate-token
POST   /api/bots/:botId/setup-webhook
POST   /api/bots/:botId/test
```

### 26.2 Telegram webhook

```http
POST /api/telegram/webhook/:botId/:secret
```

### 26.3 Fluxos

```http
GET    /api/flows
POST   /api/flows
GET    /api/flows/:flowId
PATCH  /api/flows/:flowId
DELETE /api/flows/:flowId
POST   /api/flows/:flowId/versions
POST   /api/flows/:flowId/publish
POST   /api/flows/:flowId/test
POST   /api/flows/:flowId/duplicate
```

### 26.4 Produtos

```http
GET    /api/products
POST   /api/products
GET    /api/products/:productId
PATCH  /api/products/:productId
DELETE /api/products/:productId
```

### 26.5 Pagamentos

```http
POST /api/payments/pix
GET  /api/payments/:paymentId
POST /api/payments/:paymentId/cancel
POST /api/payments/webhook
```

### 26.6 Leads

```http
GET   /api/leads
GET   /api/leads/:leadId
PATCH /api/leads/:leadId
POST  /api/leads/:leadId/tags
GET   /api/leads/:leadId/conversations
GET   /api/leads/:leadId/payments
```

---

## 27. Segurança

Requisitos obrigatórios:

1. Criptografar tokens dos bots.
2. Nunca exibir token completo após cadastro.
3. Validar assinatura/webhook secret.
4. Usar idempotência em pagamentos.
5. Deduplicar webhooks.
6. Logs de auditoria para mudanças críticas.
7. Rate limit por bot/tenant.
8. Proteção contra spam de campanhas.
9. Controle de permissões por usuário.
10. 2FA para admin e afiliado, se disponível.
11. IP/device logs para ações sensíveis.
12. Bloqueio de autoindicação em afiliados.
13. Prevenção contra loops infinitos no Flow Engine.
14. Limite de execuções por minuto.
15. Limite de profundidade do fluxo.
16. Mecanismo de kill switch por bot/tenant.

---

## 28. LGPD e compliance

Como o sistema coleta dados de leads, deve ter cuidado com:

- Consentimento.
- Finalidade do uso dos dados.
- Política de privacidade.
- Opt-out.
- Exclusão de dados.
- Exportação de dados do lead.
- Registro de aceite.
- Logs de tratamento.

Recursos sugeridos:

- Campo de aceite nos fluxos.
- Tag `opt_out`.
- Comando `/cancelar` ou `/sair`.
- Página para solicitação de exclusão de dados.
- Histórico de consentimento.

---

## 29. Limitações importantes do Telegram

O sistema deve considerar:

1. O usuário normalmente precisa iniciar conversa com o bot antes do bot enviar mensagens privadas.
2. Em grupos, a privacidade do bot pode limitar mensagens que ele recebe.
3. Para gerenciar membros, links e permissões, o bot precisa ser admin no grupo/canal.
4. Existem limites de envio/rate limit do Telegram.
5. Arquivos e mídias têm limites definidos pela Bot API.
6. Alguns recursos dependem do tipo de chat: privado, grupo, supergrupo ou canal.
7. O bot deve tratar erros como usuário bloqueou o bot, chat não encontrado, permissão insuficiente e rate limit.

---

## 30. Templates prontos

### 30.1 Venda simples

```txt
/start
↓
Boas-vindas
↓
Mostrar oferta
↓
Gerar PIX
↓
Aguardar pagamento
↓
Liberar conteúdo
```

### 30.2 Grupo VIP mensal

```txt
/start
↓
Escolher plano
↓
Gerar PIX
↓
Pagamento aprovado
↓
Criar acesso por 30 dias
↓
Enviar link do grupo
↓
Avisar renovação antes de vencer
↓
Remover se não renovar
```

### 30.3 Recuperação de PIX abandonado

```txt
PIX gerado
↓
Não pagou em 10 minutos
↓
Lembrete
↓
Não pagou em 1 hora
↓
Bônus
↓
Não pagou em 24 horas
↓
Última oferta
```

### 30.4 Funil de afiliado

```txt
/start com aff_123
↓
Salvar afiliado
↓
Oferta
↓
PIX
↓
Pagamento aprovado
↓
Calcular comissão sobre margem
↓
Dashboard do afiliado atualiza
```

### 30.5 Qualificação antes da venda

```txt
Perguntar objetivo
↓
Perguntar experiência
↓
Perguntar orçamento
↓
Se lead quente → oferta premium
Se lead médio → oferta de entrada
Se lead frio → conteúdo gratuito
```

---

## 31. MVP recomendado

### MVP 1 — Bot de venda com PIX

Objetivo: lançar algo funcional e vendável.

Escopo:

- Cadastro de bot via token.
- Webhook Telegram.
- Criar produto.
- Fluxo visual básico.
- Nós básicos:
  - `/start`
  - Enviar mensagem
  - Botões
  - Gerar PIX
  - Enviar PIX
  - Aguardar pagamento
  - Condição pago/não pago
  - Enviar link de entrega
- Logs básicos.
- Dashboard simples.

Critério de sucesso:

```txt
Um lojista consegue cadastrar um bot, criar um produto, montar um fluxo simples, gerar um PIX no Telegram, receber confirmação de pagamento e entregar um link automaticamente.
```

---

### MVP 2 — Funil profissional

Adicionar:

- Aguardar resposta.
- Campos personalizados.
- Tags.
- Condições avançadas.
- Delay.
- Timeout se não responder.
- Recuperação de PIX abandonado.
- Templates.
- Simulador.
- Versões de fluxo.

---

### MVP 3 — Grupos, canais e assinaturas

Adicionar:

- Grupos/canais vinculados.
- Link único.
- Expiração de acesso.
- Renovação.
- Remoção automática.
- Assinaturas.

---

### MVP 4 — Afiliados e campanhas

Adicionar:

- Link de afiliado.
- Atribuição.
- Comissão sobre margem.
- Dashboard afiliado.
- Campanhas segmentadas.
- Remarketing.

---

### MVP 5 — Integrações e IA

Adicionar:

- HTTP Request.
- Webhooks externos.
- IA para sugerir mensagens.
- IA para responder dúvidas.
- Teste A/B.
- Lead scoring.

---

## 32. Plano de implementação técnico

### Fase 1 — Base de dados e entidades

Criar models/tabelas:

- `telegram_bots`
- `telegram_contacts`
- `flows`
- `flow_versions`
- `flow_executions`
- `flow_events`
- `products`
- `payments`
- `message_logs`

Implementar:

- Criptografia de token.
- Multi-tenant.
- Permissões.
- Auditoria inicial.

---

### Fase 2 — Integração Telegram

Implementar:

- Cadastro de bot.
- Validação de token com `getMe`.
- Setup de webhook.
- Endpoint de webhook.
- Normalização de update.
- Envio de mensagem simples.
- Envio de botão inline.
- Logs de mensagens.

---

### Fase 3 — Flow Engine básico

Implementar:

- Schema de nodes/edges.
- Versão publicada do fluxo.
- Executor sequencial.
- Resolver variáveis.
- Nó `/start`.
- Nó enviar mensagem.
- Nó botão.
- Nó condição por botão.
- Estado de execução por contato.

---

### Fase 4 — Pagamentos PIX

Implementar:

- Nó gerar PIX.
- Nó enviar PIX.
- Nó aguardar pagamento.
- Webhook de pagamento.
- Continuação automática do fluxo após pagamento.
- Deduplicação.
- Idempotência.
- Logs financeiros.

---

### Fase 5 — UI Flow Builder

Implementar:

- Canvas com React Flow.
- Criar/editar nodes.
- Criar conexões.
- Sidebar de configuração.
- Salvar rascunho.
- Publicar versão.
- Validar fluxo.
- Testar fluxo.

---

### Fase 6 — Leads e dados

Implementar:

- Perfil do lead.
- Tags.
- Campos personalizados.
- Aguardar resposta.
- Salvar resposta.
- Condição por campo/tag.

---

### Fase 7 — Delays e scheduler

Implementar:

- Fila de jobs.
- Delay.
- Timeout.
- Se não responder.
- Se não pagar.
- Reagendamento por horário permitido.

---

### Fase 8 — Entrega e acesso

Implementar:

- Produtos com tipo de entrega.
- Link privado.
- Grupo/canal.
- Access grants.
- Expiração.
- Renovação.

---

### Fase 9 — Afiliados

Implementar:

- Link com parâmetro.
- Atribuição.
- Comissão sobre margem.
- Dashboard.
- Estorno/reversão.
- Modo demo/real.

---

### Fase 10 — Analytics

Implementar:

- Eventos por nó.
- Métricas por fluxo.
- Métricas por produto.
- Métricas por afiliado.
- Receita e conversão.
- Exportação CSV.

---

## 33. Eventos internos sugeridos

```txt
telegram.message.received
telegram.button.clicked
telegram.user.started_bot
telegram.user.joined_group
telegram.user.left_group
flow.started
flow.node.entered
flow.node.completed
flow.waiting.started
flow.waiting.timeout
payment.created
payment.paid
payment.expired
payment.cancelled
product.delivered
access.granted
access.revoked
affiliate.attributed
affiliate.commission.created
affiliate.commission.reversed
campaign.sent
campaign.clicked
```

---

## 34. Exemplo de JSON de fluxo

```json
{
  "id": "flow_venda_vip",
  "name": "Venda Grupo VIP",
  "nodes": [
    {
      "id": "start_1",
      "type": "trigger_start",
      "name": "Início /start",
      "position": { "x": 100, "y": 100 },
      "config": {
        "captureStartParameter": true
      }
    },
    {
      "id": "msg_1",
      "type": "send_message",
      "name": "Boas-vindas",
      "position": { "x": 350, "y": 100 },
      "config": {
        "text": "Olá {{telegram.first_name}}, quer entrar no nosso VIP?",
        "buttons": [
          { "label": "Quero entrar", "value": "buy" },
          { "label": "Tenho dúvida", "value": "support" }
        ]
      }
    },
    {
      "id": "pay_1",
      "type": "create_pix_payment",
      "name": "Gerar PIX",
      "position": { "x": 600, "y": 100 },
      "config": {
        "productId": "prod_vip_mensal",
        "expiresInMinutes": 15
      }
    },
    {
      "id": "wait_pay_1",
      "type": "wait_payment",
      "name": "Aguardar pagamento",
      "position": { "x": 850, "y": 100 },
      "config": {
        "timeoutMinutes": 15
      }
    },
    {
      "id": "deliver_1",
      "type": "deliver_access",
      "name": "Liberar acesso",
      "position": { "x": 1100, "y": 100 },
      "config": {
        "deliveryType": "telegram_invite_link",
        "groupId": "group_vip"
      }
    }
  ],
  "edges": [
    { "id": "e1", "sourceNodeId": "start_1", "sourceHandle": "next", "targetNodeId": "msg_1", "targetHandle": "input" },
    { "id": "e2", "sourceNodeId": "msg_1", "sourceHandle": "button_buy", "targetNodeId": "pay_1", "targetHandle": "input" },
    { "id": "e3", "sourceNodeId": "pay_1", "sourceHandle": "success", "targetNodeId": "wait_pay_1", "targetHandle": "input" },
    { "id": "e4", "sourceNodeId": "wait_pay_1", "sourceHandle": "paid", "targetNodeId": "deliver_1", "targetHandle": "input" }
  ]
}
```

---

## 35. Critérios de aceite do MVP 1

O MVP 1 só deve ser considerado pronto quando:

1. Um usuário consegue cadastrar um bot do Telegram com token válido.
2. O sistema configura webhook automaticamente.
3. O bot responde ao `/start`.
4. O usuário consegue criar um produto com preço.
5. O usuário consegue montar um fluxo simples visual.
6. O fluxo consegue enviar mensagem com botão.
7. O clique no botão consegue gerar cobrança PIX.
8. O bot envia QR Code e PIX copia e cola.
9. O sistema reconhece pagamento aprovado via webhook.
10. O fluxo continua automaticamente após pagamento.
11. O bot entrega link/conteúdo após pagamento.
12. O painel mostra venda, lead e status do pagamento.
13. O sistema registra logs básicos de execução.
14. Não há duplicidade de pagamento ou entrega.
15. O token do bot fica seguro e criptografado.

---

## 36. Prompt direto para Claude Code

Use este briefing para criar o plano técnico e iniciar a implementação.

```txt
Você é um arquiteto de software e engenheiro full-stack sênior. Analise este arquivo completo e crie um plano de implementação profissional para adicionar à LaranjaPay um módulo de Telegram Bot Flow Builder, semelhante a ManyChat/SharkBot, integrado ao gateway PIX da LaranjaPay.

Objetivo do produto:
Permitir que usuários da LaranjaPay cadastrem bots do Telegram, criem fluxos visuais com nós, enviem mensagens/mídias, coletem respostas, criem condições, gerem cobranças PIX, aguardem pagamento, confirmem pagamento via webhook, liberem conteúdo/grupos/canais, façam remarketing, controlem afiliados e acompanhem analytics.

Requisitos obrigatórios:
1. Multi-tenant.
2. Cadastro de bot via token do BotFather.
3. Token criptografado.
4. Webhook Telegram por bot.
5. Flow Builder visual com nodes e edges.
6. Versionamento de fluxos.
7. Flow Engine baseado em eventos.
8. Estado de execução por contato.
9. Nós mínimos do MVP: /start, enviar mensagem, botão, condição, gerar PIX, enviar PIX, aguardar pagamento, liberar link.
10. Integração com pagamentos LaranjaPay usando idempotência, webhooks e deduplicação.
11. Pagamentos em centavos internamente.
12. Logs de mensagens, eventos e auditoria.
13. Sistema preparado para afiliados com comissão sobre a margem real da LaranjaPay.
14. Taxa padrão: cliente paga 4,5%, custo upstream 3,5%, margem LaranjaPay 1%, comissão do afiliado calculada sobre essa margem.
15. Preparar arquitetura para delays, timeout, recuperação de PIX abandonado, assinaturas, grupos/canais, campanhas e analytics.
16. Segurança, rate limit, LGPD, opt-out e proteção contra loops.

Entregáveis esperados:
- Brainstorming técnico refinado.
- Arquitetura recomendada.
- Modelagem de banco de dados.
- Lista de rotas/API.
- Componentes de front-end.
- Componentes de back-end.
- Estrutura de serviços.
- Plano de implementação por fases.
- Ordem ideal de desenvolvimento.
- Critérios de aceite.
- Riscos técnicos.
- Sugestão de bibliotecas.
- Código inicial dos schemas/types se possível.

Comece pelo MVP 1, mas deixe o sistema preparado para crescer para todos os módulos descritos neste arquivo.
```

---

## 37. Ordem ideal para desenvolvimento real

1. Criar schema do banco.
2. Criar CRUD de bots.
3. Criptografar token.
4. Validar bot com Telegram.
5. Configurar webhook.
6. Receber `/start`.
7. Enviar mensagem simples.
8. Criar CRUD de produto.
9. Criar estrutura de fluxo/versionamento.
10. Criar executor mínimo de fluxo.
11. Criar canvas visual.
12. Implementar nós básicos.
13. Integrar geração de PIX.
14. Processar webhook de pagamento.
15. Continuar fluxo após pagamento.
16. Entregar link/conteúdo.
17. Criar logs.
18. Criar dashboard básico.
19. Adicionar delays e timeout.
20. Adicionar afiliados.
21. Adicionar analytics avançado.

---

## 38. Riscos técnicos

1. Loops infinitos no Flow Engine.
2. Duplicidade de webhook de pagamento.
3. Duplicidade de entrega de conteúdo.
4. Rate limit do Telegram.
5. Bot sem permissão em grupo/canal.
6. Usuário bloqueou o bot.
7. Mensagens em massa causando bloqueio/spam.
8. Token vazado.
9. Fluxos quebrados publicados sem validação.
10. Campanhas sem opt-out.
11. Erros em cálculos de comissão.
12. Estornos não revertendo comissão.
13. Delay e timeout se sobrepondo.
14. Falta de versionamento causando inconsistência em execuções antigas.
15. Dados pessoais sem controle LGPD.

Mitigações:

- Versionamento forte de fluxo.
- Idempotência.
- Deduplicação.
- Auditoria.
- Fila de jobs.
- Rate limit.
- Validador de fluxo antes de publicar.
- Criptografia.
- Opt-out.
- Logs detalhados.
- Testes automatizados do Flow Engine.

---

## 39. Conclusão

A ideia é criar uma nova camada de produto dentro da LaranjaPay: uma plataforma de automação de vendas no Telegram.

O produto final deve permitir que qualquer usuário crie um funil profissional sem programar, venda conteúdo diretamente no Telegram, receba via PIX, tenha confirmação automática, libere acesso, recupere carrinhos abandonados, acompanhe métricas e escale com afiliados.

A LaranjaPay deixa de ser apenas um gateway e passa a ser uma infraestrutura completa de vendas conversacionais com pagamento integrado.

