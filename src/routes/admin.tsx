import { SealColorsAdmin } from "@/components/SealColorsAdmin";
import { DateInput } from "@/components/DateInput";
import { addCalendarMonths, hygieneState, todayISO } from "@/lib/dates";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Users,
  SlidersHorizontal,
  ShieldAlert,
  Pencil,
  X,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import {
  listUsers,
  createUser,
  updateUser,
  listMasterData,
  saveMasterData,
  deleteMasterData,
  deleteUser,
  listOrders,
  unblock,
  saveHygieneDate,
} from "@/services/api";
import { ACTIVE_PROFILE_ENTRIES, PROFILE_LABELS, sortUsersByLevel } from "@/config/status";
import { useProfile, useActor } from "@/context/ProfileContext";
import type { User, MasterData, Order, Profile } from "@/types/domain";
export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Cadastros e equipe — Seal Control" }] }),
  component: AdminPage,
});
const CATEGORIES = {
  transportadora: "Transportadoras",
  destino: "Destinos",
  tanque: "Tanques",
  produto: "Produtos",
};
function AdminPage() {
  const { profile, user: sessionUser } = useProfile();
  const actor = useActor();
  const [tab, setTab] = useState("equipe");
  const [users, setUsers] = useState<User[]>([]);
  const [masters, setMasters] = useState<MasterData[]>([]);
  const [blocked, setBlocked] = useState<Order[]>([]);
  const [category, setCategory] = useState<MasterData["category"]>("transportadora");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [userForm, setUserForm] = useState<{
    id?: string;
    name: string;
    username: string;
    password: string;
    profile: Profile;
    active: boolean;
  } | null>(null);
  const [masterForm, setMasterForm] = useState<Partial<MasterData> | null>(null);
  const [masterToDelete, setMasterToDelete] = useState<MasterData | null>(null);
  const [deletingMaster, setDeletingMaster] = useState(false);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [unlock, setUnlock] = useState<Order | null>(null);
  const [reason, setReason] = useState("");
  const [hygieneDate, setHygieneDate] = useState("");
  const [saving, setSaving] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const [m, o, u] = await Promise.all([
        listMasterData(),
        listOrders(),
        profile === "admin" ? listUsers() : Promise.resolve([]),
      ]);
      setMasters(m);
      setBlocked(o.filter((x) => x.status.startsWith("bloqueado")));
      setUsers(u);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar cadastros");
    } finally {
      setLoading(false);
    }
  }, [profile]);
  useEffect(() => {
    try {
      const requestedTab = sessionStorage.getItem("lacres.admin.tab");
      if (requestedTab) {
        setTab(requestedTab);
        sessionStorage.removeItem("lacres.admin.tab");
      }
      const requestedCategory = sessionStorage.getItem("lacres.admin.category");
      if (
        requestedCategory &&
        ["transportadora", "destino", "tanque", "produto"].includes(requestedCategory)
      ) {
        setCategory(requestedCategory as MasterData["category"]);
        sessionStorage.removeItem("lacres.admin.category");
      }
    } catch {
      // ignore storage errors
    }
    void refresh();
  }, [refresh]);
  const activeTab = tab;
  if (profile !== "admin")
    return (
      <AppShell>
        <div className="notice">Acesso exclusivo do administrador/supervisor.</div>
      </AppShell>
    );
  const matches = (s: string) => s.toLocaleLowerCase().includes(query.toLocaleLowerCase());
  async function save(fn: () => Promise<unknown>) {
    setSaving(true);
    try {
      await fn();
      toast.success("Alterações salvas");
      setUserForm(null);
      setMasterForm(null);
      setUnlock(null);
      setReason("");
      await refresh();
      window.dispatchEvent(new Event("lacres:users"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }
  async function confirmDeleteUser() {
    if (!userToDelete) return;
    setDeletingUser(true);
    try {
      await deleteUser(userToDelete.id);
      toast.success("Usuário apagado");
      setUserToDelete(null);
      await refresh();
      window.dispatchEvent(new Event("lacres:users"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível apagar o usuário");
    } finally {
      setDeletingUser(false);
    }
  }
  async function confirmDeleteMaster() {
    if (!masterToDelete) return;
    setDeletingMaster(true);
    try {
      await deleteMasterData(masterToDelete.id);
      toast.success("Cadastro apagado");
      setMasterToDelete(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível apagar o cadastro");
    } finally {
      setDeletingMaster(false);
    }
  }
  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">GESTÃO DA OPERAÇÃO</span>
          <h1 className="mt-2 font-semibold">Cadastros e equipe</h1>
          <p className="page-description">
            Organize os acessos e as informações usadas nos carregamentos.
          </p>
        </div>
        {!["bloqueios", "cores"].includes(activeTab) && (
          <button
            className="primary-button"
            onClick={() =>
              activeTab === "equipe"
                ? setUserForm({
                    name: "",
                    username: "",
                    password: "1234",
                    profile: "operador",
                    active: true,
                  })
                : setMasterForm({ category, name: "", code: "", active: true })
            }
          >
            <Plus size={17} />
            {activeTab === "equipe" ? "Novo usuário" : "Novo cadastro"}
          </button>
        )}
      </div>
      <div className="stat-grid">
        <div className="stat-card">
          <Users className="stat-icon" size={36} />
          <p className="text-xs text-muted-foreground">Equipe cadastrada</p>
          <div className="stat-value">
            {profile === "admin" ? users.filter((u) => u.active).length : "—"}
          </div>
          <p className="text-[11px] text-muted-foreground">usuários ativos</p>
        </div>
        <div className="stat-card">
          <SlidersHorizontal className="stat-icon" size={36} />
          <p className="text-xs text-muted-foreground">Base de Dados</p>
          <div className="stat-value">{masters.filter((m) => m.active).length}</div>
          <p className="text-[11px] text-muted-foreground">cadastros disponíveis</p>
        </div>
        <div className="stat-card">
          <ShieldAlert className="stat-icon text-warn" size={36} />
          <p className="text-xs text-muted-foreground">Precisam de atenção</p>
          <div className="stat-value">{blocked.length}</div>
          <p className="text-[11px] text-muted-foreground">ordens bloqueadas</p>
        </div>
      </div>
      <div className="filter-bar justify-between">
        <div role="tablist" className="flex flex-wrap gap-1">
          <button
            role="tab"
            aria-selected={activeTab === "cores"}
            className="tab-button"
            onClick={() => setTab("cores")}
          >
            Cores dos lacres
          </button>
          {profile === "admin" && (
            <button
              role="tab"
              aria-selected={activeTab === "equipe"}
              className="tab-button"
              onClick={() => setTab("equipe")}
            >
              Equipe
            </button>
          )}
          <button
            role="tab"
            aria-selected={activeTab === "base"}
            className="tab-button"
            onClick={() => setTab("base")}
          >
            Base de Dados
          </button>
          {profile === "admin" && (
            <button
              role="tab"
              aria-selected={activeTab === "bloqueios"}
              className="tab-button"
              onClick={() => setTab("bloqueios")}
            >
              Bloqueios ({blocked.length})
            </button>
          )}
        </div>
        <label className="flex items-center gap-2">
          <Search size={15} className="text-muted-foreground" />
          <input
            aria-label="Buscar cadastros"
            placeholder="Buscar cadastro…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="bg-transparent text-sm outline-none min-w-0"
          />
        </label>
      </div>
      {error && (
        <div role="alert" className="notice mb-4 text-danger">
          {error}
          <button onClick={() => void refresh()} className="ml-3 underline">
            Tentar novamente
          </button>
        </div>
      )}
      {loading ? (
        <div className="notice">Carregando cadastros…</div>
      ) : (
        <>
          {activeTab === "cores" && <SealColorsAdmin />}
          {activeTab === "equipe" && (
            <div className="overflow-x-auto rounded-xl border border-panel-border bg-panel">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Usuário</th>
                    <th>Nome de usuário</th>
                    <th>Perfil</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortUsersByLevel(
                    users.filter(
                      (u) => u.profile !== "consulta" && matches(u.name + " " + u.username),
                    ),
                  ).map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="user-avatar">{u.name.slice(0, 2).toUpperCase()}</span>
                          <strong className="font-medium">{u.name}</strong>
                        </div>
                      </td>
                      <td className="text-muted-foreground">{u.username}</td>
                      <td>{PROFILE_LABELS[u.profile]}</td>
                      <td>
                        <span className={u.active ? "text-success" : "text-muted-foreground"}>
                          {u.active ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            className="secondary-button"
                            onClick={() => setUserForm({ ...u, password: "" })}
                          >
                            <Pencil size={13} />
                            Editar
                          </button>
                          {u.id !== sessionUser?.id && (
                            <button
                              type="button"
                              className="secondary-button !text-danger !border-danger/30 hover:!bg-danger/10"
                              onClick={() => setUserToDelete(u)}
                              aria-label={`Apagar ${u.name}`}
                              title="Apagar usuário"
                            >
                              <Trash2 size={13} />
                              Apagar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {activeTab === "base" && (
            <>
              <div className="base-cat-tabs" role="group" aria-label="Tipo de cadastro">
                {Object.entries(CATEGORIES).map(([key, label]) => {
                  const total = masters.filter((m) => m.category === key).length;
                  const selected = category === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={selected}
                      className={`base-cat-btn ${selected ? "is-active" : ""}`}
                      onClick={() => setCategory(key as MasterData["category"])}
                    >
                      {label}
                      <span className="base-cat-count">{total}</span>
                    </button>
                  );
                })}
              </div>
              {masters.filter(
                (m) => m.category === category && matches(m.name + " " + (m.code || "")),
              ).length === 0 ? (
                <div className="empty-state">
                  <SlidersHorizontal size={28} className="text-brand mb-4" />
                  <h2 className="font-medium">Sua base começa aqui</h2>
                  <p>
                    Cadastre {CATEGORIES[category].toLowerCase()} para agilizar a criação das
                    próximas ordens.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-panel-border rounded-xl bg-panel">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {category === "produto" ? (
                          <>
                            <th>Código</th>
                            <th>Descrição</th>
                          </>
                        ) : category === "tanque" ? (
                          <th>Número do tanque (TQ)</th>
                        ) : (
                          <>
                            <th>Nome</th>
                            <th>Código</th>
                          </>
                        )}
                        <th>Status</th>
                        <th>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {masters
                        .filter(
                          (m) => m.category === category && matches(m.name + " " + (m.code || "")),
                        )
                        .map((m) => (
                          <tr key={m.id}>
                            {category === "produto" ? (
                              <>
                                <td className="font-mono font-semibold">{m.code || "—"}</td>
                                <td>{m.name}</td>
                              </>
                            ) : category === "tanque" ? (
                              <td className="font-semibold">{m.name}</td>
                            ) : (
                              <>
                                <td>{m.name}</td>
                                <td>{m.code || "—"}</td>
                              </>
                            )}
                            <td className={m.active ? "text-success" : "text-muted-foreground"}>
                              {m.active ? "Ativo" : "Inativo"}
                            </td>
                            <td>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  className="secondary-button"
                                  onClick={() => setMasterForm(m)}
                                >
                                  <Pencil size={13} />
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  className="secondary-button !text-danger !border-danger/30 hover:!bg-danger/10"
                                  onClick={() => setMasterToDelete(m)}
                                  aria-label={`Apagar ${m.name}`}
                                  title="Apagar cadastro"
                                >
                                  <Trash2 size={13} />
                                  Apagar
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
          {activeTab === "bloqueios" &&
            (blocked.length === 0 ? (
              <div className="empty-state">
                <ShieldAlert size={28} className="text-success mb-4" />
                <h2>Nenhuma ordem bloqueada</h2>
                <p>As divergências aparecerão aqui para análise do administrador.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {blocked
                  .filter((o) => matches(o.code + " " + o.placa))
                  .map((o) => (
                    <div
                      key={o.id}
                      className="panel flex flex-wrap justify-between items-center gap-4"
                    >
                      <div>
                        <strong className="text-brand text-sm">
                          {o.code} · {o.placa}
                        </strong>
                        <p className="text-sm text-muted-foreground mt-2">{o.blockReason}</p>
                      </div>
                      <button
                        className="secondary-button text-warn"
                        onClick={() => {
                          setHygieneDate(o.checklist.hygieneCertDate || "");
                          setUnlock(o);
                        }}
                      >
                        Analisar e desbloquear
                      </button>
                    </div>
                  ))}
              </div>
            ))}
        </>
      )}
      {(userForm || masterForm || unlock) && (
        <div className="modal-backdrop">
          <form
            className="modal-card"
            onSubmit={(e) => {
              e.preventDefault();
              if (userForm)
                void save(async () => {
                  const pwd = userForm.password.trim();
                  if (!userForm.id || pwd.length > 0) {
                    if (!/^\d{4,6}$/.test(pwd)) {
                      throw new Error(
                        "A senha do usuário deve ser numérica e ter de 4 a 6 dígitos.",
                      );
                    }
                  }
                  return userForm.id
                    ? updateUser({ ...userForm, password: pwd } as User)
                    : createUser({ ...userForm, password: pwd });
                });
              if (masterForm)
                void save(async () => {
                  const trimmedName = (masterForm.name || "").trim();
                  const trimmedCode = (masterForm.code || "").trim();
                  const duplicate = masters.find(
                    (m) =>
                      m.category === masterForm.category &&
                      m.id !== masterForm.id &&
                      (m.name.trim().toLocaleLowerCase() === trimmedName.toLocaleLowerCase() ||
                        (trimmedCode &&
                          (m.code || "").trim().toLocaleLowerCase() ===
                            trimmedCode.toLocaleLowerCase())),
                  );
                  if (duplicate) {
                    throw new Error(
                      `Já existe um cadastro em ${CATEGORIES[masterForm.category as MasterData["category"]]} com este nome ou código (${duplicate.name}).`,
                    );
                  }
                  return saveMasterData({
                    ...masterForm,
                    name: trimmedName,
                    code: masterForm.category === "tanque" ? "" : trimmedCode,
                  });
                });
              if (unlock)
                void save(async () => {
                  if (unlock.blockType === "hygiene_expired") {
                    if (hygieneState(hygieneDate) !== "valid")
                      throw new Error("Informe um certificado válido, com menos de três meses.");
                    await saveHygieneDate(unlock.id, hygieneDate);
                  }
                  return unblock(
                    unlock.id,
                    unlock.blockedFrom || "aguardando_checklist",
                    reason,
                    actor,
                  );
                });
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">
                {userForm
                  ? userForm.id
                    ? "Editar usuário"
                    : "Novo usuário"
                  : masterForm
                    ? "Cadastro — Base de Dados"
                    : "Desbloquear ordem"}
              </h2>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => {
                  setUserForm(null);
                  setMasterForm(null);
                  setUnlock(null);
                  setReason("");
                }}
              >
                <X size={20} />
              </button>
            </div>
            {userForm && (
              <div className="mt-6 space-y-4">
                <label className="field-label">
                  Nome do operador
                  <input
                    required
                    className="form-input mt-2"
                    value={userForm.name}
                    onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  />
                </label>
                <label className="field-label">
                  Nome de usuário
                  <input
                    required

                    pattern="[a-z0-9._-]{3,40}"
                    className="form-input mt-2"
                    value={userForm.username}
                    onChange={(e) =>
                      setUserForm({ ...userForm, username: e.target.value.toLowerCase() })
                    }
                  />
                </label>
                <label className="field-label">
                  {userForm.id
                    ? "Nova senha numérica (4 a 6 dígitos, opcional)"
                    : "Senha numérica (4 a 6 dígitos)"}
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4,6}"
                    required={!userForm.id}
                    minLength={4}
                    maxLength={6}
                    autoComplete="new-password"
                    value={userForm.password}
                    onChange={(e) =>
                      setUserForm({
                        ...userForm,
                        password: e.target.value.replace(/\D/g, "").slice(0, 6),
                      })
                    }
                    className="form-input mt-2 font-mono tracking-widest"
                    placeholder={
                      userForm.id
                        ? "Deixe em branco para manter (4 a 6 números)"
                        : "Somente números de 4 a 6 dígitos (ex.: 1234)"
                    }
                  />
                </label>
                <label className="field-label">
                  Perfil
                  <select
                    className="form-input mt-2"
                    value={userForm.profile}
                    onChange={(e) =>
                      setUserForm({ ...userForm, profile: e.target.value as Profile })
                    }
                  >
                    {ACTIVE_PROFILE_ENTRIES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                {userForm.id && (
                  <label className="flex gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={userForm.active}
                      onChange={(e) => setUserForm({ ...userForm, active: e.target.checked })}
                    />
                    Acesso ativo
                  </label>
                )}
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Administrador/supervisor gerencia os cadastros. Liderança libera sua etapa.
                  Operadores conferem e executam o carregamento. Portaria revisa a saída. Somente
                  administrador desbloqueia ordens e gerencia acessos.
                </p>
              </div>
            )}
            {masterForm && (
              <div className="mt-6 space-y-4">
                {!masterForm.id && (
                  <label className="field-label">
                    Tipo de cadastro
                    <select
                      className="form-input mt-2"
                      value={masterForm.category || category}
                      onChange={(e) => {
                        const nextCat = e.target.value as MasterData["category"];
                        setCategory(nextCat);
                        setMasterForm({ ...masterForm, category: nextCat });
                      }}
                    >
                      {Object.entries(CATEGORIES).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {masterForm.category === "produto" ? (
                  <>
                    <label className="field-label">
                      Código do Material / Produto
                      <input
                        required
                        className="form-input mt-2"
                        placeholder="Ex: 640C565"
                        value={masterForm.code || ""}
                        onChange={(e) => setMasterForm({ ...masterForm, code: e.target.value })}
                      />
                    </label>
                    <label className="field-label">
                      Descrição do Produto
                      <input
                        required
                        className="form-input mt-2"
                        placeholder="Ex: AQUALURE 500"
                        value={masterForm.name || ""}
                        onChange={(e) => setMasterForm({ ...masterForm, name: e.target.value })}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label className="field-label">
                      {masterForm.category === "tanque"
                        ? "Número / Identificação do Tanque (TQ)"
                        : masterForm.category === "destino"
                          ? "Nome do Destino (Cidade/UF)"
                          : "Nome da Transportadora"}
                      <input
                        required
                        className="form-input mt-2"
                        placeholder={
                          masterForm.category === "tanque"
                            ? "Ex: 1202"
                            : masterForm.category === "destino"
                              ? "Ex: Jacareí/SP"
                              : "Ex: Cerviflan"
                        }
                        value={masterForm.name || ""}
                        onChange={(e) => setMasterForm({ ...masterForm, name: e.target.value })}
                      />
                    </label>
                    {masterForm.category !== "tanque" && (
                      <label className="field-label">
                        Código / Sigla (opcional)
                        <input
                          className="form-input mt-2"
                          value={masterForm.code || ""}
                          onChange={(e) => setMasterForm({ ...masterForm, code: e.target.value })}
                        />
                      </label>
                    )}
                  </>
                )}
                {masterForm.id && (
                  <label className="flex gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={masterForm.active}
                      onChange={(e) => setMasterForm({ ...masterForm, active: e.target.checked })}
                    />
                    Cadastro ativo
                  </label>
                )}
              </div>
            )}
            {unlock && (
              <div className="mt-6">
                <p className="text-sm">
                  {unlock.code} · {unlock.placa}
                </p>
                <p className="text-sm text-danger mt-3">{unlock.blockReason}</p>
                {unlock.blockType === "hygiene_expired" && (
                  <div className="mt-5 space-y-4">
                    <p className="text-xs text-muted-foreground">
                      O certificado vencido não pode ser liberado como válido. Registre uma nova
                      higienização dentro do prazo antes de desbloquear.
                    </p>
                    <label className="field-label">
                      Nova data de higienização
                      <DateInput
                        required
                        max={todayISO()}
                        value={hygieneDate}
                        onChange={setHygieneDate}
                        className="form-input mt-2"
                      />
                    </label>
                    <label className="field-label">
                      Próxima higienização
                      <DateInput
                        readOnly
                        value={addCalendarMonths(hygieneDate)}
                        className="form-input mt-2"
                      />
                    </label>
                  </div>
                )}
                <label className="field-label mt-5">
                  Justificativa obrigatória
                  <textarea
                    required
                    minLength={5}
                    rows={4}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="form-input mt-2"
                  />
                </label>
                <p className="mt-3 text-xs text-muted-foreground">
                  O desbloqueio será registrado e a ordem voltará à etapa em que foi bloqueada. O
                  número do lacre cadastrado será preservado.
                </p>
              </div>
            )}
            <button
              disabled={
                saving ||
                !!(unlock?.blockType === "hygiene_expired" && hygieneState(hygieneDate) !== "valid")
              }
              className="primary-button mt-6 w-full"
            >
              {saving
                ? "Salvando…"
                : unlock
                  ? "Registrar justificativa e desbloquear"
                  : "Salvar cadastro"}
            </button>
          </form>
        </div>
      )}
      {masterToDelete && (
        <ConfirmDeleteDialog
          title="Apagar este cadastro?"
          details={[
            {
              label: CATEGORIES[masterToDelete.category],
              value:
                masterToDelete.category === "produto" && masterToDelete.code
                  ? `${masterToDelete.code} — ${masterToDelete.name}`
                  : masterToDelete.name,
            },
          ]}
          description="O item deixará de aparecer na lista ao cadastrar novas ordens. Ordens já criadas não são alteradas. Para apenas ocultar o item, use Editar e desmarque “Cadastro ativo”."
          busy={deletingMaster}
          onCancel={() => setMasterToDelete(null)}
          onConfirm={() => void confirmDeleteMaster()}
        />
      )}
      {userToDelete && (
        <ConfirmDeleteDialog
          title="Apagar este usuário?"
          details={[
            { label: "Nome", value: userToDelete.name },
            { label: "Usuário", value: userToDelete.username },
            { label: "Perfil", value: PROFILE_LABELS[userToDelete.profile] },
          ]}
          description="O usuário perderá o acesso ao sistema imediatamente. Se ele já tiver operações registradas, o histórico é preservado e a exclusão não será permitida — nesse caso desative o acesso em Editar."
          busy={deletingUser}
          onCancel={() => setUserToDelete(null)}
          onConfirm={() => void confirmDeleteUser()}
        />
      )}{" "}
    </AppShell>
  );
}
