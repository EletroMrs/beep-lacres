import { useEffect, useMemo, useRef, useState } from "react";
import {
  LogIn,
  X,
  Eye,
  EyeOff,
  LockKeyhole,
  Users,
  Search,
  ChevronLeft,
  ChevronRight,
  Check,
  ShieldCheck,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { ACTIVE_PROFILE_ENTRIES, PROFILE_LABELS, sortUsersByLevel } from "@/config/status";
import type { Profile } from "@/types/domain";

const SHORT_PROFILE_LABELS: Record<Profile, string> = {
  admin: "Admin / Sup.",
  lideranca: "Liderança",
  operador: "Operador",
  portaria: "Portaria",
  consulta: "Consulta",
};

const PAGE_SIZE = 12; // 3 colunas x 4 linhas — zero barra de rolagem vertical

export function LoginDialog() {
  const { loginOpen, closeLogin, login, user, users, error: usersError } = useProfile();
  const dialog = useRef<HTMLDialogElement>(null),
    passwordInput = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [filter, setFilter] = useState<"todos" | Profile>("todos"),
    [searchQuery, setSearchQuery] = useState(""),
    [page, setPage] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [visible, setVisible] = useState(false);

  useEffect(() => {
    if (loginOpen) {
      setUsername(user?.username || "");
      setPassword("");
      setError("");
      setVisible(false);
      setFilter("todos");
      setSearchQuery("");
      setPage(0);
      dialog.current?.showModal();
    } else {
      dialog.current?.close();
    }
  }, [loginOpen, user?.username]);

  // Filtra apenas os 4 níveis operacionais (exclui consulta/auditoria) e ordena por nível hierárquico
  const orderedUsers = useMemo(() => {
    const validProfiles = new Set<string>(["admin", "lideranca", "operador", "portaria"]);
    return sortUsersByLevel(users.filter((u) => validProfiles.has(u.profile)));
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orderedUsers.filter((u) => {
      if (filter !== "todos" && u.profile !== filter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        PROFILE_LABELS[u.profile]?.toLowerCase().includes(q)
      );
    });
  }, [orderedUsers, filter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedUsers = filteredUsers.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const countsByProfile = useMemo(() => {
    const counts: Record<string, number> = { todos: orderedUsers.length };
    for (const [key] of ACTIVE_PROFILE_ENTRIES) {
      counts[key] = orderedUsers.filter((u) => u.profile === key).length;
    }
    return counts;
  }, [orderedUsers]);

  if (!loginOpen) return null;

  const selected = orderedUsers.find((u) => u.username === username);

  const getInitials = (name: string) =>
    name
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

  return (
    <dialog
      ref={dialog}
      className="user-login-dialog"
      aria-labelledby="user-login-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) closeLogin();
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) closeLogin();
      }}
    >
      <div className="login-split-layout">
        {/* COLUNA ESQUERDA: DIRETÓRIO DE USUÁRIOS POR NÍVEL (SEM SCROLL VERTICAL) */}
        <section className="login-directory-pane">
          <div className="login-directory-header">
            <div className="flex items-center gap-3">
              <span className="section-icon">
                <LogIn size={20} />
              </span>
              <div>
                <h2 id="user-login-title" className="text-xl font-bold text-foreground">
                  {user ? "Trocar usuário" : "Entrar como usuário"}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Ordenado por nível: Administrador/Supervisor, Liderança, Operador e Portaria.
                </p>
              </div>
            </div>

            <label className="login-search-box">
              <Search size={14} className="text-muted-foreground shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Buscar nome ou usuário…"
                aria-label="Buscar usuário"
              />
            </label>
          </div>

          {/* ABAS POR NÍVEL HIERÁRQUICO */}
          <div className="quick-profile-filters" role="tablist" aria-label="Filtrar por nível">
            <button
              type="button"
              aria-pressed={filter === "todos"}
              onClick={() => {
                setFilter("todos");
                setPage(0);
              }}
            >
              <span>Todos</span>
              <b className="profile-filter-count">{countsByProfile.todos || 0}</b>
            </button>
            {ACTIVE_PROFILE_ENTRIES.map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                  setPage(0);
                }}
              >
                <span>{label}</span>
                <b className="profile-filter-count">{countsByProfile[key] || 0}</b>
              </button>
            ))}
          </div>

          {/* GRADE DE USUÁRIOS COMPACTA (3 COLUNAS x ATÉ 4 LINHAS = 12 POR PÁGINA) */}
          <div className="login-users-stage">
            {usersError ? (
              <div role="alert" className="login-stage-empty text-danger">
                {usersError}
              </div>
            ) : !orderedUsers.length ? (
              <div className="login-stage-empty text-muted-foreground">Carregando usuários…</div>
            ) : !pagedUsers.length ? (
              <div className="login-stage-empty text-muted-foreground">
                Nenhum usuário encontrado para esse filtro.
              </div>
            ) : (
              <div className="login-user-grid">
                {pagedUsers.map((u) => {
                  const isSelected = username === u.username;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={busy}
                      aria-label={`Entrar como ${u.name}`}
                      aria-pressed={isSelected}
                      className={`login-user-card ${isSelected ? "selected" : ""}`}
                      onClick={() => {
                        setUsername(u.username);
                        setPassword("");
                        setError("");
                        passwordInput.current?.focus();
                      }}
                    >
                      <span className={`quick-avatar profile-${u.profile}`}>
                        {getInitials(u.name)}
                      </span>
                      <span className="login-user-meta">
                        <strong className="login-user-name">{u.name}</strong>
                        <small className="login-user-sub">
                          <span className={`level-dot level-${u.profile}`} />
                          {SHORT_PROFILE_LABELS[u.profile]} · @{u.username}
                        </small>
                      </span>
                      {isSelected && (
                        <span className="login-user-check" aria-hidden="true">
                          <Check size={13} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* PAGINAÇÃO LIMPA (CASO HAJA MAIS DE 12 USUÁRIOS CADASTRADOS) */}
          <div className="login-directory-footer">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
              <Users size={13} className="text-brand" />
              {filteredUsers.length === 1
                ? "1 usuário disponível"
                : `${filteredUsers.length} usuários disponíveis`}
            </span>

            {totalPages > 1 && (
              <div className="login-pagination">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  aria-label="Página anterior"
                >
                  <ChevronLeft size={14} />
                  <span>Anterior</span>
                </button>
                <span className="login-page-indicator">
                  {safePage + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  aria-label="Próxima página"
                >
                  <span>Próxima</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* COLUNA DIREITA: CREDENCIAIS E CONFIRMAÇÃO DE SENHA */}
        <aside className="login-auth-pane">
          <div className="flex items-center justify-between">
            <span className="eyebrow">AUTENTICAÇÃO</span>
            <button
              type="button"
              disabled={busy}
              onClick={closeLogin}
              aria-label="Fechar login"
              className="login-close-btn"
            >
              <X size={18} />
            </button>
          </div>

          <div className="login-selected-banner">
            {selected ? (
              <>
                <span className={`quick-avatar profile-${selected.profile}`}>
                  {getInitials(selected.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <strong className="block truncate text-sm font-bold text-foreground">
                    {selected.name}
                  </strong>
                  <span className="block truncate text-[11px] text-brand font-medium">
                    {PROFILE_LABELS[selected.profile as Profile]}
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="quick-avatar">
                  <ShieldCheck size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <strong className="block truncate text-sm font-semibold text-foreground">
                    {username ? `@${username}` : "Selecione um usuário"}
                  </strong>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    Escolha na lista ao lado ou digite abaixo
                  </span>
                </div>
              </>
            )}
          </div>

          <form
            className="login-auth-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await login(username, password);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Não foi possível entrar.");
                setPassword("");
                passwordInput.current?.focus();
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="field-label">
              Nome de usuário
              <input
                autoFocus
                required
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value.toLowerCase());
                  setError("");
                }}
                className="form-input mt-1.5"
                placeholder="Ex.: alvaro"
                disabled={busy}
              />
            </label>

            <label className="field-label mt-3.5">
              Senha
              <div className="relative mt-1.5">
                <input
                  ref={passwordInput}
                  required
                  minLength={4}
                  autoComplete="current-password"
                  type={visible ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError("");
                  }}
                  className="form-input pr-11"
                  placeholder="Digite a senha do usuário"
                  disabled={busy}
                />
                <button
                  type="button"
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {error && (
              <p role="alert" className="mt-3 text-xs font-medium text-danger">
                {error}
              </p>
            )}

            <button disabled={busy} className="primary-button mt-5 w-full py-3">
              <LockKeyhole size={16} />
              {busy ? "Entrando…" : user ? "Confirmar troca de usuário" : "Entrar"}
            </button>

            <p className="mt-auto pt-4 text-[11px] leading-relaxed text-muted-foreground">
              O acesso termina após 15 minutos sem atividade. Senhas são administradas em Cadastros.
            </p>
          </form>
        </aside>
      </div>
    </dialog>
  );
}
