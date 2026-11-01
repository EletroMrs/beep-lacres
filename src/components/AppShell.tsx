import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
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
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { useI18n } from "@/context/I18nContext";
import { OrderWorkspace } from "./OrderWorkspace";
import { OperationsDashboard } from "./OperationsDashboard";

const ORDER_POPUP_ROUTE =
  /^\/orders\/[^/]+\/(seals|verify|checklist|bottom|release|loading|top|gate|driver)\/?$/;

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
  const { lang, setLang, t, getProfileLabel } = useI18n();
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

  // Etapas da ordem abrem como popup sobre a Visão geral (o relatório continua em página cheia)
  const isOrderPopup = ORDER_POPUP_ROUTE.test(pathname);
  const nav = useNavigate();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    try {
      setMaximized(localStorage.getItem("seal_control.popup_max") === "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleMaximized = () => {
    setMaximized((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("seal_control.popup_max", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const closeOrderPopup = () => {
    void nav({ to: "/" });
  };

  useEffect(() => {
    if (!isOrderPopup) return;
    const onKey = (e: KeyboardEvent) => {
      // Não fecha se houver outro diálogo aberto por cima (confirmações, scanner etc.)
      if (e.key === "Escape" && !document.querySelector(".modal-backdrop")) {
        void nav({ to: "/" });
      }
    };
    window.addEventListener("keydown", onKey);
    document.documentElement.classList.add("order-popup-open");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("order-popup-open");
    };
  }, [isOrderPopup, nav]);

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

  const canShowNav = (to: string) => (to === "/admin" ? profile === "admin" && !!user : true);

  const navGroups = useMemo(
    () => [
      {
        title: t("navOperation"),
        items: [{ to: "/" as NavRoute, label: t("navOverview"), icon: LayoutDashboard }],
      },
      {
        title: t("navManagement"),
        items: [
          { to: "/history" as NavRoute, label: t("navReports"), icon: FileBarChart2 },
          { to: "/admin" as NavRoute, label: t("navSettings"), icon: Users },
        ],
      },
    ],
    [t],
  );

  const flatNav = navGroups.flatMap((g) => g.items).filter((n) => canShowNav(n.to));

  const currentSectionLabel =
    pathname === "/admin"
      ? t("navSettings")
      : pathname === "/history"
        ? t("navReports")
        : pathname === "/"
          ? t("navOverview")
          : t("navLoadingOrders");

  return (
    <div
      className={`app-layout ${collapsed ? "is-sidebar-collapsed" : ""} ${isOrderPopup ? "has-order-popup" : ""}`}
      data-ready={ready}
      data-theme={theme}
    >
      <aside className="app-sidebar print:hidden">
        <div className="sidebar-brand-bar">
          <Link to="/" className="brand-lockup" title="Seal Control">
            <span className="brand-symbol">
              <ShieldCheck size={22} />
            </span>
            {!collapsed && (
              <div className="brand-text">
                <strong>Seal Control</strong>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            className="sidebar-collapse-btn"
            aria-label={collapsed ? t("expandSidebar") : t("collapseSidebar")}
            title={collapsed ? t("expandSidebar") : t("collapseSidebar")}
          >
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
        </div>

        <nav aria-label="Menu principal" className="sidebar-nav">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((n) => canShowNav(n.to));
            if (!visibleItems.length) return null;
            return (
              <div key={group.title} className="sidebar-group">
                {!collapsed && <div className="sidebar-caption">{group.title}</div>}
                <div className="space-y-1">
                  {visibleItems.map((n) => {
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
            title={user ? `${userName} (${getProfileLabel(profile)})` : t("openOverview")}
          >
            <span className="user-avatar">
              {user ? userName.slice(0, 2).toUpperCase() : <UserRound size={16} />}
            </span>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <strong className="block truncate text-xs font-semibold">
                  {user ? userName : t("openOverview")}
                </strong>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {user ? getProfileLabel(profile) : t("noUser")}
                </span>
              </div>
            )}
          </div>
          {!collapsed && (
            <div className="sidebar-version">
              <span>{t("plantName")}</span>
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
            <span className="text-muted-foreground text-xs hidden md:inline">
              {t("navOperation")}
            </span>
            <span className="header-divider hidden md:inline" aria-hidden="true">
              /
            </span>
            <span className="text-xs font-semibold text-foreground">{currentSectionLabel}</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {clockText && (
              <span className="system-clock-pill" aria-label={t("clockAria")}>
                <Clock size={13} className="text-brand shrink-0" />
                <span>{clockText}</span>
              </span>
            )}

            {/* SELETOR DE IDIOMA PT / EN */}
            <div
              className="lang-switch-pill"
              role="group"
              aria-label={t("languageSelector")}
              title={t("languageSelector")}
            >
              <button
                type="button"
                onClick={() => setLang("pt")}
                className={`lang-switch-btn ${lang === "pt" ? "is-active" : ""}`}
                aria-pressed={lang === "pt"}
                title="Português (Brasil)"
              >
                PT
              </button>
              <button
                type="button"
                onClick={() => setLang("en")}
                className={`lang-switch-btn ${lang === "en" ? "is-active" : ""}`}
                aria-pressed={lang === "en"}
                title="English"
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="theme-toggle-btn"
              aria-label={theme === "dark" ? t("switchThemeLight") : t("switchThemeDark")}
              title={theme === "dark" ? t("switchThemeLight") : t("switchThemeDark")}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              <span className="hidden md:inline">
                {theme === "dark" ? t("themeLight") : t("themeDark")}
              </span>
            </button>

            {user ? (
              <div className="session-header">
                <button
                  type="button"
                  className="session-person"
                  onClick={() => openLogin("/")}
                  title={t("switchUser")}
                  aria-label={t("switchUser")}
                >
                  <span className="session-avatar">{userName.slice(0, 2).toUpperCase()}</span>
                  <span className="session-person-text">
                    <strong>{userName}</strong>
                    <small>{getProfileLabel(profile)}</small>
                  </span>
                  <RefreshCw size={13} className="text-muted-foreground" />
                </button>
                <button type="button" className="session-exit" onClick={() => void logout()}>
                  <LogOut size={15} />
                  <span>{t("signOut")}</span>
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
                <span>{t("signIn")}</span>
              </button>
            )}
          </div>
        </header>

        {isOrderPopup ? (
          <>
            {/* Visão geral permanece viva atrás do popup da ordem */}
            <main className="workspace-main" aria-hidden="true">
              <OperationsDashboard />
            </main>
            <div className="order-popup-layer" role="presentation">
              <div className="order-popup-scrim" onClick={closeOrderPopup} />
              <section
                className={`order-popup ${maximized ? "is-maximized" : ""}`}
                role="dialog"
                aria-modal="true"
                aria-label={t("navLoadingOrders")}
              >
                <header className="order-popup-bar">
                  <span className="order-popup-title">
                    <ShieldCheck size={16} />
                    {t("navLoadingOrders")}
                  </span>
                  <div className="order-popup-actions">
                    <button
                      type="button"
                      className="order-popup-btn"
                      onClick={toggleMaximized}
                      aria-pressed={maximized}
                      aria-label={maximized ? t("popupRestore") : t("popupMaximize")}
                      title={maximized ? t("popupRestore") : t("popupMaximize")}
                    >
                      {maximized ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                    </button>
                    <button
                      type="button"
                      className="order-popup-btn is-close"
                      onClick={closeOrderPopup}
                      aria-label={t("popupClose")}
                      title={t("popupClose")}
                    >
                      <X size={17} />
                    </button>
                  </div>
                </header>
                <div className="order-popup-body">
                  <OrderWorkspace>{children}</OrderWorkspace>
                </div>
              </section>
            </div>
          </>
        ) : (
          <main className="workspace-main">
            <OrderWorkspace>{children}</OrderWorkspace>
          </main>
        )}

        <footer className="workspace-footer print:hidden">
          <span>Seal Control</span>
          <span>{t("plantName")}</span>
        </footer>
      </div>

      <nav aria-label="Menu móvel" className="mobile-nav print:hidden">
        <div className="mobile-nav-side mobile-nav-left">
          <Link
            to="/"
            className={`mobile-nav-link ${pathname === "/" ? "is-active text-brand" : "text-muted-foreground"}`}
          >
            <LayoutDashboard size={19} />
            <span>{t("navOverview")}</span>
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
            <span>{t("navReports")}</span>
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
            aria-label={t("navNewOrder")}
          >
            <span className="mobile-create-fab">
              <Plus size={22} strokeWidth={2.75} />
            </span>
            <span className="mobile-create-label">{t("navNewOrder")}</span>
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
              <span>{t("navSettings")}</span>
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}
