const VARS = [
  "{nome}",
  "{email}",
  "{telefone}",
  "{estado}",
  "{uf}",
  "{cidade}",
  "{localizacao}",
  "{saudacao}",
  "{bot.nome}",
  "{bot.username}",
];
export function VariablePicker({ onInsert }: { onInsert: (token: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {VARS.map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onInsert(v)}
          className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-xs text-white/50 hover:bg-white/[0.05]"
        >
          {v}
        </button>
      ))}
    </div>
  );
}
