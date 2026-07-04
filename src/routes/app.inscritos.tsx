import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Users, Mail, Calendar, Link2, MoreVertical, Copy, Send, RefreshCcw } from 'lucide-react';
import { listarInscritosFn, listarLinksComInscritosFn } from '@/lib/api/link-subscriber.functions';
import { initials, avatarTint } from '@/lib/mock-data';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { StatCard } from '@/components/ui-pro/StatCard';
import { EmptyState } from '@/components/ui-pro/EmptyState';
import { DataTable, type DataTableColumn } from '@/components/ui-pro/DataTable';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export const Route = createFileRoute('/app/inscritos')({
  head: () => ({ meta: [{ title: 'Inscritos — LaranjaPay' }] }),
  component: InscritosPage,
});

type Inscrito = Awaited<ReturnType<typeof listarInscritosFn>>[number];

function InscritosPage() {
  const [selectedLinkId, setSelectedLinkId] = useState<string | undefined>();

  const { data: links = [] } = useQuery({
    queryKey: ['links-com-inscritos'],
    queryFn: () => listarLinksComInscritosFn(),
  });

  const {
    data: inscritos = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['inscritos', selectedLinkId],
    queryFn: () => listarInscritosFn({ data: { linkId: selectedLinkId } }),
  });

  const totalInscritos = inscritos.length;
  const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n));

  const copyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      toast.success('E-mail copiado.');
    } catch {
      toast.error('Não foi possível copiar o e-mail.');
    }
  };

  const columns: DataTableColumn<Inscrito>[] = [
    {
      id: 'nome',
      header: 'Inscrito',
      sortValue: (i) => i.name ?? i.email,
      cell: (i) => {
        const label = i.name ?? i.email;
        return (
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                'grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold',
                avatarTint(label),
              )}
            >
              {initials(label)}
            </span>
            <div className="min-w-0">
              {i.name && <p className="truncate font-semibold text-foreground">{i.name}</p>}
              <p className="truncate text-xs text-muted-foreground">{i.email}</p>
            </div>
          </div>
        );
      },
    },
    {
      id: 'link',
      header: 'Link',
      mobileLabel: 'Link',
      sortValue: (i) => i.linkTitle ?? '',
      cell: (i) => (
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <Link2 className="h-3.5 w-3.5" /> {i.linkTitle}
        </span>
      ),
    },
    {
      id: 'data',
      header: 'Inscrito em',
      mobileLabel: 'Inscrito em',
      align: 'right',
      sortValue: (i) => new Date(i.createdAt),
      cell: (i) => (
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <Calendar className="h-3.5 w-3.5" /> {new Date(i.createdAt).toLocaleDateString('pt-BR')}
        </span>
      ),
    },
    {
      id: 'acoes',
      header: '',
      align: 'right',
      mobileLabel: 'Ações',
      cell: (i) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Ações para ${i.name ?? i.email}`}
              className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={() => copyEmail(i.email)} className="cursor-pointer gap-2">
              <Copy className="h-4 w-4" /> Copiar e-mail
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="cursor-pointer gap-2">
              <a href={`mailto:${i.email}`}>
                <Send className="h-4 w-4 text-lp-orange" /> Enviar e-mail
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Inscritos" subtitle="Pessoas que clicaram em Seguir nos seus links de pagamento." />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard label="Total de inscritos" value={fmt(totalInscritos)} icon={Users} />
        <StatCard
          label="Links com inscritos"
          value={String(links.filter((l) => Number(l.subscriberCount) > 0).length)}
          icon={Link2}
        />
      </div>

      {/* Filter by link */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedLinkId(undefined)}
          className={cn(
            'rounded-full border px-4 py-2 text-sm font-medium transition-colors',
            !selectedLinkId
              ? 'border-foreground bg-foreground text-background'
              : 'border-border bg-background text-muted-foreground hover:bg-muted',
          )}
        >
          Todos os links
        </button>
        {links.map((l) => (
          <button
            key={l.id}
            onClick={() => setSelectedLinkId(l.id)}
            className={cn(
              'rounded-full border px-4 py-2 text-sm font-medium transition-colors',
              selectedLinkId === l.id
                ? 'border-foreground bg-foreground text-background'
                : 'border-border bg-background text-muted-foreground hover:bg-muted',
            )}
          >
            {l.title} <span className="opacity-60">({String(l.subscriberCount)})</span>
          </button>
        ))}
      </div>

      {/* List */}
      {isError ? (
        <div className="mx-auto max-w-md py-16 text-center">
          <p className="text-sm text-muted-foreground">Não foi possível carregar os inscritos.</p>
          <button
            onClick={() => refetch()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
          >
            <RefreshCcw className="h-4 w-4" /> Tentar novamente
          </button>
        </div>
      ) : (
        <DataTable
          data={inscritos}
          columns={columns}
          keyExtractor={(i) => i.id}
          pageSize={10}
          isLoading={isLoading}
          mobileTitle={(i) => i.name ?? i.email}
          emptyState={
            <EmptyState
              variant="inbox"
              title="Nenhum inscrito ainda"
              description="Inscritos aparecem quando visitantes clicam em Seguir na página do seu link de pagamento."
            />
          }
        />
      )}
    </div>
  );
}
