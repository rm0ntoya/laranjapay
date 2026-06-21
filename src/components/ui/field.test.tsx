// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Field } from './field';

afterEach(() => cleanup());

describe('Field', () => {
  it('renderiza o label e o controle filho', () => {
    render(<Field label="Nome" htmlFor="nome"><input id="nome" /></Field>);
    expect(screen.getByText('Nome')).toBeTruthy();
    expect(screen.getByLabelText('Nome')).toBeTruthy();
  });

  it('mostra "(opcional)" quando optional', () => {
    render(<Field label="Email" optional><input /></Field>);
    expect(screen.getByText('(opcional)')).toBeTruthy();
  });

  it('renderiza o erro quando presente', () => {
    render(<Field label="CPF" error="CPF inválido"><input /></Field>);
    expect(screen.getByText('CPF inválido')).toBeTruthy();
  });

  it('renderiza o hint quando presente e sem erro', () => {
    render(<Field label="Senha" hint="Mínimo 8 caracteres"><input /></Field>);
    expect(screen.getByText('Mínimo 8 caracteres')).toBeTruthy();
  });

  it('erro tem precedência sobre hint', () => {
    render(<Field label="X" error="erro" hint="dica"><input /></Field>);
    expect(screen.getByText('erro')).toBeTruthy();
    expect(screen.queryByText('dica')).toBeNull();
  });
});
