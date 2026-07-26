import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { getScriptBySlugFn } from '@/lib/api/scripts.functions';

export const Route = createFileRoute('/scripts/$slug')({
  loader: async ({ params }) => {
    const script = await getScriptBySlugFn({ data: { slug: params.slug } });
    if (!script) throw notFound();
    return script;
  },
  component: ScriptDetail,
});

function ScriptDetail() {
  const s = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <Link to="/scripts" className="text-sm text-white/50 hover:text-white">← Voltar</Link>
        <div className="mt-6 overflow-hidden rounded-3xl border border-white/[0.08] bg-black/40">
          <div className="aspect-video overflow-hidden bg-white/[0.03]">
            <img src={s.imageUrl} alt={s.title} className="h-full w-full object-cover" />
          </div>
          <div className="p-8">
            <h1 className="text-3xl font-bold tracking-tight">{s.title}</h1>
            <p className="mt-4 whitespace-pre-wrap leading-relaxed text-white/70">{s.description}</p>
            <a
              href={s.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#FF6A00] px-6 py-3 font-semibold text-black transition hover:brightness-110"
            >
              Baixar script
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
