"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext } from "react";

export type SessionUser = {
  id: string;
  apelido: string;
};

type SessionValue = {
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

async function fetchSession(): Promise<SessionUser | null> {
  const res = await fetch("/api/auth/me", { cache: "no-store" });
  if (!res.ok) return null;
  const data = (await res.json()) as { user: SessionUser | null };
  return data.user;
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["sessao"],
    queryFn: fetchSession,
  });

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["sessao"] });
  }, [queryClient]);

  return (
    <SessionContext.Provider
      value={{
        user: query.data ?? null,
        loading: query.isPending,
        refresh,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useSession precisa do SessionProvider");
  }
  return value;
}
