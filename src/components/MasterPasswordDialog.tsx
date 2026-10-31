import { useEffect, useState } from "react";
import { LockKeyhole, X } from "lucide-react";
interface Approval {
  resolve: (value: string | null) => void;
}
export function MasterPasswordDialog() {
  const [pending, setPending] = useState<Approval | null>(null);
  const [pin, setPin] = useState("");
  useEffect(() => {
    const handler = (event: Event) => {
      setPin("");
      setPending((event as CustomEvent<Approval>).detail);
    };
    window.addEventListener("lacres:master-request", handler);
    return () => window.removeEventListener("lacres:master-request", handler);
  }, []);
  if (!pending) return null;
  const finish = (value: string | null) => {
    pending.resolve(value);
    setPending(null);
    setPin("");
  };
  return (
    <div
      className="modal-backdrop master-approval"
      onKeyDown={(e) => {
        if (e.key === "Escape") finish(null);
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="master-title"
        className="modal-card"
        onSubmit={(e) => {
          e.preventDefault();
          finish(pin);
        }}
      >
        <div className="flex justify-between items-start">
          <span className="section-icon">
            <LockKeyhole size={23} />
          </span>
          <button type="button" aria-label="Cancelar autorização" onClick={() => finish(null)}>
            <X size={20} />
          </button>
        </div>
        <h2 id="master-title" className="mt-5 text-xl font-semibold">
          Autorizar ação
        </h2>
        <p className="page-description">
          Confirme a senha mestra para continuar com esta ação de liderança ou administração.
        </p>
        <label className="field-label mt-6">
          Senha mestra
          <input
            autoFocus
            required
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="form-input mt-2"
            placeholder="Digite a senha mestra"
          />
        </label>
        <div className="flex gap-3 mt-6">
          <button type="button" className="secondary-button flex-1" onClick={() => finish(null)}>
            Cancelar
          </button>
          <button className="primary-button flex-1">Autorizar</button>
        </div>
      </form>
    </div>
  );
}
