import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Wifi, WifiOff, ShieldCheck, LayoutDashboard, History, Settings, Plus } from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { PROFILE_LABELS } from "@/config/status";
import type { Profile } from "@/types/domain";
import { pendingCount } from "@/services/offlineQueue";

const NAV = [
  { to: "/", label: "Painel", icon: LayoutDashboard },
  { to: "/orders/new", label: "Nova Ordem", icon: Plus },
  { to: "/history", label: "Histórico", icon: History },
  { to: "/admin", label: "Admin", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, setProfile, userName } = useProfile();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const t = setInterval(() => {
      pendingCount().then(setPending).catch(() => {});
    }, 2000);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      clearInterval(t);
    };
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-panel-border bg-panel">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-brand" size={28} />
            <div>
              <div className="text-sm font-semibold tracking-wide">CONTROLE DE LACRES</div>
              <div className="text-[11px] text-muted-foreground">
                Validação e rastreabilidade — MVP
              </div>
            </div>
          </div>

          <nav className="ml-4 hidden md:flex items-center gap-1">
            {NAV.map((n) => {
              const active =
                n.to === "/" ? pathname === "/" : pathname.startsWith(n.to);
              const Icon = n.icon;
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm transition ${
                    active
                      ? "bg-brand/20 text-brand-foreground"
                      : "text-muted-foreground hover:bg-panel-elev hover:text-foreground"
                  }`}
                >
                  <Icon size={16} />
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <div
              className={`flex items-center gap-1.5 rounded-md text-xs ${
                online ? "text-success px-1" : "bg-warn/15 text-warn px-2 py-1"
              }`}
              title={online ? "Online" : "Offline"}
            >
              {online ? <Wifi size={14} /> : <WifiOff size={14} />}
              {!online && "Offline"}
              {pending > 0 && (
                <span className="ml-1 rounded bg-warn/20 px-1.5 text-warn">{pending} pend.</span>
              )}
            </div>

            <select
              value={profile}
              onChange={(e) => setProfile(e.target.value as Profile)}
              className="rounded-md border border-panel-border bg-panel-elev px-2 py-1.5 text-sm text-foreground"
            >
              {(Object.keys(PROFILE_LABELS) as Profile[]).map((p) => (
                <option key={p} value={p}>
                  {PROFILE_LABELS[p]}
                </option>
              ))}
            </select>
            <div className="hidden text-right text-xs sm:block">
              <div className="text-muted-foreground">Operador</div>
              <div className="font-medium text-brand">{userName}</div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6 pb-24 md:pb-6">{children}</main>

      {/* Bottom Navigation for Mobile */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-panel-border bg-panel/95 backdrop-blur-md pb-safe md:hidden shadow-lg">
        <div className="flex h-16 items-center justify-around px-2">
          {NAV.map((n) => {
            const active =
              n.to === "/" ? pathname === "/" : pathname.startsWith(n.to);
            const Icon = n.icon;
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex flex-col items-center justify-center w-20 py-1 transition active:scale-95 ${
                  active ? "text-brand" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon size={20} className={active ? "scale-110" : ""} />
                <span className="mt-1 text-[10px] font-medium tracking-wide">
                  {n.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <footer className="border-t border-panel-border bg-panel/60 hidden md:block">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 text-xs text-muted-foreground">
          <div>Qualidade • Segurança • Rastreabilidade • Confiança</div>
          <div>Fazer certo, sempre.</div>
        </div>
      </footer>
    </div>
  );
}
