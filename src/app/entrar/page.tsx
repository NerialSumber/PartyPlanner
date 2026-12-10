"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/session-provider";
import { Button, Card, TextField } from "@/components/ui";

type Modo = "criar" | "entrar";

export default function EntrarPage() {
  const router = useRouter();
  const { user, refresh } = useSession();
  const [modo, setModo] = useState<Modo>("criar");
  const [apelido, setApelido] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  function trocarModo(proximo: Modo) {
    setModo(proximo);
    setErro("");
    setSenha("");
    setConfirmar("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErro("");

    if (modo === "criar") {
      if (apelido.trim().length < 2) {
        setErro("O apelido precisa ter entre 2 e 32 caracteres.");
        return;
      }
      if (senha.length < 4) {
        setErro("A senha precisa ter pelo menos 4 caracteres.");
        return;
      }
      if (senha !== confirmar) {
        setErro("As senhas não conferem.");
        return;
      }
    }

    setEnviando(true);
    try {
      const res = await fetch(
        modo === "criar" ? "/api/auth/register" : "/api/auth/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ apelido, senha }),
        },
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setErro(
          data?.error ??
            (modo === "criar"
              ? "Não foi possível criar o apelido."
              : "Não foi possível entrar."),
        );
        return;
      }
      await refresh();
      router.push("/");
    } catch {
      setErro(
        modo === "criar"
          ? "Não foi possível criar o apelido."
          : "Não foi possível entrar.",
      );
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
          <h1 className="text-2xl font-bold text-gray-900">
            {modo === "criar" ? "Criar apelido" : "Entrar"}
          </h1>
          <p className="text-sm text-gray-600">
            {modo === "criar"
              ? "Escolha um apelido e uma senha. Não há e-mail."
              : "Use o apelido e a senha que você criou."}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={modo === "criar" ? "primary" : "secondary"}
            onClick={() => trocarModo("criar")}
          >
            Criar apelido
          </Button>
          <Button
            type="button"
            variant={modo === "entrar" ? "primary" : "secondary"}
            onClick={() => trocarModo("entrar")}
          >
            Entrar
          </Button>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            <TextField
              label="Apelido"
              value={apelido}
              onChange={(event) => setApelido(event.target.value)}
              autoComplete="username"
              maxLength={32}
            />
            <TextField
              label="Senha"
              type="password"
              value={senha}
              onChange={(event) => setSenha(event.target.value)}
              autoComplete={
                modo === "criar" ? "new-password" : "current-password"
              }
            />
            {modo === "criar" && (
              <TextField
                label="Confirmar senha"
                type="password"
                value={confirmar}
                onChange={(event) => setConfirmar(event.target.value)}
                autoComplete="new-password"
              />
            )}
            {erro && <p className="text-sm text-red-600">{erro}</p>}
            <Button type="submit" isLoading={enviando} className="w-full">
              {modo === "criar" ? "Criar e entrar" : "Entrar"}
            </Button>
          </form>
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
