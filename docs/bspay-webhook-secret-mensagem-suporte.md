Olá! Estou integrando a API v2 da BSPay (credencial `rmontoya_a17c9471558e730b`) e configurando o recebimento de webhooks via `postback_url`.

Os webhooks estão chegando corretamente (já recebi e validei um evento real de `cashin.confirmed`, com headers `X-Webhook-Signature`, `X-Webhook-Timestamp`, etc).

Segundo a documentação (dev.bspay.co/webhooks, seção "Validar a assinatura HMAC"):

> "Toda requisição vem assinada com o seu `webhook_secret` (definido no Dashboard ao habilitar webhooks)."

Procurei no Dashboard (Configurações > Credenciais > Gerenciar, permissões de API, seções de Checkout e Financeiro) e não encontrei onde esse `webhook_secret` é exibido ou configurado.

Poderiam me informar:
1. Qual é o `webhook_secret` da minha credencial (`rmontoya_a17c9471558e730b`), para validar a assinatura HMAC dos webhooks recebidos?
2. Ou, caso seja necessário "habilitar" algo no Dashboard para gerá-lo, onde fica essa opção?

Obrigado!
