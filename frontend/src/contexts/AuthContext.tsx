import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  clearStoredSession,
  getMeApi,
  getStoredToken,
  loginApi,
  onAuthFailure,
  setStoredSession,
} from "@/lib/api";
import type { Role, UserOut } from "@/types/api";

interface AuthContextValue {
  user: UserOut | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  accessHoursError: string | null;
  clearAccessHoursError: () => void;
  login: (username: string, password: string) => Promise<{ role: Role; user: UserOut }>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserOut | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()));
  const [accessHoursError, setAccessHoursError] = useState<string | null>(null);

  const clearAccessHoursError = useCallback(() => {
    setAccessHoursError(null);
  }, []);

  const logout = useCallback(() => {
    clearStoredSession();
    setUser(null);
    setAccessHoursError(null);
    queryClient.clear();
  }, [queryClient]);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const me = await getMeApi();
      setUser(me);
      setStoredSession(token, me.role);
      setAccessHoursError(null);
    } catch {
      // 401 handled by interceptor; 403 access_hours handled by interceptor event
      if (!getStoredToken()) {
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    return onAuthFailure((reason, detail) => {
      if (reason === "unauthorized") {
        setUser(null);
        setIsLoading(false);
        queryClient.clear();
      } else if (reason === "access_hours") {
        setAccessHoursError(detail);
      }
    });
  }, [queryClient]);

  const login = useCallback(
    async (username: string, password: string) => {
      setAccessHoursError(null);
      const tokenRes = await loginApi(username, password);
      setStoredSession(tokenRes.access_token, tokenRes.role);
      const me = await getMeApi();
      setUser(me);
      queryClient.clear();
      return { role: tokenRes.role, user: me };
    },
    [queryClient]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      accessHoursError,
      clearAccessHoursError,
      login,
      logout,
      refreshUser,
    }),
    [user, isLoading, accessHoursError, clearAccessHoursError, login, logout, refreshUser]
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = use(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus dipakai di dalam AuthProvider");
  }
  return ctx;
}
