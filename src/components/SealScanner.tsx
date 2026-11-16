import { useEffect, useRef, useState } from "react";
import { Check, X, Camera, LoaderCircle, ScanLine, Keyboard } from "lucide-react";
import { normalizeSeal } from "@/services/api";
import { CameraBarcodeScanner } from "./CameraBarcodeScanner";
export type ScanSource = "KEYBOARD" | "CAMERA";
interface Props {
  onScan: (code: string, source: ScanSource) => Promise<void> | void;
  placeholder?: string;
  disabled?: boolean;
  confirmBeforeSave?: boolean;
  autoFocus?: boolean;
}
function beep(ok: boolean) {
  try {
    if ("vibrate" in navigator) navigator.vibrate(ok ? [60] : [80, 60, 80]);
    const Audio =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Audio(),
      osc = ctx.createOscillator(),
      gain = ctx.createGain();
    osc.frequency.value = ok ? 880 : 220;
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.value = 0.05;
    osc.start();
    setTimeout(() => {
      osc.stop();
      void ctx.close();
    }, 150);
  } catch {
    /* Audio is optional on devices that block it. */
  }
}
function detectMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(max-width: 1023px)").matches ||
    window.matchMedia("(pointer: coarse)").matches
  );
}
export function SealScanner({
  onScan,
  placeholder = "Bipe ou digite o número do lacre",
  disabled,
  confirmBeforeSave = false,
  autoFocus = true,
}: Props) {
  const [value, setValue] = useState(""),
    [flash, setFlash] = useState<null | "ok" | "err">(null),
    [error, setError] = useState<string | null>(null),
    [camera, setCamera] = useState(false),
    [saving, setSaving] = useState(false),
    [isMobile, setIsMobile] = useState(detectMobileDevice),
    [mobileKeyboardOpen, setMobileKeyboardOpen] = useState(false);
  const [candidate, setCandidate] = useState<{ code: string; source: ScanSource } | null>(null);
  const candidateRef = useRef<typeof candidate>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    savingRef = useRef(false),
    queueRef = useRef<{ code: string; source: ScanSource }[]>([]),
    onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    const check = () => setIsMobile(detectMobileDevice());
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const focus = (allowMobileKeyboard = false) =>
    requestAnimationFrame(() => {
      if (detectMobileDevice() && !allowMobileKeyboard) {
        setMobileKeyboardOpen(false);
      }
      input.current?.focus();
    });

  const openMobileKeyboard = () => {
    if (disabled || saving || !!candidate) return;
    setMobileKeyboardOpen(true);
    requestAnimationFrame(() => {
      input.current?.focus();
    });
  };

  useEffect(() => {
    if (disabled) return;
    if (!detectMobileDevice() && autoFocus) {
      input.current?.focus();
    } else if (detectMobileDevice()) {
      // No mobile: mantém foco com inputMode="none" para leitores/coletores sem abrir teclado virtual
      setMobileKeyboardOpen(false);
      input.current?.focus();
    }
  }, [autoFocus, disabled, saving]);

  // Captura global para leitor sem fio / coletor: se o operador estiver longe do computador
  // e o campo tiver perdido o foco (desde que não esteja digitando em outro input), redireciona a leitura automaticamente.
  useEffect(() => {
    if (disabled || confirmBeforeSave || camera) return;
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (disabled || candidateRef.current) return;
      const active = document.activeElement as HTMLElement | null;
      if (active === input.current) return;
      if (
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector(".modal-backdrop, dialog[open]:not(.order-popup)")) {
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        input.current?.focus();
        setValue((prev) => prev + e.key);
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [disabled, confirmBeforeSave, camera]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 1200);
    return () => clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    if (candidate && !dialog.current?.open) {
      dialog.current?.showModal();
      confirmButton.current?.focus();
    }
  }, [candidate]);

  function cancel() {
    if (savingRef.current) return;
    candidateRef.current = null;
    setCandidate(null);
    setError(null);
    focus(false);
  }

  async function commit(code: string, source: ScanSource) {
    if (disabled) return;
    if (savingRef.current) {
      queueRef.current.push({ code, source });
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setFlash(null);
    setError(null);
    try {
      await onScanRef.current(code, source);
      setFlash("ok");
      beep(true);
      candidateRef.current = null;
      setCandidate(null);
    } catch (e) {
      setFlash("err");
      beep(false);
      setError(e instanceof Error ? e.message : "Não foi possível validar o lacre.");
      queueRef.current = [];
    } finally {
      savingRef.current = false;
      const nextItem = queueRef.current.shift();
      if (nextItem) {
        void commit(nextItem.code, nextItem.source);
      } else {
        setSaving(false);
        focus(false);
      }
    }
  }

  function read(raw: string, source: ScanSource) {
    const code = normalizeSeal(raw);
    if (!code || disabled || candidateRef.current) return;
    setError(null);
    setFlash(null);
    if (isMobile) setMobileKeyboardOpen(false);
    if (confirmBeforeSave) {
      if (savingRef.current) return;
      setValue(code);
      const next = { code, source };
      candidateRef.current = next;
      setCandidate(next);
    } else {
      setValue("");
      focus(false);
      void commit(code, source);
    }
  }

  return (
    <div
      aria-busy={saving}
      className={`seal-scanner-box rounded-xl border-2 p-4 transition ${flash === "ok" ? "border-success bg-success/10" : flash === "err" ? "border-danger bg-danger/10" : "border-panel-border bg-panel-elev"}`}
    >
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          disabled={disabled || saving || !!candidate}
          onClick={() => setCamera(!camera)}
          aria-label="Usar câmera"
          title="Usar câmera"
          className={`shrink-0 rounded-lg p-3 border ${camera ? "bg-brand text-brand-foreground border-brand" : "bg-background hover:bg-panel border-panel-border text-muted-foreground"}`}
        >
          <Camera size={20} />
        </button>
        <input
          ref={input}
          aria-label="Número do lacre"
          value={value}
          inputMode={isMobile ? (mobileKeyboardOpen ? "numeric" : "none") : undefined}
          disabled={disabled || !!candidate}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => {
            if (isMobile) setMobileKeyboardOpen(false);
          }}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === "Tab") && value.trim()) {
              e.preventDefault();
              if (!e.repeat) read(value, "KEYBOARD");
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-lg border border-panel-border bg-background px-3 py-3 font-mono text-base tracking-widest text-foreground placeholder:text-muted-foreground focus:border-brand focus:outline-none"
        />
        {isMobile && (
          <button
            type="button"
            disabled={disabled || saving || !!candidate}
            onClick={() => {
              if (mobileKeyboardOpen) {
                setMobileKeyboardOpen(false);
                input.current?.blur();
              } else {
                openMobileKeyboard();
              }
            }}
            aria-label={mobileKeyboardOpen ? "Ocultar teclado digital" : "Abrir teclado digital"}
            title={mobileKeyboardOpen ? "Ocultar teclado digital" : "Digitar com teclado digital"}
            className={`shrink-0 rounded-lg px-3 border flex items-center justify-center ${
              mobileKeyboardOpen
                ? "bg-brand text-brand-foreground border-brand"
                : "bg-background hover:bg-panel border-panel-border text-muted-foreground"
            }`}
          >
            <Keyboard size={19} />
          </button>
        )}
      </div>
      <button
        type="button"
        disabled={disabled || saving || !!candidate || !value.trim()}
        onClick={() => read(value, "KEYBOARD")}
        className="mt-3 w-full primary-button disabled:opacity-50"
      >
        {saving ? (
          <>
            <LoaderCircle size={16} className="animate-spin" />
            Validando lacre…
          </>
        ) : confirmBeforeSave ? (
          "Registrar lacre"
        ) : (
          "Validar lacre"
        )}
      </button>
      <p className="mt-3 text-[11px] text-muted-foreground">
        {isMobile
          ? "Bipe com o coletor/câmera ou toque no ícone de teclado para digitar manualmente."
          : confirmBeforeSave
            ? "Enter, Tab ou câmera abrem a confirmação do número."
            : "Enter, Tab ou câmera validam o lacre automaticamente."}
      </p>
      {camera && (
        <CameraBarcodeScanner
          onScan={(code) => {
            setCamera(false);
            read(code, "CAMERA");
          }}
          onClose={() => {
            setCamera(false);
            focus(false);
          }}
        />
      )}
      {flash === "ok" && (
        <div role="status" className="mt-3 flex items-center gap-2 text-sm text-success">
          <Check size={16} />
          {confirmBeforeSave ? "Lacre cadastrado" : "Lacre validado"}
        </div>
      )}
      {error && !candidate && (
        <div role="alert" className="mt-3 flex items-center gap-2 text-sm text-danger">
          <X size={16} />
          {error}
        </div>
      )}
      {candidate && (
        <dialog
          ref={dialog}
          className="user-login-dialog seal-confirm-dialog"
          aria-labelledby="seal-confirm-title"
          onCancel={(e) => {
            e.preventDefault();
            cancel();
          }}
          onKeyDown={(e) => {
            if (e.repeat && e.key === "Enter") e.preventDefault();
          }}
        >
          <div className="seal-confirm-body">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="section-icon !w-10 !h-10 !rounded-xl">
                  <ScanLine size={20} />
                </span>
                <div>
                  <span className="eyebrow">CONFIRMAÇÃO DE LACRE</span>
                  <h2 id="seal-confirm-title" className="text-lg font-bold mt-0.5">
                    Registrar este lacre?
                  </h2>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                aria-label="Fechar confirmação"
                onClick={cancel}
                className="login-close-btn"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Confira o número abaixo antes de confirmar o cadastro na ordem.
            </p>
            <div className="seal-confirm-number" aria-label="Lacre a registrar">
              {candidate.code}
            </div>
            {error && (
              <p role="alert" className="mt-3 text-xs font-medium text-danger">
                {error}
              </p>
            )}
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={cancel}
                className="secondary-button flex-1"
              >
                Corrigir
              </button>
              <button
                ref={confirmButton}
                type="button"
                disabled={saving || disabled}
                onClick={() => void commit(candidate.code, candidate.source)}
                className="primary-button flex-1"
              >
                {saving ? (
                  <>
                    <LoaderCircle size={16} className="animate-spin" />
                    Salvando…
                  </>
                ) : (
                  <>
                    <Check size={16} />
                    <span>Sim, salvar lacre</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
