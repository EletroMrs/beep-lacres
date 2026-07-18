import { useEffect, useRef, useState } from "react";
import { Check, X, Camera } from "lucide-react";
import { normalizeSeal } from "@/services/api";
import { CameraBarcodeScanner } from "./CameraBarcodeScanner";

interface Props {
  onScan: (code: string, manual: boolean, justification?: string) => Promise<void> | void;
  placeholder?: string;
  disabled?: boolean;
  requireJustificationOnManual?: boolean;
  autoFocus?: boolean;
}

function beep(ok: boolean) {
  try {
    // Vibração háptica no mobile
    if ("vibrate" in navigator) {
      navigator.vibrate(ok ? [60] : [80, 60, 80]);
    }
    // Som de bip via Web Audio
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = ok ? 880 : 220;
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.value = 0.05;
    o.start();
    setTimeout(() => {
      o.stop();
      ctx.close();
    }, 150);
  } catch {
    // ignore — silently fails on browsers that block audio
  }
}

export function SealScanner({ onScan, placeholder = "Bipe ou digite o número do lacre", disabled, requireJustificationOnManual = true, autoFocus = true }: Props) {
  const [value, setValue] = useState("");
  const [justification, setJustification] = useState("");
  const [flash, setFlash] = useState<null | "ok" | "err">(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualMode, setManualMode] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const lastKeyRef = useRef<number>(0);

  useEffect(() => {
    if (autoFocus && !disabled) ref.current?.focus();
  }, [autoFocus, disabled]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 800);
    return () => clearTimeout(t);
  }, [flash]);

  async function submit(rawFromEnter: boolean) {
    const code = normalizeSeal(value);
    if (!code) return;
    const fromScanner = rawFromEnter && Date.now() - lastKeyRef.current < 50 && !manualMode;
    const manual = !fromScanner;
    if (manual && requireJustificationOnManual && !justification.trim()) {
      setErrorMsg("Digitação manual exige justificativa.");
      setFlash("err");
      beep(false);
      return;
    }
    try {
      await onScan(code, manual, manual ? justification : undefined);
      setFlash("ok");
      beep(true);
      setValue("");
      setJustification("");
      setErrorMsg(null);
      setManualMode(false);
      ref.current?.focus();
    } catch (e) {
      setFlash("err");
      beep(false);
      setErrorMsg(e instanceof Error ? e.message : "Erro");
    }
  }

  async function handleCameraScan(code: string) {
    try {
      await onScan(code, false); // Leitura ótica por câmera
      setFlash("ok");
      beep(true);
      setValue("");
      setJustification("");
      setErrorMsg(null);
      setManualMode(false);
    } catch (e) {
      setFlash("err");
      beep(false);
      setErrorMsg(e instanceof Error ? e.message : "Erro");
    }
  }

  return (
    <div
      className={`rounded-lg border-2 p-4 transition ${
        flash === "ok"
          ? "border-success bg-success/10"
          : flash === "err"
            ? "border-danger bg-danger/10"
            : "border-panel-border bg-panel-elev"
      }`}
    >
      {/* Linha 1: ícone câmera + campo de entrada */}
      <div className="flex items-stretch gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setShowCamera(!showCamera)}
          title="Usar Câmera"
          className={`shrink-0 rounded-md p-3 transition border ${
            showCamera
              ? "bg-brand text-brand-foreground border-brand"
              : "bg-background hover:bg-panel border-panel-border text-muted-foreground hover:text-foreground"
          }`}
        >
          <Camera size={20} />
        </button>

        <input
          ref={ref}
          value={value}
          disabled={disabled}
          onKeyDown={(e) => {
            lastKeyRef.current = Date.now();
            if (e.key === "Enter") {
              e.preventDefault();
              void submit(true);
            }
          }}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-md border border-panel-border bg-background px-3 py-3 font-mono text-base tracking-widest text-foreground placeholder:text-muted-foreground focus:border-brand focus:outline-none"
        />
      </div>

      {/* Linha 2: botão Confirmar — sempre largura total */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setManualMode(true);
          void submit(false);
        }}
        className="mt-2 w-full rounded-md bg-brand px-4 py-3 text-sm font-semibold text-brand-foreground hover:bg-brand/90 active:scale-[0.98] disabled:opacity-50 transition-all"
      >
        Confirmar
      </button>

      {showCamera && (
        <CameraBarcodeScanner
          onScan={(code) => {
            setShowCamera(false);
            void handleCameraScan(code);
          }}
          onClose={() => setShowCamera(false)}
        />
      )}

      {(manualMode || value.length > 0) && requireJustificationOnManual && (
        <input
          value={justification}
          onChange={(e) => setJustification(e.target.value)}
          placeholder="Justificativa (obrigatória se digitação manual)"
          className="mt-3 w-full rounded-md border border-panel-border bg-background px-3 py-2 text-sm text-foreground"
        />
      )}
      {flash === "ok" && (
        <div className="mt-2 flex items-center gap-1 text-sm text-success">
          <Check size={16} /> Lacre conferido
        </div>
      )}
      {flash === "err" && errorMsg && (
        <div className="mt-2 flex items-center gap-1 text-sm text-danger">
          <X size={16} /> {errorMsg}
        </div>
      )}
    </div>
  );
}
