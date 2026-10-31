import { useEffect, useRef, useState } from "react";
import { Check, X, Camera, LoaderCircle, ScanLine } from "lucide-react";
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
    [saving, setSaving] = useState(false);
  const [candidate, setCandidate] = useState<{ code: string; source: ScanSource } | null>(null);
  const candidateRef = useRef<typeof candidate>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    savingRef = useRef(false);
  const focus = () => requestAnimationFrame(() => input.current?.focus());
  useEffect(() => {
    if (autoFocus && !disabled) input.current?.focus();
  }, [autoFocus, disabled]);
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
    focus();
  }
  async function commit(code: string, source: ScanSource) {
    if (disabled || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setFlash(null);
    setError(null);
    try {
      await onScan(code, source);
      setFlash("ok");
      beep(true);
      setValue("");
      candidateRef.current = null;
      setCandidate(null);
    } catch (e) {
      setFlash("err");
      beep(false);
      setError(e instanceof Error ? e.message : "Não foi possível validar o lacre.");
    } finally {
      savingRef.current = false;
      setSaving(false);
      focus();
    }
  }
  function read(raw: string, source: ScanSource) {
    const code = normalizeSeal(raw);
    if (!code || disabled || savingRef.current || candidateRef.current) return;
    setValue(code);
    setError(null);
    setFlash(null);
    if (confirmBeforeSave) {
      const next = { code, source };
      candidateRef.current = next;
      setCandidate(next);
    } else void commit(code, source);
  }
  return (
    <div
      aria-busy={saving}
      className={`rounded-xl border-2 p-4 transition ${flash === "ok" ? "border-success bg-success/10" : flash === "err" ? "border-danger bg-danger/10" : "border-panel-border bg-panel-elev"}`}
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
          disabled={disabled || saving || !!candidate}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === "Tab") && value.trim()) {
              e.preventDefault();
              if (!e.repeat) read(value, "KEYBOARD");
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-lg border border-panel-border bg-background px-3 py-3 font-mono text-base tracking-widest text-foreground placeholder:text-muted-foreground focus:border-brand focus:outline-none"
        />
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
        {confirmBeforeSave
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
            focus();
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
          <div className="login-popup-content">
            <div className="flex items-start justify-between">
              <span className="section-icon">
                <ScanLine size={25} />
              </span>
              <button
                type="button"
                disabled={saving}
                aria-label="Fechar confirmação"
                onClick={cancel}
              >
                <X size={20} />
              </button>
            </div>
            <h2 id="seal-confirm-title" className="mt-5 text-xl font-semibold">
              Registrar este lacre?
            </h2>
            <p className="page-description">
              Confira o número antes de confirmar o cadastro na ordem.
            </p>
            <div className="seal-confirm-number" aria-label="Lacre a registrar">
              {candidate.code}
            </div>
            {error && (
              <p role="alert" className="mt-4 text-sm text-danger">
                {error}
              </p>
            )}
            <div className="mt-6 flex gap-3">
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
                  "Sim, salvar lacre"
                )}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
