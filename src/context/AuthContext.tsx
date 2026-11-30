"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { useRouter } from "next/navigation";

type User = {
  id: string;
  email: string;
  level?: string;
  goal?: string;
  hasCompletedOnboarding: boolean;
};

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  register: (data: {
    email: string;
    password: string;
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
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem("token");
    const userData = localStorage.getItem("user");

    if (token && userData) {
      try {
        const parsedUser = JSON.parse(userData);

        setUser({
          id: parsedUser.id,
          email: parsedUser.email,
          level: parsedUser.level,
          goal: parsedUser.goal,
          hasCompletedOnboarding:
            parsedUser.hasCompletedOnboarding ?? false,
        });
      } catch {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
      }
    }

    if (token) {
      fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
        .then(async res => {
          if (res.status === 401) {
            localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null);
          } else if (res.ok) {
            const data = await res.json(); setUser(data.user); localStorage.setItem('user', JSON.stringify(data.user));
          }
        })
        .catch(() => { /* API pages display network errors; keep the existing session for retry. */ })
        .finally(() => setIsLoading(false));
    } else setIsLoading(false);
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) return false;

      const userToStore: User = {
        id: data.user.id,
        email: data.user.email,
        level: data.user.level,
        goal: data.user.goal,
        hasCompletedOnboarding: data.user.hasCompletedOnboarding ?? false,
      };

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(userToStore));

      setUser(userToStore);

      router.push("/dashboard");
      return true;
    } catch {
      return false;
    }
  };

  const register = async (data: {
    email: string;
    password: string;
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
    setUser(nextUser);
    localStorage.setItem('user', JSON.stringify(nextUser));
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, register, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
