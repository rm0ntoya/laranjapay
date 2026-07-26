import { createFileRoute, Link } from '@tanstack/react-router';
import { getPublicScriptsFn } from '@/lib/api/scripts.functions';

export const Route = createFileRoute('/scripts/')({
  loader: () => getPublicScriptsFn(),
  component: ScriptsIndex,
});

function ScriptsIndex() {
  const scripts = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <header className="mb-12">
          <h1 className="text-4xl font-bold tracking-tight">
            Scripts <span className="text-[#FF6A00]">LaranjaPay</span>
          </h1>
          <p className="mt-3 text-white/60">Baixe os scripts e automações prontos da LaranjaPay.</p>
        </header>

        {scripts.length === 0 ? (
          <p className="text-white/50">Nenhum script disponível no momento.</p>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {scripts.map((s) => (
              <Link
                key={s.id}
                to="/scripts/$slug"
                params={{ slug: s.slug }}
                className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-black/40 backdrop-blur-xl transition hover:border-[#FF6A00]/40"
              >
                <div className="aspect-video overflow-hidden bg-white/[0.03]">
                  <img src={s.imageUrl} alt={s.title} className="h-full w-full object-cover transition group-hover:scale-105" />
                </div>
                <div className="p-5">
                  <h2 className="text-lg font-semibold">{s.title}</h2>
                  <p className="mt-2 line-clamp-2 text-sm text-white/60">{s.shortDescription}</p>
                  <span className="mt-4 inline-block text-sm font-medium text-[#FF6A00]">Ver detalhes →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
