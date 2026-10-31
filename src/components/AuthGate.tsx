import { useEffect, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { ShieldCheck, LogIn } from "lucide-react";
import { MasterPasswordDialog } from "./MasterPasswordDialog";
import { LoginDialog } from "./LoginDialog";
import { AppShell } from "./AppShell";
import { useProfile } from "@/context/ProfileContext";
export function AuthGate({ children }: { children: ReactNode }) {
  const { ready, user, openLogin } = useProfile();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const protectedPage = pathname !== "/";
  const userId = user?.id;
  useEffect(() => {
    if (ready && !userId && protectedPage) openLogin(pathname);
  }, [ready, userId, pathname, protectedPage, openLogin]);
  if (!ready && protectedPage)
    return (
      <AppShell>
        <div className="notice" role="status">
          Validando seu acesso…
        </div>
      </AppShell>
    );
  return (
    <>
      <MasterPasswordDialog />
      <LoginDialog />
      {protectedPage && !user ? (
        <AppShell>
          <div className="empty-state">
            <span className="section-icon mb-5">
              <LogIn size={24} />
            </span>
            <h1 className="font-semibold">Entre para continuar</h1>
            <p>
              A visão geral permanece disponível sem login. Para executar uma etapa, identifique seu
              usuário.
            </p>
            <button className="primary-button mt-6" onClick={() => openLogin(pathname)}>
              Entrar como usuário
            </button>
          </div>
        </AppShell>
      ) : (
        children
      )}
    </>
  );
}
