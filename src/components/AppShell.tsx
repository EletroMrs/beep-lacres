import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  FileBarChart2,
  Users,
  ShieldCheck,
  Clock,
  LogIn,
  LogOut,
  UserRound,
  RefreshCw,
  Sun,
  Moon,
  ChevronsLeft,
  ChevronsRight,
  Building2,
  Plus,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { PROFILE_LABELS } from "@/config/status";
import { OrderWorkspace } from "./OrderWorkspace";

type NavRoute = "/" | "/history" | "/admin";
type NavItem = {
  to: NavRoute;
  label: string;
  icon: typeof LayoutDashboard;
};

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Operação",
    items: [{ to: "/", label: "Visão geral", icon: LayoutDashboard }],
  },
  {
    title: "Gestão e Auditoria",
    items: [
      { to: "/history", label: "Relatórios", icon: FileBarChart2 },
      { to: "/admin", label: "Cadastros", icon: Users },
    ],
  },
];

function formatSystemClock(now: Date): string {
  const date = now.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const time = now.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return `${date} · ${time}`;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, userName, user, openLogin, logout, ready } = useProfile();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [clockText, setClockText] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const updateClock = () => setClockText(formatSystemClock(new Date()));
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("lacres.theme");
      const nextTheme = savedTheme === "dark" ? "dark" : "light";
      setTheme(nextTheme);
      document.documentElement.classList.toggle("dark", nextTheme === "dark");

      const savedSidebar = localStorage.getItem("lacres.sidebar");
      if (savedSidebar === "collapsed") setCollapsed(true);
    } catch {
      document.documentElement.classList.remove("dark");
    }
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("lacres.theme", next);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent("lacres:theme-changed", { detail: next }));
  };

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("lacres.sidebar", next ? "collapsed" : "expanded");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const canShowNav = (to: string) =>
    to === "/admin" ? profile === "admin" && !!user : true;

  const flatNav = NAV_GROUPS.flatMap((g) => g.items).filter((n) => canShowNav(n.to));

  const currentSectionLabel =
    pathname === "/admin"
      ? "Cadastros"
      : pathname === "/history"
        ? "Relatórios"
        : pathname === "/"
          ? "Visão geral"
          : "Ordens de carregamento";

  return (
    <div
      className={`app-layout ${collapsed ? "is-sidebar-collapsed" : ""}`}
      data-ready={ready}
      data-theme={theme}
    >
      <aside className="app-sidebar print:hidden">
        <div className="sidebar-brand-bar">
          <Link to="/" className="brand-lockup" title="Controle de Lacres">
            <span className="brand-symbol">
              <ShieldCheck size={22} />
            </span>
            {!collapsed && (
              <div className="brand-text">
                <strong>Controle de Lacres</strong>
                <span>Rastreabilidade Industrial</span>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            className="sidebar-collapse-btn"
            aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
            title={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
          >
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
        </div>

        <nav aria-label="Menu principal" className="sidebar-nav">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((n) => canShowNav(n.to));
            if (!visibleItems.length) return null;
            return (
              <div key={group.title} className="sidebar-group">
                {!collapsed && <div className="sidebar-caption">{group.title}</div>}
                <div className="space-y-1">
                  {visibleItems.map((n) => {
                    const Icon = n.icon;
                    const active =
                      n.to === "/" ? pathname === "/" : pathname.startsWith(n.to);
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
                        title={collapsed ? n.label : undefined}
                        className={`sidebar-link ${active ? "is-active" : ""}`}
                      >
                        <Icon size={18} />
                        {!collapsed && <span>{n.label}</span>}
                        {!collapsed && active && (
                          <span className="sidebar-active-dot" aria-hidden="true" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div
            className="sidebar-user"
            title={user ? `${userName} (${PROFILE_LABELS[profile]})` : "Visão geral aberta"}
          >
            <span className="user-avatar">
              {user ? userName.slice(0, 2).toUpperCase() : <UserRound size={16} />}
            </span>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-xs font-semibold">
                  {user ? userName : "Visão geral aberta"}
                </strong>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {user ? PROFILE_LABELS[profile] : "Nenhum usuário conectado"}
                </span>
              </div>
            )}
          </div>
          {!collapsed && (
            <div className="sidebar-version">
              <span>AkzoNobel · Planta Santo André</span>
              <span className="sidebar-status-dot" title="Sistema operacional" />
            </div>
          )}
        </div>
      </aside>

      <div className="app-workspace">
        <header className="workspace-header print:hidden">
          <div className="header-context">
            <span className="unit-pill">
              <Building2 size={14} className="text-brand" />
              <span className="hidden sm:inline">AkzoNobel</span>
            </span>
            <span className="header-divider" aria-hidden="true">
              /
            </span>
            <span className="text-muted-foreground text-xs hidden md:inline">Operação</span>
            <span className="header-divider hidden md:inline" aria-hidden="true">
              /
            </span>
            <span className="text-xs font-semibold text-foreground">{currentSectionLabel}</span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {clockText && (
              <span className="system-clock-pill" aria-label="Data e hora atual do sistema">
                <Clock size={13} className="text-brand shrink-0" />
                <span>{clockText}</span>
              </span>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="theme-toggle-btn"
              aria-label={theme === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}
              title={
                theme === "dark"
                  ? "Mudar para modo claro (Branco Gelo)"
                  : "Mudar para modo escuro"
              }
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              <span className="hidden md:inline">{theme === "dark" ? "Claro" : "Escuro"}</span>
            </button>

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
                  <RefreshCw size={13} className="text-muted-foreground" />
                </button>
                <button type="button" className="session-exit" onClick={() => void logout()}>
                  <LogOut size={15} />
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
          <span>Controle de Lacres · Rastreabilidade Eletrônica</span>
          <span>AkzoNobel · Planta Santo André</span>
        </footer>
      </div>

      <nav aria-label="Menu móvel" className="mobile-nav print:hidden">
        <div className="mobile-nav-side mobile-nav-left">
          <Link
            to="/"
            className={`mobile-nav-link ${pathname === "/" ? "is-active text-brand" : "text-muted-foreground"}`}
          >
            <LayoutDashboard size={19} />
            <span>Visão geral</span>
          </Link>

          <Link
            to="/history"
            onClick={(e) => {
              if (!user) {
                e.preventDefault();
                openLogin("/history");
              }
            }}
            className={`mobile-nav-link ${pathname.startsWith("/history") ? "is-active text-brand" : "text-muted-foreground"}`}
          >
            <FileBarChart2 size={19} />
            <span>Relatórios</span>
          </Link>
        </div>

        {(!user || ["admin", "lideranca"].includes(profile)) && (
          <Link
            to="/orders/new"
            onClick={(e) => {
              if (!user) {
                e.preventDefault();
                openLogin("/orders/new");
              }
            }}
            className={`mobile-nav-create-btn ${pathname === "/orders/new" ? "is-active" : ""}`}
            aria-label="Cadastrar nova ordem"
          >
            <span className="mobile-create-fab">
              <Plus size={22} strokeWidth={2.75} />
            </span>
            <span className="mobile-create-label">Nova ordem</span>
          </Link>
        )}

        <div className="mobile-nav-side mobile-nav-right">
          {(!user || ["admin", "lideranca"].includes(profile)) && (
            <Link
              to="/admin"
              onClick={(e) => {
                if (!user) {
                  e.preventDefault();
                  openLogin("/admin");
                }
              }}
              className={`mobile-nav-link ${pathname.startsWith("/admin") ? "is-active text-brand" : "text-muted-foreground"}`}
            >
              <Users size={19} />
              <span>Cadastros</span>
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}
