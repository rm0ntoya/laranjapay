import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2, Upload } from 'lucide-react';
import { listScriptsFn, createScriptFn, updateScriptFn, deleteScriptFn } from '@/lib/api/admin-scripts.functions';
import { uploadImgbbAssetFn } from '@/lib/api/link-asset.functions';
import { PageHeader } from '@/components/ui-pro/PageHeader';
import { DataTable } from '@/components/ui-pro/DataTable';

export const Route = createFileRoute('/admin/scripts')({ component: AdminScripts });

type FormState = {
  id: string | null;
  title: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  downloadUrl: string;
  active: boolean;
};

const EMPTY: FormState = {
  id: null, title: '', shortDescription: '', description: '', imageUrl: '', downloadUrl: '', active: true,
};

function AdminScripts() {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [uploading, setUploading] = useState(false);

  const { data: scripts = [] } = useQuery({ queryKey: ['admin-scripts'], queryFn: () => listScriptsFn() });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-scripts'] });

  const saveMut = useMutation({
    mutationFn: async (f: FormState) => {
      const payload = {
        title: f.title, shortDescription: f.shortDescription, description: f.description,
        imageUrl: f.imageUrl, downloadUrl: f.downloadUrl, active: f.active,
      };
      return f.id
        ? updateScriptFn({ data: { id: f.id, ...payload } })
        : createScriptFn({ data: payload });
    },
    onSuccess: () => { toast.success('Script salvo'); setForm(EMPTY); invalidate(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Erro ao salvar'),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteScriptFn({ data: { id } }),
    onSuccess: () => { toast.success('Script excluído'); invalidate(); },
    onError: () => toast.error('Erro ao excluir'),
  });

  async function onPickImage(file: File) {
    setUploading(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
        r.onerror = () => reject(new Error('falha ao ler arquivo'));
        r.readAsDataURL(file);
      });
      const { url } = await uploadImgbbAssetFn({ data: { dataBase64 } });
      setForm((f) => ({ ...f, imageUrl: url }));
      toast.success('Imagem enviada');
    } catch {
      toast.error('Falha no upload da imagem');
    } finally {
      setUploading(false);
    }
  }

  const canSave = form.title && form.shortDescription && form.description && form.imageUrl && form.downloadUrl;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <PageHeader title="Scripts" subtitle="Downloads oferecidos na página pública /scripts." />

      {/* Formulário */}
      <div className="mb-8 rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        <h2 className="mb-4 text-sm font-mono uppercase tracking-[0.14em] text-white/40">
          {form.id ? 'Editar script' : 'Novo script'}
        </h2>
        <div className="grid gap-4">
          <input className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white" placeholder="Título"
            value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white" placeholder="Descrição curta (card)"
            value={form.shortDescription} maxLength={200} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} />
          <textarea className="min-h-[120px] rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white" placeholder="Descrição completa"
            value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <input className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white" placeholder="Link de download (URL)"
            value={form.downloadUrl} onChange={(e) => setForm({ ...form, downloadUrl: e.target.value })} />

          <div className="flex items-center gap-4">
            {form.imageUrl && <img src={form.imageUrl} alt="" className="h-16 w-16 rounded-lg object-cover" />}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 hover:bg-white/5">
              <Upload className="h-4 w-4" /> {uploading ? 'Enviando...' : 'Imagem'}
              <input type="file" accept="image/*" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) onPickImage(f); }} />
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm text-white/70">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Ativo (aparece na landing)
          </label>

          <div className="flex gap-3">
            <button disabled={!canSave || saveMut.isPending}
              onClick={() => saveMut.mutate(form)}
              className="rounded-xl bg-[#FF6A00] px-5 py-2 font-semibold text-black disabled:opacity-40">
              {form.id ? 'Salvar' : 'Cadastrar'}
            </button>
            {form.id && <button onClick={() => setForm(EMPTY)} className="rounded-xl border border-white/10 px-5 py-2 text-white/70">Cancelar</button>}
          </div>
        </div>
      </div>

      {/* Lista */}
      <DataTable
        data={scripts}
        keyExtractor={(s) => s.id}
        columns={[
          {
            id: 'image-title',
            header: 'Imagem & Título',
            cell: (s) => (
              <div className="flex items-center gap-3">
                <img src={s.imageUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                <span className="font-medium">{s.title}</span>
              </div>
            ),
          },
          {
            id: 'description',
            header: 'Descrição',
            cell: (s) => <p className="truncate text-sm text-white/70">{s.shortDescription}</p>,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (s) => (
              s.active ? <span className="rounded bg-green-500/20 px-2 py-1 text-[12px] text-green-400">Ativo</span>
                : <span className="rounded bg-white/10 px-2 py-1 text-[12px] text-white/50">Inativo</span>
            ),
          },
          {
            id: 'actions',
            header: 'Ações',
            cell: (s) => (
              <div className="flex items-center gap-2">
                <button
                  className="text-sm text-white/60 hover:text-white"
                  onClick={() => setForm({
                    id: s.id, title: s.title, shortDescription: s.shortDescription, description: s.description,
                    imageUrl: s.imageUrl, downloadUrl: s.downloadUrl, active: s.active,
                  })}>
                  Editar
                </button>
                <button
                  className="text-red-400 hover:text-red-300"
                  onClick={() => { if (confirm('Excluir este script?')) delMut.mutate(s.id); }}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
