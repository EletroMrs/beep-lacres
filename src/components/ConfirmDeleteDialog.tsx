import { useEffect, useId } from "react";
import { Trash2, X } from "lucide-react";

interface ConfirmDeleteDialogProps {
  title: string;
  description: string;
  details?: { label: string; value: string }[];
  confirmLabel?: string;
  busyLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmação padrão para exclusões (ação exclusiva de administrador). */
export function ConfirmDeleteDialog({
  title,
  description,
  details = [],
  confirmLabel = "Sim, apagar",
  busyLabel = "Apagando…",
  busy,
  onConfirm,
  onCancel,
}: ConfirmDeleteDialogProps) {
  const titleId = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="modal-backdrop backdrop-blur-md"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="modal-card confirm-delete-card">
        <div className="confirm-delete-head">
          <span className="confirm-delete-icon">
            <Trash2 size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <span className="confirm-delete-eyebrow">Ação exclusiva de administrador</span>
            <h2 id={titleId}>{title}</h2>
          </div>
          <button
            type="button"
            className="login-close-btn"
            aria-label="Fechar"
            disabled={busy}
            onClick={onCancel}
          >
            <X size={16} />
          </button>
        </div>

        {details.length > 0 && (
          <dl className="confirm-delete-details">
            {details.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <p className="confirm-delete-text">{description}</p>

        <div className="confirm-delete-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="danger-button" disabled={busy} onClick={onConfirm}>
            <Trash2 size={15} />
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

