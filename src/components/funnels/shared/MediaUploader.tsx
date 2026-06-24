import { nanoid } from "nanoid";
import type { MediaAsset } from "@/domain/funnel/config-types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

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
