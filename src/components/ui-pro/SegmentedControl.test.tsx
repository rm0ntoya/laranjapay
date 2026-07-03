// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SegmentedControl } from "./SegmentedControl";

afterEach(() => cleanup());

const options = [
  { value: "day", label: "Dia" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
] as const;

describe("SegmentedControl", () => {
  it("marca o segmento ativo via aria-selected", () => {
    render(<SegmentedControl options={[...options]} value="week" onChange={() => {}} />);
    expect(screen.getByRole("tab", { name: "Semana" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Dia" }).getAttribute("aria-selected")).toBe("false");
  });

  it("chama onChange ao clicar em um segmento", async () => {
    const onChange = vi.fn();
    render(<SegmentedControl options={[...options]} value="day" onChange={onChange} />);
    await userEvent.click(screen.getByRole("tab", { name: "Mês" }));
    expect(onChange).toHaveBeenCalledWith("month");
  });

  it("navega para o próximo segmento com ArrowRight", async () => {
    const onChange = vi.fn();
    render(<SegmentedControl options={[...options]} value="day" onChange={onChange} />);
    screen.getByRole("tab", { name: "Dia" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith("week");
  });

  it("navega circularmente do último para o primeiro com ArrowRight", async () => {
    const onChange = vi.fn();
    render(<SegmentedControl options={[...options]} value="month" onChange={onChange} />);
    screen.getByRole("tab", { name: "Mês" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith("day");
  });

  it("não muda seleção para segmentos desabilitados", async () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        options={[options[0], { ...options[1], disabled: true }, options[2]]}
        value="day"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole("tab", { name: "Semana" }).hasAttribute("disabled")).toBe(true);
  });
});
