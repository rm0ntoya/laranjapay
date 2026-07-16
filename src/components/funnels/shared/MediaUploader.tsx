import { useRef, useState } from "react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { Upload, Loader2 } from "lucide-react";
import type { MediaAsset } from "@/domain/funnel/config-types";
import { uploadImgbbAssetFn } from "@/lib/api/link-asset.functions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const TYPE_LABELS: Record<MediaAsset["type"], string> = {
  image: "Imagem",
  video: "Vídeo",
  audio: "Áudio (arquivo)",
  voice: "Nota de voz",
  video_note: "Nota de vídeo (redondo)",
  document: "Documento",
};
const TYPES = Object.keys(TYPE_LABELS) as MediaAsset["type"][];

async function readFileAsBase64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res((fr.result as string).split(",")[1]);
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
}

function validateImageFile(file: File): string | null {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return "Use PNG, JPEG ou WebP";
  if (file.size > 1_048_576) return "Imagem acima de 1 MB";
  return null;
}

/** Linha de mídia tipo "image": upload de arquivo -> imgbb, em vez de o usuário colar uma
 *  URL externa. Hosts de terceiros (ex.: sites WordPress com anti-hotlink) costumam
 *  bloquear o fetch do Telegram mesmo quando a imagem funciona pra qualquer outro
 *  visitante — o imgbb não bloqueia, então elimina essa classe de bug de vez. */
function ImageMediaRow({ url, onUploaded }: { url: string; onUploaded: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    const err = validateImageFile(file);
    if (err) { toast.error(err); return; }
    setUploading(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const r = await uploadImgbbAssetFn({ data: { dataBase64 } });
      onUploaded(r.url);
      toast.success("Imagem enviada");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-1 items-center gap-2">
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
          e.target.value = "";
        }}
      />
      {url && (
        <img src={url} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={uploading}
        onClick={() => fileRef.current?.click()}
        className="shrink-0"
      >
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {url ? "Trocar imagem" : "Enviar imagem"}
      </Button>
      {!url && <span className="text-xs text-white/40">Nenhuma imagem enviada</span>}
    </div>
  );
}

export function MediaUploader({
  value,
  onChange,
  max = 3,
}: {
  value: MediaAsset[];
  onChange: (m: MediaAsset[]) => void;
  max?: number;
}) {
  return (
    <div className="space-y-2">
      {value.map((m, i) => (
        <div key={m.id} className="flex gap-2">
          <select
            className="h-10 w-36 shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 text-sm"
            value={m.type}
            onChange={(e) =>
              onChange(
                value.map((x, j) =>
                  j === i ? { ...x, type: e.target.value as MediaAsset["type"] } : x,
                ),
              )
            }
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          {m.type === "image" ? (
            <ImageMediaRow
              url={m.url}
              onUploaded={(url) => onChange(value.map((x, j) => (j === i ? { ...x, url } : x)))}
            />
          ) : (
            <Input
              value={m.url}
              placeholder="URL da mídia"
              onChange={(e) =>
                onChange(value.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))
              }
            />
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            Remover
          </Button>
        </div>
      ))}
      {value.length < max && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...value, { id: nanoid(8), type: "image", url: "" }])}
        >
          + Mídia
        </Button>
      )}
    </div>
  );
}
