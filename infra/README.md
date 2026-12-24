# Infraestrutura fora da Vercel

Cópias de configuração, sem segredos, extraídas do backup da AWS de 28/08/2026. Nada aqui é aplicado automaticamente. Confira a máquina real antes de alterar.

| Pasta | Função | Impacto se parar |
|---|---|---|
| `squid/` | Proxy de saída com IP fixo, liberado nos provedores. Usado por `FIXIE_URL` | Chamadas a GGPix, Asaas e contas OnlyUp falham |
| `nginx/` | Recebe o webhook da Efí com mTLS e repassa para a API | Pix da chave temporária Efí não é avisado |
| `systemd/` | Serviço `whatsapp-service` | Cobranças e envios por WhatsApp param |
| `backup/` | Backup diário do banco para Cloudflare R2 e GitHub | Sem cópias novas do banco |
| `lovable-auth/` | Código da Lambda do módulo Lovable, separada do gateway | A tela `/app/lovable` para |

Os crons ficam em [`scripts/aws-crons.sh`](../scripts/aws-crons.sh), que cria Lambda, fila, permissões e agendamentos.

## Notas

- **Squid:** o arquivo libera destinos por domínio e não exige senha. Restrinja a porta 3128 no security group sempre que possível. Se o IP mudar, cadastre o novo nos provedores **antes** de trocar `FIXIE_URL`.
- **Nginx:** precisa do certificado do domínio e da cadeia pública da Efí em `/etc/nginx/efi-certs/`. Em 23/12/2026, `efi-hook.laranja.site` não respondeu a uma conexão HTTPS externa. O inventário de agosto já indicava que o DNS aponta para a máquina errada.
- **systemd:** crie `/etc/whatsapp-cobranca.env` com `API_KEY=...` e permissão 600. O valor deve ser igual a `WHATSAPP_SERVICE_API_KEY` na Vercel.
- **WhatsApp:** as sessões ficam em `auth_sessions/`, só na máquina. Perdê-las obriga todos a ler o QR Code de novo. Nunca as versione.
- **Backup:** copie `.env.example` para `.env` na máquina. Teste a restauração periodicamente.
