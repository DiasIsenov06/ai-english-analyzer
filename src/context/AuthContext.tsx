"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";

type User = {
  id: string;
  email: string;
  displayName?: string;
  role: 'user' | 'admin';
  level?: string;
  goal?: string;
  hasCompletedOnboarding: boolean;
};

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  loginError: string;
  login: (email: string, password: string) => Promise<boolean>;
  register: (data: {
    email: string;
    password: string;
    displayName: string;
    level?: string;
    goal?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  updateUser: (user: User) => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loginError, setLoginError] = useState('');
  const router = useRouter();
  const pathname = usePathname();
  const redirectAdmin = user?.role === 'admin' && pathname !== '/admin' && !pathname.startsWith('/admin/') && pathname !== '/privacy';

  useEffect(() => {
    if (!isLoading && redirectAdmin) router.replace('/admin');
  }, [isLoading, redirectAdmin, router]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    // Cached account data is not an authorization decision. Wait for the
    // current server role before mounting anything that can join a league,
    // check in, or load a learner profile.
    if (token) {
      fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
        .then(async res => {
          if (res.status === 401 || res.status === 403) {
            const data = await res.json().catch(() => ({}));
            setLoginError(data.error || 'Аккаунтқа қайта кіріңіз.');
            localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null);
          } else if (res.ok) {
            const data = await res.json(); setUser(data.user); localStorage.setItem('user', JSON.stringify(data.user));
          } else {
            setLoginError('Аккаунтты тексеру уақытша қолжетімсіз. Қайта кіріп көріңіз.');
          }
        })
        .catch(() => { setLoginError('Сервермен байланыс жоқ. Қайта кіріп көріңіз.'); })
        .finally(() => setIsLoading(false));
    } else setIsLoading(false);
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    setLoginError('');
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) { setLoginError(data.error || 'Email немесе құпиясөз қате.'); return false; }

      const userToStore: User = {
        id: data.user.id,
        email: data.user.email,
        displayName: data.user.displayName,
        role: data.user.role === 'admin' ? 'admin' : 'user',
        level: data.user.level,
        goal: data.user.goal,
        hasCompletedOnboarding: data.user.hasCompletedOnboarding ?? false,
      };

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(userToStore));

      setUser(userToStore);

      router.push(userToStore.role === 'admin' ? '/admin' : '/dashboard');
      return true;
    } catch {
      setLoginError('Сервермен байланыс жоқ. Қайта байқап көріңіз.');
      return false;
    }
  };

  const register = async (data: {
    email: string;
    password: string;
    displayName: string;
    level?: string;
    goal?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const json = await res.json();

      if (!res.ok) {
        return { ok: false, error: json.error || "Тіркелу мүмкін болмады." };
      }

      const userToStore: User = {
        id: json.user.id,
        email: json.user.email,
        displayName: json.user.displayName,
        role: json.user.role === 'admin' ? 'admin' : 'user',
        level: json.user.level,
        goal: json.user.goal,
        hasCompletedOnboarding: json.user.hasCompletedOnboarding ?? false,
      };

      localStorage.setItem("token", json.token);
      localStorage.setItem("user", JSON.stringify(userToStore));

      setUser(userToStore);

      router.push("/welcome");
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: "Сервермен байланыс жоқ. Интернетті тексеріңіз.",
      };
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    router.push("/login");
  };

  const updateUser = (nextUser: User) => {
    // Learning responses update level/onboarding and may omit profile-only fields.
    // Retain the same session's server-verified role instead of losing admin navigation.
    setUser(current => {
      const sameAccount = current?.id === nextUser.id;
      const updated = { ...nextUser, role: nextUser.role ?? (sameAccount ? current.role : 'user'), displayName: nextUser.displayName ?? (sameAccount ? current.displayName : undefined) };
      localStorage.setItem('user', JSON.stringify(updated));
      return updated;
    });
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, loginError, login, register, logout, updateUser }}
    >
      {isLoading || redirectAdmin
        ? <div className="loading-panel" role="status"><div className="loader" />Аккаунт жүктелуде…</div>
        : children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
