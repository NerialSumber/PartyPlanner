"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/session-provider";
import { Button, Card, TextField } from "@/components/ui";

const EXEMPLOS = [
  { apelido: "Ana", senha: "ana123" },
  { apelido: "Bruno", senha: "bruno123" },
  { apelido: "Carla", senha: "carla123" },
];

export default function EntrarPage() {
  const router = useRouter();
  const { user, refresh } = useSession();
  const [apelido, setApelido] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apelido, senha }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setErro(data?.error ?? "Não foi possível entrar.");
        return;
      }
      await refresh();
      router.push("/");
    } catch {
      setErro("Não foi possível entrar.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-md space-y-6">
        <div className="space-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            ← Voltar para os eventos
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Entrar</h1>
          <p className="text-sm text-gray-600">
            Use seu apelido e senha. Não há e-mail nem recuperação de senha.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <TextField
              label="Apelido"
              value={apelido}
              onChange={(event) => setApelido(event.target.value)}
              autoComplete="username"
            />
            <TextField
              label="Senha"
              type="password"
              value={senha}
              onChange={(event) => setSenha(event.target.value)}
              autoComplete="current-password"
            />
            {erro && <p className="text-sm text-red-600">{erro}</p>}
            <Button type="submit" isLoading={enviando} className="w-full">
              Entrar
            </Button>
          </form>
        </Card>

        <Card className="space-y-2">
          <p className="text-sm font-medium text-gray-900">
            Apelidos para experimentar
          </p>
          <ul className="space-y-1 text-sm text-gray-600">
            {EXEMPLOS.map((conta) => (
              <li key={conta.apelido}>
                <strong className="text-gray-800">{conta.apelido}</strong> —
                senha {conta.senha}
              </li>
            ))}
          </ul>
        </Card>

        {user && (
          <p className="text-sm text-gray-600">
            Você já entrou como <strong>{user.apelido}</strong>.
          </p>
        )}
      </div>
    </main>
  );
}
