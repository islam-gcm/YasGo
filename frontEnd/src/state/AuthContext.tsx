import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api, ApiError, tokenStore } from "../lib/api";
import type { Account } from "../types";

type Credentials = { email: string; password: string };
type Registration = Credentials & {
  fullName: string;
  phone: string;
  accountType: "user" | "driver";
};

interface AuthValue {
  account: Account | null;
  loading: boolean;
  login: (payload: Credentials) => Promise<Account>;
  register: (payload: Registration) => Promise<Account>;
  logout: () => Promise<void>;
  refreshAccount: () => Promise<Account | null>;
  updateAccount: (account: Account) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAccount = useCallback(async () => {
    try {
      const response = await api.get<{ account: Account }>("/auth/me");
      setAccount(response.data.account);
      return response.data.account;
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401))
        console.warn("Unable to restore session", error);
      tokenStore.set(null);
      setAccount(null);
      return null;
    }
  }, []);

  useEffect(() => {
    refreshAccount().finally(() => setLoading(false));
    const expire = () => setAccount(null);
    window.addEventListener("yasgo:session-expired", expire);
    return () => window.removeEventListener("yasgo:session-expired", expire);
  }, [refreshAccount]);

  const login = useCallback(async (payload: Credentials) => {
    const response = await api.post<{ accessToken: string; account: Account }>(
      "/auth/login",
      payload,
      false,
    );
    tokenStore.set(response.data.accessToken);
    setAccount(response.data.account);
    return response.data.account;
  }, []);

  const register = useCallback(
    async (payload: Registration) => {
      await api.post<{ account: Account }>("/auth/register", payload, false);
      return login({ email: payload.email, password: payload.password });
    },
    [login],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      tokenStore.set(null);
      setAccount(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      account,
      loading,
      login,
      register,
      logout,
      refreshAccount,
      updateAccount: setAccount,
    }),
    [account, loading, login, register, logout, refreshAccount],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
