import { describe, it, expect } from "vitest";
import { sortRows, paginateRows, type DataTableColumn } from "./DataTable";

interface Row {
  id: string;
  name: string;
  amount: number;
}

const rows: Row[] = [
  { id: "1", name: "Carlos", amount: 300 },
  { id: "2", name: "Ana", amount: 100 },
  { id: "3", name: "Bruno", amount: 200 },
];

const columns: DataTableColumn<Row>[] = [
  { id: "name", header: "Nome", cell: (r) => r.name, sortValue: (r) => r.name },
  {
    id: "amount",
    header: "Valor",
    cell: (r) => r.amount,
    sortValue: (r) => r.amount,
    monetary: true,
  },
  { id: "noSort", header: "Sem sort", cell: () => null },
];

describe("sortRows", () => {
  it("retorna as linhas na ordem original quando sort é null", () => {
    expect(sortRows(rows, columns, null)).toEqual(rows);
  });

  it("ordena por coluna numérica ascendente", () => {
    const result = sortRows(rows, columns, { columnId: "amount", direction: "asc" });
    expect(result.map((r) => r.amount)).toEqual([100, 200, 300]);
  });

  it("ordena por coluna numérica descendente", () => {
    const result = sortRows(rows, columns, { columnId: "amount", direction: "desc" });
    expect(result.map((r) => r.amount)).toEqual([300, 200, 100]);
  });

  it("ordena por coluna de texto respeitando pt-BR", () => {
    const result = sortRows(rows, columns, { columnId: "name", direction: "asc" });
    expect(result.map((r) => r.name)).toEqual(["Ana", "Bruno", "Carlos"]);
  });

  it("não altera a ordem quando a coluna não é ordenável (sem sortValue)", () => {
    const result = sortRows(rows, columns, { columnId: "noSort", direction: "asc" });
    expect(result).toEqual(rows);
  });

  it("não muta o array original", () => {
    const copy = [...rows];
    sortRows(rows, columns, { columnId: "amount", direction: "asc" });
    expect(rows).toEqual(copy);
  });
});

describe("paginateRows", () => {
  it("retorna todas as linhas quando pageSize é 0 (paginação desligada)", () => {
    expect(paginateRows(rows, 0, 0)).toEqual(rows);
  });

  it("fatia a primeira página corretamente", () => {
    expect(paginateRows(rows, 0, 2).map((r) => r.id)).toEqual(["1", "2"]);
  });

  it("fatia a segunda página corretamente", () => {
    expect(paginateRows(rows, 1, 2).map((r) => r.id)).toEqual(["3"]);
  });

  it("retorna array vazio para página fora do intervalo", () => {
    expect(paginateRows(rows, 5, 2)).toEqual([]);
  });
});
