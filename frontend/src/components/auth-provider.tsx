"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, clearAuthTokens, getAccessToken, setAuthTokens } from "@/lib/api-client";
import { TokenResponseSchema, UserSchema, type User } from "@/lib/schemas/auth";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async (): Promise<User | null> => {
      if (!getAccessToken()) {
        return null;
      }
      return apiFetch("/api/v1/auth/me", UserSchema);
    },
    retry: false,
  });

  const login = React.useCallback(
    async (email: string, password: string) => {
      const tokens = await apiFetch("/api/v1/auth/login", TokenResponseSchema, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setAuthTokens(tokens.access_token, tokens.refresh_token);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    },
    [queryClient]
  );

  const register = React.useCallback(
    async (fullName: string, email: string, password: string) => {
      await apiFetch("/api/v1/auth/register", UserSchema, {
        method: "POST",
        body: JSON.stringify({ full_name: fullName, email, password }),
      });
      await login(email, password);
    },
    [login]
  );

  const logout = React.useCallback(() => {
    clearAuthTokens();
    queryClient.setQueryData(["auth", "me"], null);
    queryClient.clear();
  }, [queryClient]);

  const value: AuthContextValue = {
    user: meQuery.data ?? null,
    isLoading: meQuery.isLoading,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
