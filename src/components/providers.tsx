"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { ToastContainer } from "react-toastify";
import { AppHeader } from "@/components/app-header";
import { SessionProvider } from "@/components/session-provider";
import { makeQueryClient } from "@/lib/query-client";
import "react-toastify/dist/ReactToastify.css";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => makeQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <AppHeader />
        {children}
        <ToastContainer position="top-right" autoClose={3000} theme="light" />
      </SessionProvider>
    </QueryClientProvider>
  );
}
