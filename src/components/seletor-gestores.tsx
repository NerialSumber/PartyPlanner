"use client";

import { useEffect, useState } from "react";
import type { RefObject } from "react";
import { Button } from "@/components/ui";
import type { PerfilResumo } from "@/lib/evento-api";

function normalizar(valor: string) {
  return valor.trim().toLocaleLowerCase("pt-BR");
}

export function SeletorGestores({
  perfis,
  jaEscolhidos = [],
  selecionados,
  onChange,
  fixos,
  rotuloFixo,
  carregando = false,
  erro = false,
  bloqueioRef,
}: {
  perfis: PerfilResumo[];
  jaEscolhidos?: PerfilResumo[];
  selecionados: string[];
  onChange: (ids: string[]) => void;
  fixos: string[];
  rotuloFixo: string;
  carregando?: boolean;
  erro?: boolean;
  bloqueioRef?: RefObject<string | null>;
}) {
  const [busca, setBusca] = useState("");
  const termo = normalizar(busca);
  const marcadosIds = new Set([...fixos, ...selecionados]);

  const porId = new Map<string, PerfilResumo>();
  for (const perfil of jaEscolhidos) porId.set(perfil.id, perfil);
  for (const perfil of perfis) porId.set(perfil.id, perfil);

  const marcados = [...marcadosIds]
    .map((id) => porId.get(id))
    .filter((perfil): perfil is PerfilResumo => Boolean(perfil))
    .sort((a, b) => {
      const fixoA = fixos.includes(a.id) ? 0 : 1;
      const fixoB = fixos.includes(b.id) ? 0 : 1;
      if (fixoA !== fixoB) return fixoA - fixoB;
      return a.apelido.localeCompare(b.apelido, "pt-BR");
    });

  const disponiveis = perfis
    .filter((perfil) => {
      if (marcadosIds.has(perfil.id)) return false;
      if (!termo) return true;
      return normalizar(perfil.apelido).includes(termo);
    })
    .sort((a, b) => a.apelido.localeCompare(b.apelido, "pt-BR"));

  const existeCadastro = perfis.some((perfil) =>
    normalizar(perfil.apelido).includes(termo),
  );
  const jaGerencia = perfis.some(
    (perfil) =>
      normalizar(perfil.apelido) === termo && marcadosIds.has(perfil.id),
  );

  let aviso: { tipo: "erro" | "info"; texto: string } | null = null;
  if (!carregando && !erro && termo && disponiveis.length === 0) {
    if (!existeCadastro) {
      aviso = {
        tipo: "erro",
        texto:
          "Esse apelido não está cadastrado. A pessoa precisa criar o apelido no site antes.",
      };
    } else if (jaGerencia) {
      aviso = {
        tipo: "info",
        texto: "Esse apelido já pode gerenciar o evento.",
      };
    }
  }

  const bloqueio = aviso?.tipo === "erro" ? aviso.texto : null;
  useEffect(() => {
    if (!bloqueioRef) return;
    bloqueioRef.current = bloqueio;
    return () => {
      bloqueioRef.current = null;
    };
  }, [bloqueio, bloqueioRef]);

  function alternar(id: string, marcado: boolean) {
    if (fixos.includes(id)) return;
    if (marcado) {
      if (selecionados.includes(id)) return;
      onChange([...selecionados, id]);
      return;
    }
    onChange(selecionados.filter((atual) => atual !== id));
  }

  function adicionarPeloTexto() {
    if (!termo || carregando) return;
    const exato = perfis.find((perfil) => normalizar(perfil.apelido) === termo);
    if (!exato || marcadosIds.has(exato.id)) return;
    onChange([...selecionados, exato.id]);
    setBusca("");
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-gray-700">
        Quem pode gerenciar
      </legend>
      <div className="rounded-lg border border-gray-200">
        <div className="flex items-center gap-2 border-b border-gray-100 p-3">
          <input
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              adicionarPeloTexto();
            }}
            placeholder="Buscar apelido cadastrado"
            aria-label="Buscar apelido cadastrado"
            aria-invalid={aviso?.tipo === "erro"}
            autoComplete="off"
            spellCheck={false}
            className={`min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:outline-none ${
              aviso?.tipo === "erro"
                ? "border-red-500 focus:border-red-500 focus:ring-red-200"
                : "border-gray-300 focus:border-indigo-500 focus:ring-indigo-200"
            }`}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="shrink-0"
            onClick={adicionarPeloTexto}
            disabled={!termo || carregando}
          >
            Adicionar
          </Button>
        </div>
        {(carregando || erro || aviso) && (
          <div className="space-y-1 border-b border-gray-100 px-3 py-2">
            {carregando && (
              <p className="text-sm text-gray-500">Carregando apelidos...</p>
            )}
            {erro && (
              <p className="text-xs text-red-600" role="alert">
                Não foi possível carregar os apelidos cadastrados.
              </p>
            )}
            {aviso && (
              <p
                className={`text-xs ${
                  aviso.tipo === "erro" ? "text-red-600" : "text-gray-500"
                }`}
                role={aviso.tipo === "erro" ? "alert" : "status"}
              >
                {aviso.texto}
              </p>
            )}
          </div>
        )}
        <div className="max-h-64 space-y-2 overflow-y-auto p-3">
          {[...marcados, ...disponiveis].map((perfil) => {
            const fixo = fixos.includes(perfil.id);
            const marcado = marcadosIds.has(perfil.id);
            return (
              <label
                key={perfil.id}
                className="flex items-center gap-2 text-sm text-gray-800"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-gray-300 text-indigo-600"
                  checked={marcado}
                  disabled={fixo}
                  title={
                    fixo ? "Este apelido não pode ser removido." : undefined
                  }
                  onChange={(event) =>
                    alternar(perfil.id, event.target.checked)
                  }
                />
                <span>
                  {perfil.apelido}
                  {fixo ? ` (${rotuloFixo})` : ""}
                </span>
              </label>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-gray-500">
        Só esses apelidos conseguem alterar cardápio, estadia, compras, caronas
        e o próprio evento.
      </p>
    </fieldset>
  );
}
