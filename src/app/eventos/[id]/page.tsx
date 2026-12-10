"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { AlteradoPor } from "@/components/alterado-por";
import { AvisoSomenteLeitura } from "@/components/aviso-somente-leitura";
import { useEvento } from "@/components/evento-provider";
import {
  diasParaEdicao,
  SeletorDias,
  type DiaEdicao,
} from "@/components/seletor-dias";
import { SeletorGestores } from "@/components/seletor-gestores";
import { Button, Card, TextField } from "@/components/ui";
import type { PerfilResumo } from "@/lib/evento-api";
import { resumirDias } from "@/lib/datas";

const AREAS = [
  {
    title: "Cardápio",
    description:
      "Planeje as refeições de cada data do evento com os ingredientes.",
    href: "cardapio",
    icon: "🍽️",
    accentColor: "bg-orange-50 text-orange-600",
  },
  {
    title: "Estadia",
    description:
      "Controle quem participa em cada dia, horários e quem vai dormir.",
    href: "estadia",
    icon: "🏠",
    accentColor: "bg-blue-50 text-blue-600",
  },
  {
    title: "Lista de compras",
    description:
      "Cadastre o que comprar, acompanhe o carrinho e o total que ainda falta.",
    href: "compras",
    icon: "🛒",
    accentColor: "bg-emerald-50 text-emerald-600",
  },
  {
    title: "Caronas",
    description:
      "Organize carros, vagas disponíveis, horários e passageiros por dia.",
    href: "caronas",
    icon: "🚗",
    accentColor: "bg-purple-50 text-purple-600",
  },
  {
    title: "Financeiro",
    description:
      "Veja a estadia, a lista de compras e os gastos adicionais de cada pessoa.",
    href: "financeiro",
    icon: "💰",
    accentColor: "bg-indigo-50 text-indigo-600",
  },
];

async function fetchPerfis(): Promise<PerfilResumo[]> {
  const res = await fetch("/api/usuarios", { cache: "no-store" });
  if (!res.ok) throw new Error("Falha ao carregar os apelidos.");
  return res.json();
}

function FormularioEvento({
  evento,
  eventoId,
  perfis,
  carregandoPerfis,
  erroPerfis,
}: {
  evento: NonNullable<ReturnType<typeof useEvento>["evento"]>;
  eventoId: string;
  perfis: PerfilResumo[];
  carregandoPerfis: boolean;
  erroPerfis: boolean;
}) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState(evento.nome);
  const [gestorIds, setGestorIds] = useState(
    evento.gestores.map((gestor) => gestor.id),
  );
  const [dias, setDias] = useState<DiaEdicao[]>(
    diasParaEdicao(evento.dias ?? []),
  );
  const [erroNome, setErroNome] = useState("");
  const [erroDias, setErroDias] = useState("");
  const bloqueioGestor = useRef<string | null>(null);

  const salvar = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/eventos/${eventoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome,
          gestorIds,
          dias: dias.map(({ de, data }) => ({ de, data })),
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? "Não foi possível salvar o evento.");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evento", eventoId] });
      queryClient.invalidateQueries({ queryKey: ["eventos"] });
      toast.success("Evento atualizado.");
    },
    onError: (error) => {
      setDias(diasParaEdicao(evento.dias ?? []));
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o evento.",
      );
    },
  });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const datas = dias.map((dia) => dia.data);
    let erro = "";
    if (!nome.trim()) {
      setErroNome("Informe o nome do evento.");
    } else {
      setErroNome("");
    }
    if (datas.length === 0 || datas.some((data) => !data)) {
      erro = "Informe todas as datas.";
    } else if (new Set(datas).size !== datas.length) {
      erro = "Não repita a mesma data.";
    }
    setErroDias(erro);
    if (!nome.trim() || erro || bloqueioGestor.current) return;
    salvar.mutate();
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="space-y-4">
        <h2 className="text-base font-semibold text-gray-900">
          Dados do evento
        </h2>
        <TextField
          label="Nome do evento"
          value={nome}
          error={erroNome}
          onChange={(event) => setNome(event.target.value)}
        />
        <div className="space-y-1">
          <SeletorDias dias={dias} onChange={setDias} />
          {erroDias && <p className="text-xs text-red-600">{erroDias}</p>}
        </div>
        <SeletorGestores
          perfis={perfis}
          jaEscolhidos={evento.gestores}
          selecionados={gestorIds}
          onChange={setGestorIds}
          fixos={[evento.criadoPor.id]}
          rotuloFixo="criou o evento"
          carregando={carregandoPerfis}
          erro={erroPerfis}
          bloqueioRef={bloqueioGestor}
        />
        <div className="flex justify-end">
          <Button type="submit" isLoading={salvar.isPending}>
            Salvar alterações
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function EventoPage() {
  const { eventoId, evento, carregando, podeGerenciar } = useEvento();

  const {
    data: perfis = [],
    isFetching: buscandoPerfis,
    isError: erroPerfis,
  } = useQuery({
    queryKey: ["usuarios"],
    queryFn: fetchPerfis,
    enabled: podeGerenciar,
  });

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            ← Voltar para os eventos
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
            {carregando ? "Carregando evento..." : (evento?.nome ?? "Evento")}
          </h1>
          {evento && (
            <div className="space-y-1">
              <p className="text-sm text-gray-600">
                {resumirDias(evento.dias ?? [])}
              </p>
              <p className="text-sm text-gray-600">
                Pode gerenciar:{" "}
                <span className="font-medium text-gray-800">
                  {evento.gestores.map((gestor) => gestor.apelido).join(", ")}
                </span>
              </p>
              <AlteradoPor apelido={evento.alteradoPor} />
            </div>
          )}
        </div>

        <AvisoSomenteLeitura />

        {podeGerenciar && evento && (
          <FormularioEvento
            key={evento.updatedAt}
            evento={evento}
            eventoId={eventoId}
            perfis={perfis}
            carregandoPerfis={buscandoPerfis && perfis.length === 0}
            erroPerfis={erroPerfis}
          />
        )}

        <section
          aria-label="Áreas do evento"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {AREAS.map((area) => (
            <Link
              key={area.href}
              href={`/eventos/${eventoId}/${area.href}`}
              className="group block focus:outline-none"
            >
              <Card className="flex h-full flex-col justify-between group-hover:border-indigo-400 group-hover:shadow-md">
                <div className="space-y-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${area.accentColor}`}
                  >
                    {area.icon}
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-gray-900 group-hover:text-indigo-600">
                      {area.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-gray-600">
                      {area.description}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4 text-xs font-medium text-indigo-600">
                  <span>Acessar</span>
                  <span aria-hidden="true">→</span>
                </div>
              </Card>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}
