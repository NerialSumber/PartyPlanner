"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useSession } from "@/components/session-provider";

export function AppHeader() {
  const router = useRouter();
  const { user, loading, refresh } = useSession();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await refresh();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="text-sm font-semibold text-gray-900">
          Confra
        </Link>
        {loading ? (
          <span className="text-xs text-gray-400">...</span>
        ) : user ? (
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-600">
              Olá, <strong className="text-gray-900">{user.apelido}</strong>
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleLogout}
            >
              Sair
            </Button>
          </div>
        ) : (
          <Link href="/entrar">
            <Button type="button" size="sm">
              Entrar
            </Button>
          </Link>
        )}
      </div>
    </header>
  );
}
