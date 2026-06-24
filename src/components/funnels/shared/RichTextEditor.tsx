import { useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { VariablePicker } from "./VariablePicker";

export function RichTextEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (token: string) => {
    const el = ref.current;
    const pos = el?.selectionStart ?? value.length;
    onChange(value.slice(0, pos) + token + value.slice(pos));
  };
  return (
    <div className="space-y-1.5">
      <Textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} rows={4} />
      <VariablePicker onInsert={insert} />
    </div>
  );
}
