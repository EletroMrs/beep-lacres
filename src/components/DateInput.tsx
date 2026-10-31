import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type InputHTMLAttributes,
} from "react";
import { Calendar } from "lucide-react";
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
  { value, onChange, onComplete, min, max, className, readOnly, disabled, ...props },
  forwardedRef,
) {
  const [draft, setDraft] = useState(value ? formatDate(value) : "");
  const emitted = useRef(value);
  const committed = useRef(value);
  const textRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(forwardedRef, () => textRef.current as HTMLInputElement);

  useEffect(() => {
    if (value !== emitted.current) {
      setDraft(value ? formatDate(value) : "");
      emitted.current = value;
      committed.current = value;
    }
  }, [value]);

  const marginMatch = className?.match(/\b(mt-\S+|mb-\S+|my-\S+)\b/g)?.join(" ") || "";
  const baseClass = className?.replace(/\b(mt-\S+|mb-\S+|my-\S+)\b/g, "").trim() || "form-input";
  const interactive = !readOnly && !disabled;

  const applyIsoDate = (iso: string) => {
    if (!iso) {
      setDraft("");
      emitted.current = "";
      committed.current = "";
      textRef.current?.setCustomValidity("");
      onChange?.("");
      return;
    }
    const masked = formatDate(iso);
    setDraft(masked);
    const valid = (!min || iso >= String(min)) && (!max || iso <= String(max));
    textRef.current?.setCustomValidity(valid ? "" : "Data fora do período permitido.");
    const next = valid ? iso : "";
    emitted.current = next;
    onChange?.(next);
    if (!valid) committed.current = "";
    if (valid && next !== committed.current) {
      committed.current = next;
      onComplete?.(next);
    }
  };

  const openCalendar = () => {
    if (!interactive || !pickerRef.current) return;
    try {
      if (typeof pickerRef.current.showPicker === "function") {
        pickerRef.current.showPicker();
      } else {
        pickerRef.current.focus();
        pickerRef.current.click();
      }
    } catch {
      pickerRef.current.focus();
      pickerRef.current.click();
    }
  };

  return (
    <div className={`relative ${marginMatch}`.trim()}>
      <input
        {...props}
        ref={textRef}
        readOnly={readOnly}
        disabled={disabled}
        className={`${baseClass} pr-10`}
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
      {interactive && (
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          min={min ? String(min) : undefined}
          max={max ? String(max) : undefined}
          value={/^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value : ""}
          onChange={(e) => applyIsoDate(e.target.value)}
          className="pointer-events-none absolute right-0 bottom-0 h-0 w-0 opacity-0"
        />
      )}
      <button
        type="button"
        disabled={!interactive}
        onClick={openCalendar}
        aria-label="Abrir calendário"
        title="Selecionar data no calendário"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition hover:text-brand disabled:pointer-events-none disabled:opacity-40"
      >
        <Calendar size={16} />
      </button>
    </div>
  );
});
