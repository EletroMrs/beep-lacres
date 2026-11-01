import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export interface SearchSelectOption {
  value: string;
  label: string;
  /** Texto auxiliar exibido à direita (ex.: código). Também entra na busca. */
  hint?: string;
}

interface SearchSelectProps {
  value: string;
  options: SearchSelectOption[];
  onChange: (value: string, option?: SearchSelectOption) => void;
  placeholder: string;
  ariaLabel: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Quantidade de itens exibidos antes de o usuário pesquisar. */
  idleLimit?: number;
  /** Máximo de resultados exibidos durante a pesquisa. */
  searchLimit?: number;
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Lista suspensa com campo de pesquisa para bases grandes.
 * Nunca renderiza a base inteira: mostra poucos itens e filtra conforme a busca.
 * Em telas de toque o teclado só abre quando o usuário toca no campo de pesquisa.
 */
export function SearchSelect({
  value,
  options,
  onChange,
  placeholder,
  ariaLabel,
  searchPlaceholder = "Pesquisar…",
  disabled,
  invalid,
  idleLimit = 10,
  searchLimit = 30,
}: SearchSelectProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const indexed = useMemo(
    () =>
      options.map((option) => ({
        option,
        haystack: normalize(`${option.label} ${option.hint ?? ""}`),
      })),
    [options],
  );

  const { shown, total } = useMemo(() => {
    const q = normalize(query.trim());
    const matches = q ? indexed.filter((item) => item.haystack.includes(q)) : indexed;
    return {
      shown: matches.slice(0, q ? searchLimit : idleLimit).map((item) => item.option),
      total: matches.length,
    };
  }, [indexed, query, idleLimit, searchLimit]);

  const selected = useMemo(() => options.find((o) => o.value === value), [options, value]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    // Só foca a busca com mouse/teclado físico; no toque o teclado virtual não abre sozinho.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      inputRef.current?.focus();
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close(refocus = false) {
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  }

  function pick(option: SearchSelectOption) {
    onChange(option.value, option);
    close(true);
  }

  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => Math.min(i + 1, shown.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (shown[active]) pick(shown[active]);
    } else if (event.key === "Escape") {
      // Evita fechar o diálogo de cadastro junto com a lista.
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  }

  return (
    <div ref={rootRef} className="ss-root">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-invalid={invalid || undefined}
        className={`ss-trigger ${invalid ? "is-invalid" : ""}`}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className={selected || value ? "ss-value" : "ss-placeholder"}>
          {selected ? selected.label : value || placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`ss-chevron ${open ? "is-open" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        // O painel fica dentro de um <label>; sem isso o clique reativaria o botão da lista.
        <div className="ss-panel" onClick={(e) => e.preventDefault()}>
          <div className="ss-search">
            <Search size={15} aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKeyDown}
            />
          </div>

          <ul id={listId} role="listbox" className="ss-list">
            {shown.length === 0 ? (
              <li className="ss-empty">
                {options.length === 0
                  ? "Nenhum item cadastrado."
                  : "Nada encontrado para esta pesquisa."}
              </li>
            ) : (
              shown.map((option, index) => (
                <li
                  key={option.value}
                  role="option"
                  aria-selected={option.value === value}
                  className={`ss-option ${index === active ? "is-active" : ""} ${option.value === value ? "is-selected" : ""}`}
                  onPointerEnter={() => setActive(index)}
                  onClick={() => pick(option)}
                >
                  <span className="ss-option-label">{option.label}</span>
                  {option.hint && <small>{option.hint}</small>}
                  {option.value === value && <Check size={14} aria-hidden="true" />}
                </li>
              ))
            )}
          </ul>

          {total > shown.length && (
            <p className="ss-footnote">
              {query.trim()
                ? `Mostrando ${shown.length} de ${total} resultados — refine a pesquisa.`
                : `Mostrando ${shown.length} de ${total} cadastros — pesquise para encontrar o item.`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
