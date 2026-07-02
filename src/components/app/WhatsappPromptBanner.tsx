import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, ArrowRight, X } from 'lucide-react';
import { statusSegurancaFn } from '@/lib/api/seguranca.functions';

const DISMISS_KEY = 'lp_whatsapp_prompt_dismissed';

/** Prompt não-bloqueante pra usuários sem WhatsApp cadastrado (contas antigas, criadas antes
 *  do campo existir no formulário de cadastro). Dispensável via localStorage; some sozinho
 *  assim que o usuário preenche o número em app/config/seguranca (mesma query invalidada lá). */
export function WhatsappPromptBanner() {
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    setDismissed(localStorage.getItem(DISMISS_KEY) === '1');
  }, []);

  const { data } = useQuery({ queryKey: ['seguranca-status'], queryFn: () => statusSegurancaFn() });

  if (dismissed || !data || data.whatsapp) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 bg-lp-orange-light/15 px-4 py-2.5 text-sm text-lp-orange-deep">
      <MessageCircle className="h-4 w-4 shrink-0" />
      <span className="font-medium">Adicione seu WhatsApp pra receber novidades e usar recursos futuros.</span>
      <a
        href="/app/config/seguranca"
        className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1 text-xs font-semibold text-primary-foreground"
      >
        Adicionar WhatsApp <ArrowRight className="h-3 w-3" />
      </a>
      <button
        onClick={() => {
          localStorage.setItem(DISMISS_KEY, '1');
          setDismissed(true);
        }}
        aria-label="Dispensar"
        className="ml-auto grid h-6 w-6 shrink-0 place-items-center rounded-full text-lp-orange-deep/70 hover:bg-lp-orange-light/20 hover:text-lp-orange-deep"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
