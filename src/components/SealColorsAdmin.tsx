import { useEffect, useState, useRef } from "react";
import { toast } from "sonner";
import { deleteSealColor, listSealColors, saveSealColor } from "@/services/api";
import type { SealColor } from "@/types/domain";
import { Trash2 } from "lucide-react";
import { SealColorBadge } from "./SealColorBadge";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
export function SealColorsAdmin() {
  const [colors, setColors] = useState<SealColor[]>([]);
  const [editing, setEditing] = useState<Partial<SealColor> | null>(null);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<SealColor | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true;
    listSealColors()
      .then((c) => {
        if (active) setColors(c);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (editing) dialog.current?.showModal();
    else dialog.current?.close();
  }, [editing]);
  return (
    <section>
      <div className="flex justify-between items-center mb-5">
        <p className="text-sm text-muted-foreground">
          As cores selecionadas ficam preservadas no histórico de cada ordem.
        </p>
        <button
          className="primary-button"
          onClick={() => setEditing({ name: "", hex: "#85AFC2", active: true })}
        >
          + Nova cor
        </button>
      </div>
      {error && (
        <p role="alert" className="notice text-danger">
          {error}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {colors.map((c) => (
          <div key={c.id} className="panel flex items-center justify-between gap-4">
            <div>
              <SealColorBadge color={c} />
              <p className="text-xs text-muted-foreground mt-3">
                {c.active ? "Disponível" : "Inativa"}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button className="secondary-button" onClick={() => setEditing(c)}>
                Editar
              </button>
              <button
                type="button"
                className="secondary-button !text-danger !border-danger/30 hover:!bg-danger/10"
                onClick={() => setToDelete(c)}
                aria-label={`Apagar cor ${c.name}`}
              >
                <Trash2 size={13} />
                Apagar
              </button>
            </div>
          </div>
        ))}
      </div>
      <dialog ref={dialog} className="native-modal" onCancel={() => setEditing(null)}>
        {editing && (
          <form
            className="modal-card"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              try {
                const saved = await saveSealColor(editing);
                setColors((prev) =>
                  prev.some((c) => c.id === saved.id)
                    ? prev.map((c) => (c.id === saved.id ? saved : c))
                    : [...prev, saved],
                );
                setEditing(null);
                toast.success("Cor salva");
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Erro ao salvar");
              } finally {
                setBusy(false);
              }
            }}
          >
            <h2 className="text-xl font-semibold">
              {editing.id ? "Editar cor" : "Cadastrar cor de lacre"}
            </h2>
            <label className="field-label mt-5">
              Nome
              <input
                required
                maxLength={60}
                className="form-input mt-2"
                value={editing.name || ""}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </label>
            <label className="field-label mt-4">
              Cor de referência
              <input
                type="color"
                className="mt-2 h-12 w-full"
                value={editing.hex}
                onChange={(e) => setEditing({ ...editing, hex: e.target.value })}
              />
            </label>
            <label className="flex gap-2 mt-4 text-sm">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
              />
              Disponível para novas ordens
            </label>
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                disabled={busy}
                className="secondary-button"
                onClick={() => setEditing(null)}
              >
                Cancelar
              </button>
              <button disabled={busy} className="primary-button">
                {busy ? "Salvando…" : "Salvar cor"}
              </button>
            </div>
          </form>
        )}
      </dialog>
      {toDelete && (
        <ConfirmDeleteDialog
          title="Apagar esta cor de lacre?"
          details={[{ label: "Cor", value: toDelete.name }]}
          description="A cor deixará de existir para novas ordens. Se ela já foi usada em alguma ordem, a exclusão não será permitida — nesse caso use Editar e desmarque a disponibilidade."
          busy={deleting}
          onCancel={() => setToDelete(null)}
          onConfirm={async () => {
            setDeleting(true);
            try {
              await deleteSealColor(toDelete.id);
              setColors((prev) => prev.filter((x) => x.id !== toDelete.id));
              setToDelete(null);
              toast.success("Cor apagada");
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Não foi possível apagar a cor");
            } finally {
              setDeleting(false);
            }
          }}
        />
      )}
    </section>
  );
}
