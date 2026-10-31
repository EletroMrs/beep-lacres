import { forwardRef, useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { formatDate, parseBRDate } from "@/lib/dates";
interface Props extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange" | "onInput"
> {
  value: string;
  onChange?: (iso: string) => void;
  onComplete?: (iso: string) => void;
}
export const DateInput = forwardRef<HTMLInputElement, Props>(function DateInput(
  { value, onChange, onComplete, min, max, ...props },
  ref,
) {
  const [draft, setDraft] = useState(value ? formatDate(value) : "");
  const emitted = useRef(value),
    committed = useRef(value);
  useEffect(() => {
    if (value !== emitted.current) {
      setDraft(value ? formatDate(value) : "");
      emitted.current = value;
      committed.current = value;
    }
  }, [value]);
  return (
    <input
      {...props}
      ref={ref}
      type="text"
      inputMode="numeric"
      lang="pt-BR"
      placeholder="DD/MM/YYYY"
      maxLength={10}
      pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
      value={draft}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
        const masked =
          digits.slice(0, 2) +
          (digits.length > 2 ? "/" + digits.slice(2, 4) : "") +
          (digits.length > 4 ? "/" + digits.slice(4) : "");
        setDraft(masked);
        const parsed = parseBRDate(masked);
        const valid =
          !!parsed && (!min || parsed >= String(min)) && (!max || parsed <= String(max));
        e.target.setCustomValidity(
          !masked
            ? ""
            : !parsed
              ? "Informe uma data válida no formato DD/MM/YYYY."
              : !valid
                ? "Data fora do período permitido."
                : "",
        );
        const next = valid ? parsed! : "";
        emitted.current = next;
        onChange?.(next);
        if (!valid) committed.current = "";
        if (valid && next !== committed.current) {
          committed.current = next;
          onComplete?.(next);
        }
      }}
    />
  );
});
