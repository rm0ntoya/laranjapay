import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Users, Mail, Calendar } from 'lucide-react';
import { listarInscritosFn, listarLinksComInscritosFn } from '@/lib/api/link-subscriber.functions';

export const Route = createFileRoute('/app/inscritos')({
  head: () => ({ meta: [{ title: 'Inscritos — LaranjaPay' }] }),
  component: InscritosPage,
});

function InscritosPage() {
  const [selectedLinkId, setSelectedLinkId] = useState<string | undefined>();

  const { data: links = [] } = useQuery({
    queryKey: ['links-com-inscritos'],
    queryFn: () => listarLinksComInscritosFn(),
  });

  const { data: inscritos = [], isLoading } = useQuery({
    queryKey: ['inscritos', selectedLinkId],
    queryFn: () => listarInscritosFn({ data: { linkId: selectedLinkId } }),
  });

  const totalInscritos = inscritos.length;
  const fmt = (n: number) => n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Inscritos</h1>
        <p className="text-muted-foreground text-sm mt-1">Pessoas que clicaram em Seguir nos seus links</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Total de inscritos</p>
          <p className="text-3xl font-bold mt-1">{fmt(totalInscritos)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Links com inscritos</p>
          <p className="text-3xl font-bold mt-1">{links.filter(l => Number(l.subscriberCount) > 0).length}</p>
        </div>
      </div>

      {/* Filter by link */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedLinkId(undefined)}
          className={`rounded-full px-4 py-2 text-sm font-medium border transition-colors ${!selectedLinkId ? 'bg-foreground text-background border-foreground' : 'border-border bg-background text-muted-foreground hover:bg-muted'}`}
        >
          Todos os links
        </button>
        {links.map(l => (
          <button
            key={l.id}
            onClick={() => setSelectedLinkId(l.id)}
            className={`rounded-full px-4 py-2 text-sm font-medium border transition-colors ${selectedLinkId === l.id ? 'bg-foreground text-background border-foreground' : 'border-border bg-background text-muted-foreground hover:bg-muted'}`}
          >
            {l.title} <span className="opacity-60">({String(l.subscriberCount)})</span>
          </button>
        ))}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="text-sm text-muted-foreground">Carregando...</div>
      ) : inscritos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <Users className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
          <p className="text-muted-foreground">Nenhum inscrito ainda</p>
          <p className="text-xs text-muted-foreground mt-1">Inscritos aparecem quando visitantes clicam em Seguir no seu checkout Creator</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card divide-y divide-border">
          {inscritos.map(i => (
            <div key={i.id} className="flex items-center gap-4 p-4">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                <span className="text-sm font-bold text-primary">{(i.name ?? i.email)[0].toUpperCase()}</span>
              </div>
              <div className="flex-1 min-w-0">
                {i.name && <p className="font-medium text-sm text-foreground truncate">{i.name}</p>}
                <p className="text-sm text-muted-foreground truncate flex items-center gap-1">
                  <Mail className="h-3 w-3" /> {i.email}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xs text-muted-foreground">{i.linkTitle}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1 justify-end mt-0.5">
                  <Calendar className="h-3 w-3" />
                  {new Date(i.createdAt).toLocaleDateString('pt-BR')}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
