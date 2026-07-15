export function TelegramPreview({
  text,
  buttons,
}: {
  text: string;
  buttons?: { label: string }[];
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0B0F14] p-4">
      <div className="max-w-xs rounded-2xl rounded-bl-sm bg-[#182533] p-3 text-sm text-white whitespace-pre-wrap">
        {text || "Prévia da mensagem…"}
      </div>
      {buttons?.length ? (
        <div className="mt-2 max-w-xs space-y-1">
          {buttons.map((b, i) => (
            <div
              key={i}
              className="rounded-lg bg-[#2b5278] px-3 py-2 text-center text-sm text-white"
            >
              {b.label}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
