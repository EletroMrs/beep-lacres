import { useEffect, useRef, useState } from "react";
import { LogIn, X, Eye, EyeOff, LockKeyhole, Users } from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { PROFILE_LABELS } from "@/config/status";
import type { Profile } from "@/types/domain";
export function LoginDialog() {
  const { loginOpen, closeLogin, login, user, users, error: usersError } = useProfile();
  const dialog = useRef<HTMLDialogElement>(null),
    passwordInput = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [filter, setFilter] = useState("todos"),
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
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [loginOpen, user?.username]);
  if (!loginOpen) return null;
  const selected = users.find((u) => u.username === username);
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
      <div className="login-popup-content">
        <div className="flex justify-between items-start">
          <span className="section-icon">
            <LogIn size={24} />
          </span>
          <button type="button" disabled={busy} onClick={closeLogin} aria-label="Fechar login">
            <X size={21} />
          </button>
        </div>
        <h2 id="user-login-title" className="mt-5 text-2xl font-semibold">
          {user ? "Trocar usuário" : "Entrar como usuário"}
        </h2>
        <p className="page-description">
          Selecione uma pessoa ou informe o nome de usuário para continuar.
        </p>
        <section className="quick-login">
          <div className="flex items-center gap-2 mb-3">
            <Users size={14} className="text-brand" />
            <h3 className="text-xs font-medium">Acesso rápido por perfil</h3>
          </div>
          <div className="quick-profile-filters">
            <button
              type="button"
              aria-pressed={filter === "todos"}
              onClick={() => setFilter("todos")}
            >
              Todos
            </button>
            {Object.entries(PROFILE_LABELS).map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="quick-user-groups">
            {Object.entries(PROFILE_LABELS)
              .filter(([key]) => filter === "todos" || filter === key)
              .map(([key, label]) => {
                const list = users.filter((u) => u.profile === key);
                if (!list.length) return null;
                return (
                  <div key={key}>
                    <h4 className="text-[10px] text-muted-foreground mb-3">{label}</h4>
                    <div className="quick-user-list">
                      {list.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          disabled={busy}
                          aria-label={`Entrar como ${u.name}`}
                          aria-pressed={username === u.username}
                          className={`quick-user ${username === u.username ? "selected" : ""}`}
                          onClick={() => {
                            setUsername(u.username);
                            setPassword("");
                            setError("");
                            passwordInput.current?.focus();
                          }}
                        >
                          <span className={`quick-avatar profile-${u.profile}`}>
                            {u.name
                              .split(" ")
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </span>
                          <span className="truncate max-w-24">{u.name}</span>
                          <span className="quick-username">{u.username}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            {usersError && (
              <p role="alert" className="text-xs text-danger">
                {usersError}
              </p>
            )}
            {!usersError && !users.length && (
              <p className="text-xs text-muted-foreground">Carregando usuários…</p>
            )}
          </div>
        </section>
        <form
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
              className="form-input mt-2"
              placeholder="Ex.: fulvio"
              disabled={busy}
            />
          </label>
          {selected && (
            <p className="mt-2 text-[11px] text-brand">
              {selected.name} · {PROFILE_LABELS[selected.profile as Profile]}
            </p>
          )}
          <label className="field-label mt-4">
            Senha
            <div className="relative mt-2">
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
                className="form-input pr-12"
                placeholder="Digite a senha do usuário"
                disabled={busy}
              />
              <button
                type="button"
                onClick={() => setVisible(!visible)}
                aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-3 top-3 text-muted-foreground"
              >
                {visible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>
          {error && (
            <p role="alert" className="mt-4 text-sm text-danger">
              {error}
            </p>
          )}
          <button disabled={busy} className="primary-button mt-6 w-full">
            <LockKeyhole size={16} />
            {busy ? "Entrando…" : user ? "Confirmar troca de usuário" : "Entrar"}
          </button>
          <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
            O acesso termina após 15 minutos sem atividade. Senhas são administradas em Cadastros.
          </p>
        </form>
      </div>
    </dialog>
  );
}
