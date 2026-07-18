import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Profile } from "@/types/domain";

interface Ctx {
  profile: Profile;
  userName: string;
  userRE: string;
  setProfile: (p: Profile) => void;
  setUser: (name: string, re: string) => void;
}

const DEFAULT: Ctx = {
  profile: "operador",
  userName: "Mauricio",
  userRE: "123456",
  setProfile: () => {},
  setUser: () => {},
};

const ProfileContext = createContext<Ctx>(DEFAULT);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfileState] = useState<Profile>("operador");
  const [userName, setUserName] = useState("Mauricio");
  const [userRE, setUserRE] = useState("123456");

  useEffect(() => {
    const p = localStorage.getItem("seals.profile") as Profile | null;
    const n = localStorage.getItem("seals.userName");
    const r = localStorage.getItem("seals.userRE");
    if (p) setProfileState(p);
    if (n) setUserName(n);
    if (r) setUserRE(r);
  }, []);

  const setProfile = (p: Profile) => {
    setProfileState(p);
    localStorage.setItem("seals.profile", p);
  };
  const setUser = (name: string, re: string) => {
    setUserName(name);
    setUserRE(re);
    localStorage.setItem("seals.userName", name);
    localStorage.setItem("seals.userRE", re);
  };

  return (
    <ProfileContext.Provider value={{ profile, userName, userRE, setProfile, setUser }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  return useContext(ProfileContext);
}

export function useActor() {
  const { profile, userName } = useProfile();
  return { name: userName, profile };
}
