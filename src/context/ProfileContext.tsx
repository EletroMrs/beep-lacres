import { useNavigate } from "@tanstack/react-router";
import { clearOrderCache } from "@/services/orderCache";
import {
  useCallback,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import type { User } from "@/types/domain";
import { request } from "@/services/api";
export const IDLE_TIMEOUT = 15 * 60 * 1000;
interface Ctx {
  user: User | null;
  users: User[];
  ready: boolean;
  error: string;
  loginOpen: boolean;
  openLogin: (target?: string) => void;
  closeLogin: () => void;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUsers: (force?: boolean) => Promise<void>;
}
const ProfileContext = createContext<Ctx>({
  user: null,
  users: [],
  ready: false,
  error: "",
  loginOpen: false,
  openLogin: () => {},
  closeLogin: () => {},
  login: async () => {},
  logout: async () => {},
  refreshUsers: async () => {},
});
export function ProfileProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null),
    [users, setUsers] = useState<User[]>([]),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [loginOpen, setLoginOpen] = useState(false);
  const nav = useNavigate();
  const target = useRef("/");
  const usersUpdated = useRef(0);
  const usersPending = useRef<Promise<void> | null>(null);
  const lastActivity = useRef(Date.now());
  const lastHeartbeat = useRef(0);
  const refreshUsers = useCallback((force = false): Promise<void> => {
    if (usersPending.current) return usersPending.current;
    if (!force && Date.now() - usersUpdated.current < 30000) return Promise.resolve();
    const task = request("/users/available")
      .then((list: User[]) => {
        usersUpdated.current = Date.now();
        setUsers(list);
        setUser((current) => (current ? list.find((u) => u.id === current.id) || null : null));
        setError("");
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Não foi possível carregar os usuários."),
      )
      .finally(() => {
        usersPending.current = null;
      });
    usersPending.current = task;
    return task;
  }, []);
  const clearSession = useCallback(() => {
    sessionStorage.removeItem("lacres.session");
    sessionStorage.removeItem("lacres.master");
    sessionStorage.removeItem("lacres.activity");
    clearOrderCache();
    setUser(null);
  }, []);
  const logout = useCallback(async () => {
    const token = sessionStorage.getItem("lacres.session");
    clearSession();
    setLoginOpen(false);
    if (token)
      void request("/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      }).catch(() => {});
    await nav({ to: "/", replace: true });
  }, [clearSession, nav]);
  useEffect(() => {
    let active = true;
    localStorage.removeItem("lacres.actor");
    localStorage.removeItem("lacres.token");
    sessionStorage.removeItem("lacres.master");
    const restore = async () => {
      const token = sessionStorage.getItem("lacres.session");
      const last = Number(sessionStorage.getItem("lacres.activity") || 0);
      if (token && Date.now() - last < IDLE_TIMEOUT) {
        try {
          const actor = await request("/auth/me");
          if (active && token === sessionStorage.getItem("lacres.session")) {
            setUser(actor);
            lastActivity.current = last;
          }
        } catch {
          if (active && token === sessionStorage.getItem("lacres.session")) clearSession();
        }
      } else if (token) {
        try {
          await request("/auth/logout", { method: "POST" });
        } catch {
          /* Local sign-out still completes if the API is unavailable. */
        }
        if (active && token === sessionStorage.getItem("lacres.session")) clearSession();
      }
      if (active) setReady(true);
    };
    void restore();
    void refreshUsers();
    const update = () => void refreshUsers(true);
    window.addEventListener("lacres:users", update);
    const expired = () => {
      clearSession();
      toast.info("Sua sessão terminou. Entre novamente para continuar.");
      void nav({ to: "/", replace: true });
    };
    window.addEventListener("lacres:session-expired", expired);
    return () => {
      active = false;
      window.removeEventListener("lacres:users", update);
      window.removeEventListener("lacres:session-expired", expired);
    };
  }, [clearSession, refreshUsers, nav]);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let expiring = false;
    const expire = () => {
      if (expiring) return;
      expiring = true;
      toast.info("Sessão encerrada após 15 minutos sem atividade.");
      void logout();
    };
    const activity = () => {
      const now = Date.now();
      if (now - lastActivity.current >= IDLE_TIMEOUT) {
        expire();
        return;
      }
      lastActivity.current = now;
      sessionStorage.setItem("lacres.activity", String(now));
      if (now - lastHeartbeat.current >= 30000) {
        lastHeartbeat.current = now;
        void request("/auth/activity", { method: "POST" }).catch(() => {});
      }
    };
    const check = () => {
      if (Date.now() - lastActivity.current >= IDLE_TIMEOUT) expire();
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"];
    for (const event of events) window.addEventListener(event, activity, { passive: true });
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 1000);
    return () => {
      clearInterval(timer);
      for (const event of events) window.removeEventListener(event, activity);
      document.removeEventListener("visibilitychange", check);
    };
  }, [userId, logout]);
  const openLogin = useCallback(
    (destination = "/") => {
      target.current = destination;
      setLoginOpen(true);
      void refreshUsers();
    },
    [refreshUsers],
  );
  const closeLogin = () => {
    setLoginOpen(false);
    if (!user) void nav({ to: "/", replace: true });
  };
  const login = async (username: string, password: string) => {
    const data = await request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    const previous = sessionStorage.getItem("lacres.session");
    clearOrderCache();
    if (previous)
      void request("/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${previous}` },
        signal: AbortSignal.timeout(5000),
      }).catch(() => {});
    sessionStorage.setItem("lacres.session", data.token);
    sessionStorage.removeItem("lacres.master");
    lastActivity.current = Date.now();
    lastHeartbeat.current = lastActivity.current;
    sessionStorage.setItem("lacres.activity", String(lastActivity.current));
    setUser(data.user);
    setLoginOpen(false);
    await nav({ href: target.current });
  };
  return (
    <ProfileContext.Provider
      value={{
        user,
        users,
        ready,
        error,
        loginOpen,
        openLogin,
        closeLogin,
        login,
        logout,
        refreshUsers,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}
export function useProfile() {
  const ctx = useContext(ProfileContext);
  return {
    ...ctx,
    profile: ctx.user?.profile || "consulta",
    userName: ctx.user?.name || "",
    userRE: ctx.user?.username || "",
  };
}
export function useActor() {
  const { profile, userName } = useProfile();
  return { profile, name: userName };
}
