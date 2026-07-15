import { nanoid } from "nanoid";
import type { MediaAsset } from "@/domain/funnel/config-types";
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
          <Input
            value={m.url}
            placeholder="URL da mídia"
            onChange={(e) =>
              onChange(value.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))
            }
          />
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
