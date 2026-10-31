import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  FileBarChart2,
  Users,
  ShieldCheck,
  Plus,
  Wifi,
  WifiOff,
  LogIn,
  LogOut,
  UserRound,
  RefreshCw,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { PROFILE_LABELS } from "@/config/status";
import { OrderWorkspace } from "./OrderWorkspace";
const NAV = [
  { to: "/", label: "Visão geral", icon: LayoutDashboard },
  { to: "/orders/new", label: "Nova ordem", icon: Plus },
  { to: "/history", label: "Relatórios", icon: FileBarChart2 },
  { to: "/admin", label: "Cadastros", icon: Users },
] as const;
export function AppShell({ children }: { children: ReactNode }) {
  const { profile, userName, user, openLogin, logout, ready } = useProfile();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  const nav = NAV.filter((n) =>
    n.to === "/admin"
      ? profile === "admin" && !!user
      : n.to === "/orders/new"
        ? !user || ["admin", "lideranca"].includes(profile)
        : true,
  );
  return (
    <div className="app-layout" data-ready={ready}>
      <aside className="app-sidebar print:hidden">
        <Link to="/" className="brand-lockup">
          <span className="brand-symbol">
            <ShieldCheck size={26} />
          </span>
          <div>
            <strong>
              CONTROLE
              <br />
              DE LACRES
            </strong>
          </div>
        </Link>
        <div className="sidebar-caption">ÁREA DE TRABALHO</div>
        <nav aria-label="Menu principal" className="space-y-2">
          {nav.map((n) => {
            const Icon = n.icon;
            const active = n.to === "/" ? pathname === "/" : pathname.startsWith(n.to);
            return (
              <Link
                onClick={(e) => {
                  if (!user && n.to !== "/") {
                    e.preventDefault();
                    openLogin(n.to);
                  }
                }}
                key={n.to}
                to={n.to}
                className={`sidebar-link ${active ? "is-active" : ""}`}
              >
                <Icon size={19} />
                <span>{n.label}</span>
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand" />}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-user">
          <span className="user-avatar">
            {user ? userName.slice(0, 2).toUpperCase() : <UserRound size={17} />}
          </span>
          <div className="min-w-0 flex-1">
            <strong className="block truncate text-sm">
              {user ? userName : "Visão geral aberta"}
            </strong>
            <span className="text-[11px] text-muted-foreground">
              {user ? PROFILE_LABELS[profile] : "Nenhum usuário conectado"}
            </span>
          </div>
        </div>
      </aside>
      <div className="app-workspace">
        <header className="workspace-header print:hidden">
          <div>
            <span className="text-muted-foreground text-xs">Operação / </span>
            <span className="text-xs font-medium">
              {pathname === "/admin"
                ? "Cadastros"
                : pathname === "/history"
                  ? "Relatórios"
                  : pathname === "/"
                    ? "Visão geral"
                    : "Ordens de carregamento"}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className={`connection-pill ${online ? "text-success" : "text-warn"}`}>
              {online ? <Wifi size={13} /> : <WifiOff size={13} />}
              <span className="hidden sm:inline">{online ? "Conectado" : "Sem conexão"}</span>
            </span>
            {user ? (
              <div className="session-header">
                <button
                  type="button"
                  className="session-person"
                  onClick={() => openLogin("/")}
                  title="Trocar usuário"
                  aria-label="Trocar usuário"
                >
                  <span className="session-avatar">{userName.slice(0, 2).toUpperCase()}</span>
                  <span className="session-person-text">
                    <strong>{userName}</strong>
                    <small>{PROFILE_LABELS[profile]}</small>
                  </span>
                  <RefreshCw size={14} className="text-muted-foreground" />
                </button>
                <button type="button" className="session-exit" onClick={() => void logout()}>
                  <LogOut size={16} />
                  <span>Sair</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!ready}
                className="primary-button login-trigger"
                onClick={() => openLogin("/")}
              >
                <LogIn size={16} />
                <span>Entrar</span>
              </button>
            )}
          </div>
        </header>
        <main className="workspace-main">
          <OrderWorkspace>{children}</OrderWorkspace>
        </main>
        <footer className="workspace-footer print:hidden">
          <span>Controle de Lacres</span>
          <span>AkzoNobel</span>
        </footer>
      </div>
      <nav aria-label="Menu móvel" className="mobile-nav print:hidden">
        {nav.map((n) => {
          const Icon = n.icon;
          return (
            <Link
              onClick={(e) => {
                if (!user && n.to !== "/") {
                  e.preventDefault();
                  openLogin(n.to);
                }
              }}
              key={n.to}
              to={n.to}
              className={
                (n.to === "/" ? pathname === "/" : pathname.startsWith(n.to))
                  ? "text-brand"
                  : "text-muted-foreground"
              }
            >
              <Icon size={20} />
              <span>{n.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
