import { useEffect, useState } from "react";
import { LockKeyhole, X, Eye, EyeOff } from "lucide-react";
import { useProfile } from "@/context/ProfileContext";

interface Approval {
  resolve: (value: string | null) => void;
}

export function MasterPasswordDialog() {
  const { user } = useProfile();
  const [pending, setPending] = useState<Approval | null>(null);
  const [pin, setPin] = useState("");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      setPin("");
      setVisible(false);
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
    setVisible(false);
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
          Confirmar senha do usuário
        </h2>
        <p className="page-description">
          Digite a sua senha{user?.name ? ` (${user.name})` : ""} para autorizar e concluir esta
          ação.
        </p>
        <label className="field-label mt-6">
          Senha do usuário
          <div className="relative mt-2">
            <input
              autoFocus
              required
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="form-input pr-12"
              placeholder="Digite a sua senha"
            />
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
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
