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
  Delete,
  ArrowLeft,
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

const DESKTOP_PAGE_SIZE = 12; // 3 colunas x 4 linhas no desktop
const MOBILE_PAGE_SIZE = 6; // 2 colunas x 3 linhas no mobile (sem rolagem)

function detectMobileLogin(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 860px)").matches;
}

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
    [visible, setVisible] = useState(false),
    [isMobile, setIsMobile] = useState(detectMobileLogin),
    [mobileStep, setMobileStep] = useState<"users" | "pin">("users");

  useEffect(() => {
    const onResize = () => setIsMobile(detectMobileLogin());
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (loginOpen) {
      setUsername(user?.username || "");
      setPassword("");
      setError("");
      setVisible(false);
      setFilter("todos");
      setSearchQuery("");
      setPage(0);
      setMobileStep("users");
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

  const pageSize = isMobile ? MOBILE_PAGE_SIZE : DESKTOP_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const pagedUsers = filteredUsers.slice(safePage * pageSize, (safePage + 1) * pageSize);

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

  const appendDigit = (digit: string) => {
    if (busy) return;
    setPassword((prev) => (prev.length < 6 ? prev + digit : prev));
    setError("");
  };

  const removeLastDigit = () => {
    if (busy) return;
    setPassword((prev) => prev.slice(0, -1));
    setError("");
  };

  const clearDigits = () => {
    if (busy) return;
    setPassword("");
    setError("");
  };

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
      <div className="login-split-layout" data-mobile-step={isMobile ? mobileStep : "split"}>
        {/* COLUNA ESQUERDA: DIRETÓRIO DE USUÁRIOS POR NÍVEL (SEM SCROLL VERTICAL) */}
        <section
          className={`login-directory-pane ${isMobile && mobileStep === "pin" ? "is-hidden-mobile" : ""}`}
        >
          <div className="login-directory-header">
            <div className="flex items-center justify-between w-full lg:w-auto gap-3">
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
              {isMobile && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={closeLogin}
                  aria-label="Fechar login"
                  className="login-close-btn shrink-0"
                >
                  <X size={18} />
                </button>
              )}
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
                <span>{isMobile ? SHORT_PROFILE_LABELS[key] : label}</span>
                <b className="profile-filter-count">{countsByProfile[key] || 0}</b>
              </button>
            ))}
          </div>

          {/* GRADE DE USUÁRIOS COMPACTA */}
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
                        if (isMobile) {
                          setMobileStep("pin");
                        } else {
                          passwordInput.current?.focus();
                        }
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

          {/* PAGINAÇÃO LIMPA */}
          <div className="login-directory-footer">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1.5">
              <Users size={13} className="text-brand" />
              {filteredUsers.length === 1
                ? "1 usuário disponível"
                : `${filteredUsers.length} usuários disponíveis`}
            </span>

            <div className="flex items-center gap-2">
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

              {isMobile && username && (
                <button
                  type="button"
                  onClick={() => setMobileStep("pin")}
                  className="primary-button !py-1.5 !px-3 text-xs"
                >
                  <span>Digitar senha</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* COLUNA DIREITA: CREDENCIAIS, SENHA NUMÉRICA (4–6 DÍGITOS) E TECLADO INTERATIVO NO MOBILE */}
        <aside
          className={`login-auth-pane ${isMobile && mobileStep === "users" ? "is-hidden-mobile" : ""}`}
        >
          <div className="flex items-center justify-between gap-2">
            {isMobile ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setMobileStep("users");
                  setPassword("");
                  setError("");
                }}
                className="secondary-button !py-1.5 !px-2.5 text-xs"
              >
                <ArrowLeft size={14} />
                <span>Trocar pessoa</span>
              </button>
            ) : (
              <span className="eyebrow">AUTENTICAÇÃO</span>
            )}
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
                    Escolha na lista ou digite abaixo
                  </span>
                </div>
              </>
            )}
          </div>

          <form
            className="login-auth-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (password.length < 4 || password.length > 6) {
                setError("Informe a senha numérica de 4 a 6 dígitos.");
                return;
              }
              setBusy(true);
              setError("");
              try {
                await login(username, password);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Não foi possível entrar.");
                setPassword("");
                if (!isMobile) passwordInput.current?.focus();
              } finally {
                setBusy(false);
              }
            }}
          >
            {(!isMobile || !selected) && (
              <label className="field-label">
                Nome de usuário
                <input
                  autoFocus={!isMobile}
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
            )}

            <label className={`field-label ${!isMobile || !selected ? "mt-3.5" : "mt-1"}`}>
              Senha numérica (4 a 6 dígitos)
              <div className="relative mt-1.5">
                <input
                  ref={passwordInput}
                  required
                  minLength={4}
                  maxLength={6}
                  pattern="[0-9]{4,6}"
                  inputMode={isMobile ? "none" : "numeric"}
                  readOnly={isMobile}
                  autoComplete="current-password"
                  type={visible ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setError("");
                  }}
                  className={`form-input pr-11 font-mono tracking-widest ${isMobile ? "text-center text-lg font-bold h-11" : ""}`}
                  placeholder={isMobile ? "Toque nos números abaixo" : "4 a 6 dígitos numéricos"}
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

            {/* TECLADINHO INTERATIVO NUMÉRICO (EXCLUSIVO MOBILE / TABLET) */}
            {isMobile && (
              <div
                className="mobile-pin-keypad"
                role="group"
                aria-label="Teclado numérico da senha"
              >
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={busy || password.length >= 6}
                    onClick={() => appendDigit(digit)}
                    className="pin-key-btn"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy || !password.length}
                  onClick={clearDigits}
                  className="pin-key-btn is-aux"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  disabled={busy || password.length >= 6}
                  onClick={() => appendDigit("0")}
                  className="pin-key-btn"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={busy || !password.length}
                  onClick={removeLastDigit}
                  aria-label="Apagar último dígito"
                  className="pin-key-btn is-aux"
                >
                  <Delete size={17} />
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-2.5 text-xs font-medium text-danger">
                {error}
              </p>
            )}

            <button
              disabled={busy || !username || password.length < 4}
              className="primary-button mt-4 w-full py-3"
            >
              <LockKeyhole size={16} />
              {busy ? "Entrando…" : user ? "Confirmar troca de usuário" : "Entrar"}
            </button>

            <p className="mt-auto pt-3 text-[11px] leading-relaxed text-muted-foreground hidden lg:block">
              O acesso termina após 15 minutos sem atividade. Senhas numéricas (4 a 6 dígitos) são
              administradas em Cadastros.
            </p>
          </form>
        </aside>
      </div>
    </dialog>
  );
}
