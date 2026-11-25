import { useRef, type ComponentProps } from "react";

type Props = Pick<ComponentProps<"input">, "id" | "className" | "required"> & {
  value: string;
  onChange: (digits: string) => void;
};

const groupThousands = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export function RupiahInput({ value, onChange, ...props }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  return <input {...props} ref={ref} type="text" inputMode="numeric" placeholder="0" value={groupThousands(value)}
    onFocus={event => { if (value === "0") event.currentTarget.select(); }}
    onChange={event => {
      const input = event.currentTarget;
      const digits = input.value.replace(/\D/g, "");
      const normalized = digits.replace(/^0+(?=\d)/, "");
      const before = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, "").length;
      const digitOffset = Math.max(0, before - (digits.length - normalized.length));
      const formatted = groupThousands(normalized);
      onChange(normalized);
      requestAnimationFrame(() => {
        if (ref.current !== input || input.value !== formatted) return;
        let pos = 0;
        let count = 0;
        while (pos < formatted.length && count < digitOffset) {
          if (formatted[pos++] !== ".") count++;
        }
        input.setSelectionRange(pos, pos);
      });
    }} />;
}
