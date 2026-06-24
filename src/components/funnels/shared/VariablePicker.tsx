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
          className="rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
        >
          {v}
        </button>
      ))}
    </div>
  );
}
