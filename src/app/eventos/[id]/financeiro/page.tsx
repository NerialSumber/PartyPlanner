"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { z } from "zod";
import { AlteradoPor } from "@/components/alterado-por";
import { AvisoSomenteLeitura } from "@/components/aviso-somente-leitura";
import { useEvento } from "@/components/evento-provider";
import { Button, Card, Modal, Tabs, TextField } from "@/components/ui";
import { formatarDia } from "@/lib/datas";
import {
  centavosSemDono,
  cotasDoItem,
  reaisDeCentavos,
  resumoPorPessoa,
  type ItemDivisivel,
} from "@/lib/divisao";
import { eventoApi } from "@/lib/evento-api";

type AbaFinanceiro = "ESTADIA" | "MERCADO" | "ESPETO" | "ETC";
type CategoriaItem = "MERCADO" | "ESPETO" | "ETC";
type StatusItem = "COMPRAR" | "COMPRADO" | "BUSCANDO" | "NO_CARRINHO";
interface PessoaDTO {
  id: string;
  nome: string;
  diaChegada: string;
  horarioChegada: string;
  diaSaida: string;
  horarioSaida: string;
  dormir: boolean;
  valorPago: number;
  valorAPagar: number;
  alteradoPor?: string | null;
}

interface ItemFinanceiroDTO {
  id: string;
  nome: string;
  quantidade: number;
  preco: number;
  status: StatusItem;
  categoria: CategoriaItem;
  divididoPor?: { id: string; nome: string }[];
  divididoPorIds?: string[];
  alteradoPor?: string | null;
}

const ABAS_FINANCEIRO = [
  { value: "ESTADIA" as const, label: "Estadia" },
  { value: "MERCADO" as const, label: "Mercado" },
  { value: "ESPETO" as const, label: "Espeto" },
  { value: "ETC" as const, label: "Etc" },
];

const itemFinanceiroSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do item."),
  quantidade: z.coerce
    .number()
    .positive("A quantidade deve ser maior que zero."),
  preco: z.coerce.number().min(0, "O preço não pode ser negativo."),
});

type ItemFinanceiroFormValues = z.infer<typeof itemFinanceiroSchema>;

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function ResumoGastos({
  pessoas,
  itens,
  podeGerenciar,
  dividindo,
  onDividirTudo,
  onAbrirPessoa,
}: {
  pessoas: PessoaDTO[];
  itens: ItemDivisivel[];
  podeGerenciar: boolean;
  dividindo: boolean;
  onDividirTudo: () => void;
  onAbrirPessoa: (pessoa: PessoaDTO) => void;
}) {
  const resumos = resumoPorPessoa(pessoas, itens);
  const semDono = reaisDeCentavos(centavosSemDono(itens));

  return (
    <section aria-label="Quanto cada pessoa vai gastar" className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Quanto cada um vai gastar
          </h2>
          <p className="text-sm text-gray-600">
            A estadia entra no valor a pagar de cada pessoa. Os itens entram na
            parte de quem foi marcado.
          </p>
        </div>
        {podeGerenciar && (
          <Button
            type="button"
            variant="secondary"
            onClick={onDividirTudo}
            isLoading={dividindo}
            disabled={pessoas.length === 0 || itens.length === 0}
          >
            Dividir todos os itens
          </Button>
        )}
      </div>

      {semDono > 0 && (
        <p className="text-sm text-amber-800">
          Ainda há {formatCurrency(semDono)} sem dono. Divida entre todo mundo ou
          marque quem paga sozinho em cada item.
        </p>
      )}

      {pessoas.length === 0 ? (
        <Card className="py-6 text-center text-sm text-gray-600">
          Cadastre as pessoas na estadia para calcular quanto cada uma gasta.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resumos.map((resumo) => {
            const pessoa = pessoas.find((item) => item.id === resumo.pessoaId);
            if (!pessoa) return null;
            return (
              <Card
                key={resumo.pessoaId}
                onClick={() => onAbrirPessoa(pessoa)}
                className="space-y-2"
              >
                <h3 className="text-base font-semibold text-gray-900">
                  {resumo.nome}
                </h3>
                <p className="text-2xl font-bold text-indigo-700">
                  {formatCurrency(reaisDeCentavos(resumo.totalCentavos))}
                </p>
                <p className="text-xs text-gray-600">
                  Estadia {formatCurrency(reaisDeCentavos(resumo.estadiaCentavos))}
                  {" · "}
                  Compras {formatCurrency(reaisDeCentavos(resumo.comprasCentavos))}
                </p>
                <p className="text-xs text-emerald-700">
                  Já pagou na estadia{" "}
                  {formatCurrency(reaisDeCentavos(resumo.pagoCentavos))}
                </p>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

function itemParaDivisao(item: ItemFinanceiroDTO): ItemDivisivel {
  return {
    id: item.id,
    nome: item.nome,
    quantidade: item.quantidade,
    preco: item.preco,
    divididoPorIds: getItemDivisaoIds(item),
    categoria: item.categoria,
    status: item.status,
  };
}

function getItemDivisaoIds(item: ItemFinanceiroDTO): string[] {
  if (item.divididoPorIds && item.divididoPorIds.length > 0) {
    return item.divididoPorIds;
  }
  if (item.divididoPor && item.divididoPor.length > 0) {
    return item.divididoPor.map((p) => p.id);
  }
  return [];
}

async function fetchPessoas(eventoId: string): Promise<PessoaDTO[]> {
  const res = await fetch(eventoApi(eventoId, "/pessoas"), {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Falha ao carregar pessoas.");
  return res.json();
}

async function fetchItens(eventoId: string): Promise<ItemFinanceiroDTO[]> {
  const res = await fetch(eventoApi(eventoId, "/itens"), { cache: "no-store" });
  if (!res.ok) throw new Error("Falha ao carregar itens.");
  return res.json();
}

export default function FinanceiroPage() {
  const queryClient = useQueryClient();
  const { eventoId, podeGerenciar } = useEvento();

  const [activeTab, setActiveTab] = useState<AbaFinanceiro>("ESTADIA");

  // Estadia modal state (consulta de valores)
  const [selectedPessoa, setSelectedPessoa] = useState<PessoaDTO | null>(null);

  const [quemPaga, setQuemPaga] = useState<string[]>([]);

  // Modal de CRUD de item (usado em Mercado, Espeto e Etc)
  const [itemModalCategoria, setItemModalCategoria] =
    useState<CategoriaItem | null>(null);
  const [editingItem, setEditingItem] = useState<ItemFinanceiroDTO | null>(
    null,
  );
  const [itemForm, setItemForm] = useState<ItemFinanceiroFormValues>({
    nome: "",
    quantidade: 1,
    preco: 0,
  });
  const [itemErrors, setItemErrors] = useState<
    Partial<Record<keyof ItemFinanceiroFormValues, string>>
  >({});
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(false);

  const {
    data: pessoas = [],
    isLoading: isLoadingPessoas,
    isError: isErrorPessoas,
  } = useQuery({
    queryKey: ["pessoas", eventoId],
    queryFn: () => fetchPessoas(eventoId),
  });

  const {
    data: itens = [],
    isLoading: isLoadingItens,
    isError: isErrorItens,
  } = useQuery({
    queryKey: ["itens", eventoId],
    queryFn: () => fetchItens(eventoId),
  });

  const createItemMutation = useMutation({
    mutationFn: async ({
      categoria,
      payload,
    }: {
      categoria: CategoriaItem;
      payload: ItemFinanceiroFormValues;
    }) => {
      const res = await fetch(eventoApi(eventoId, "/itens"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          categoria,
          status: "COMPRADO",
          divididoPorIds: quemPaga,
        }),
      });
      if (!res.ok) throw new Error("Erro ao criar item.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      toast.success("Item adicionado e contabilizado!");
      resetItemModal();
    },
    onError: () => {
      toast.error("Não foi possível adicionar o item.");
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: async ({
      id,
      categoria,
      payload,
    }: {
      id: string;
      categoria: CategoriaItem;
      payload: ItemFinanceiroFormValues;
    }) => {
      const res = await fetch(eventoApi(eventoId, `/itens/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          categoria,
          status: "COMPRADO",
          divididoPorIds: quemPaga,
        }),
      });
      if (!res.ok) throw new Error("Erro ao atualizar item.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      toast.success("Item atualizado!");
      resetItemModal();
    },
    onError: () => {
      toast.error("Não foi possível atualizar o item.");
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(eventoApi(eventoId, `/itens/${id}`), {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Erro ao excluir item.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      toast.success("Item excluído!");
      resetItemModal();
    },
    onError: () => {
      toast.error("Não foi possível excluir o item.");
    },
  });

  const dividirTudoMutation = useMutation({
    mutationFn: async () => {
      const ids = pessoas.map((pessoa) => pessoa.id);
      await Promise.all(
        itens.map(async (item) => {
          const res = await fetch(eventoApi(eventoId, `/itens/${item.id}`), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ divididoPorIds: ids }),
          });
          if (!res.ok) throw new Error("Erro ao dividir os itens.");
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      toast.success("Todos os itens foram divididos entre as pessoas.");
    },
    onError: () => {
      toast.error("Não foi possível dividir todos os itens.");
    },
  });

  const isMutatingItem =
    createItemMutation.isPending ||
    updateItemMutation.isPending ||
    deleteItemMutation.isPending ||
    dividirTudoMutation.isPending;

  const itensMercado = useMemo(
    () => itens.filter((i) => i.categoria === "MERCADO"),
    [itens],
  );

  const itensEspeto = useMemo(
    () => itens.filter((i) => i.categoria === "ESPETO"),
    [itens],
  );

  const itensEtc = useMemo(
    () => itens.filter((i) => i.categoria === "ETC"),
    [itens],
  );

  const totalEstadiaPago = useMemo(
    () => pessoas.reduce((acc, p) => acc + Number(p.valorPago || 0), 0),
    [pessoas],
  );

  const totalEstadiaAPagar = useMemo(
    () => pessoas.reduce((acc, p) => acc + Number(p.valorAPagar || 0), 0),
    [pessoas],
  );

  function getTotalCategoria(lista: ItemFinanceiroDTO[]): number {
    return lista.reduce(
      (acc, item) =>
        acc + Number(item.preco || 0) * Number(item.quantidade || 1),
      0,
    );
  }

  function handleOpenCreateItem(categoria: CategoriaItem) {
    setItemModalCategoria(categoria);
    setEditingItem(null);
    setQuemPaga([]);
    setItemForm({ nome: "", quantidade: 1, preco: 0 });
    setItemErrors({});
    setConfirmDeleteItem(false);
  }

  function handleOpenEditItem(
    categoria: CategoriaItem,
    item: ItemFinanceiroDTO,
  ) {
    setItemModalCategoria(categoria);
    setEditingItem(item);
    setItemForm({
      nome: item.nome,
      quantidade: item.quantidade,
      preco: item.preco,
    });
    setQuemPaga(getItemDivisaoIds(item));
    setItemErrors({});
    setConfirmDeleteItem(false);
  }

  function resetItemModal() {
    setItemModalCategoria(null);
    setEditingItem(null);
    setQuemPaga([]);
    setItemErrors({});
    setConfirmDeleteItem(false);
  }

  function handleCloseItemModal() {
    if (isMutatingItem) return;
    resetItemModal();
  }

  function handleSubmitItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemModalCategoria) return;

    const parsed = itemFinanceiroSchema.safeParse(itemForm);
    if (!parsed.success) {
      const fieldErrors: Partial<
        Record<keyof ItemFinanceiroFormValues, string>
      > = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ItemFinanceiroFormValues | undefined;
        if (key && !fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      setItemErrors(fieldErrors);
      toast.warn("Verifique os campos do item antes de salvar.");
      return;
    }

    if (editingItem) {
      updateItemMutation.mutate({
        id: editingItem.id,
        categoria: itemModalCategoria,
        payload: parsed.data,
      });
    } else {
      createItemMutation.mutate({
        categoria: itemModalCategoria,
        payload: parsed.data,
      });
    }
  }

  function handleDeleteItem() {
    if (!editingItem) return;
    if (!confirmDeleteItem) {
      setConfirmDeleteItem(true);
      return;
    }
    deleteItemMutation.mutate(editingItem.id);
  }

  function descreverQuemPaga(item: ItemFinanceiroDTO) {
    const ids = getItemDivisaoIds(item);
    if (ids.length === 0) return "Sem dono";
    const nomes = ids
      .map((id) => pessoas.find((pessoa) => pessoa.id === id)?.nome)
      .filter((nome): nome is string => Boolean(nome));
    if (nomes.length === 1) return `Só ${nomes[0]} paga`;
    const cota = cotasDoItem(itemParaDivisao(item))[0]?.centavos ?? 0;
    return `Dividido entre ${nomes.join(", ")} · ${formatCurrency(reaisDeCentavos(cota))} cada`;
  }

  function renderSecaoItensComDivisao(
    categoria: CategoriaItem,
    titulo: string,
    descricao: string,
    lista: ItemFinanceiroDTO[],
    textoBotaoNovo: string,
  ) {
    const total = getTotalCategoria(lista);
    const semDono = reaisDeCentavos(
      centavosSemDono(lista.map((item) => itemParaDivisao(item))),
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-gray-900">{titulo}</h2>
            <p className="text-sm text-gray-600">{descricao}</p>
          </div>
          {podeGerenciar && (
            <Button
              type="button"
              onClick={() => handleOpenCreateItem(categoria)}
            >
              {textoBotaoNovo}
            </Button>
          )}
        </div>

        <Card className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="block text-xs text-gray-500">Total da aba</span>
              <strong className="text-xl font-bold text-gray-900">
                {formatCurrency(total)}
              </strong>
            </div>
            <div>
              <span className="block text-xs text-gray-500">
                Ainda sem dono
              </span>
              <strong className="text-xl font-bold text-amber-700">
                {formatCurrency(semDono)}
              </strong>
            </div>
          </div>
        </Card>

        {isLoadingItens ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-32 animate-pulse rounded-xl border border-gray-200 bg-white p-4"
              />
            ))}
          </div>
        ) : isErrorItens ? (
          <Card className="space-y-3 py-8 text-center">
            <p className="text-sm font-medium text-red-600">
              Não foi possível carregar os itens.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                queryClient.invalidateQueries({ queryKey: ["itens"] })
              }
            >
              Tentar novamente
            </Button>
          </Card>
        ) : lista.length === 0 ? (
          <Card className="space-y-3 py-8 text-center">
            <p className="text-sm text-gray-600">
              Nenhum item encontrado nesta aba.
            </p>
            {podeGerenciar && (
              <Button
                type="button"
                onClick={() => handleOpenCreateItem(categoria)}
              >
                {textoBotaoNovo}
              </Button>
            )}
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {lista.map((item) => {
              const subtotal =
                Number(item.preco || 0) * Number(item.quantidade || 1);
              return (
                <Card
                  key={item.id}
                  onClick={
                    podeGerenciar
                      ? () => handleOpenEditItem(categoria, item)
                      : undefined
                  }
                  className="flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-gray-900">
                        {item.nome}
                      </h3>
                      <AlteradoPor apelido={item.alteradoPor} />
                    </div>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                      Qtd: {item.quantidade}
                    </span>
                  </div>

                  <p className="text-xs text-gray-600">{descreverQuemPaga(item)}</p>

                  <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-sm">
                    <span className="text-xs text-gray-500">
                      Unit.: {formatCurrency(Number(item.preco || 0))}
                    </span>
                    <strong className="text-gray-900">
                      {formatCurrency(subtotal)}
                    </strong>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="space-y-1">
          <Link
            href={`/eventos/${eventoId}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            ← Voltar para o evento
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
            Financeiro
          </h1>
          <p className="text-sm text-gray-600">
            Cada pessoa vê quanto vai gastar. Um item pode ser dividido entre
            várias pessoas ou pago por uma só.
          </p>
        </div>

        <ResumoGastos
          pessoas={pessoas}
          itens={itens.map(itemParaDivisao)}
          podeGerenciar={podeGerenciar}
          dividindo={dividirTudoMutation.isPending}
          onDividirTudo={() => dividirTudoMutation.mutate()}
          onAbrirPessoa={setSelectedPessoa}
        />

        <AvisoSomenteLeitura />

        <Tabs
          tabs={ABAS_FINANCEIRO}
          activeTab={activeTab}
          onChange={(tab) => setActiveTab(tab)}
        />

        {activeTab === "ESTADIA" && (
          <section aria-label="Financeiro - Estadia" className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Card>
                <span className="block text-xs text-gray-500">
                  Total pago na estadia
                </span>
                <strong className="text-xl font-bold text-emerald-700">
                  {formatCurrency(totalEstadiaPago)}
                </strong>
              </Card>
              <Card>
                <span className="block text-xs text-gray-500">
                  Total a pagar / em aberto na estadia
                </span>
                <strong className="text-xl font-bold text-gray-900">
                  {formatCurrency(totalEstadiaAPagar)}
                </strong>
              </Card>
            </div>

            {isLoadingPessoas ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-32 animate-pulse rounded-xl border border-gray-200 bg-white p-4"
                  />
                ))}
              </div>
            ) : isErrorPessoas ? (
              <Card className="space-y-3 py-8 text-center">
                <p className="text-sm font-medium text-red-600">
                  Não foi possível carregar as pessoas da estadia.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    queryClient.invalidateQueries({ queryKey: ["pessoas"] })
                  }
                >
                  Tentar novamente
                </Button>
              </Card>
            ) : pessoas.length === 0 ? (
              <Card className="py-8 text-center">
                <p className="text-sm text-gray-600">
                  Nenhuma pessoa cadastrada na estadia.
                </p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {pessoas.map((pessoa) => (
                  <Card
                    key={pessoa.id}
                    onClick={() => setSelectedPessoa(pessoa)}
                    className="flex flex-col justify-between gap-3"
                  >
                    <div>
                      <h2 className="text-base font-semibold text-gray-900">
                        {pessoa.nome}
                      </h2>
                      <AlteradoPor apelido={pessoa.alteradoPor} />
                      <p className="mt-0.5 text-xs text-gray-500">
                        {formatarDia(pessoa.diaChegada)} →{" "}
                        {formatarDia(pessoa.diaSaida)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs">
                      <span className="text-gray-600">
                        Pago:{" "}
                        <strong className="text-emerald-700">
                          {formatCurrency(Number(pessoa.valorPago || 0))}
                        </strong>
                      </span>
                      <span className="text-gray-600">
                        Deve:{" "}
                        <strong className="text-red-600">
                          {formatCurrency(Number(pessoa.valorAPagar || 0))}
                        </strong>
                      </span>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "MERCADO" &&
          renderSecaoItensComDivisao(
            "MERCADO",
            "Mercado",
            "Itens da lista de compras. Marque quem divide ou quem paga sozinho.",
            itensMercado,
            "+ Adicionar item de mercado",
          )}

        {activeTab === "ESPETO" &&
          renderSecaoItensComDivisao(
            "ESPETO",
            "Espeto",
            "Itens de espeto. Marque quem divide ou quem paga sozinho.",
            itensEspeto,
            "+ Adicionar item de espeto",
          )}

        {activeTab === "ETC" &&
          renderSecaoItensComDivisao(
            "ETC",
            "Etc",
            "Outros itens. Marque quem divide ou quem paga sozinho.",
            itensEtc,
            "+ Adicionar item em Etc",
          )}
      </div>

      <Modal
        isOpen={Boolean(selectedPessoa)}
        onClose={() => setSelectedPessoa(null)}
        title={selectedPessoa ? `Resumo — ${selectedPessoa.nome}` : "Resumo"}
        footer={
          <Button
            type="button"
            variant="secondary"
            onClick={() => setSelectedPessoa(null)}
          >
            Fechar
          </Button>
        }
      >
        {selectedPessoa &&
          (() => {
            const resumo = resumoPorPessoa(
              [selectedPessoa],
              itens.map(itemParaDivisao),
            )[0];
            return (
              <div className="space-y-4">
                <p className="text-sm text-gray-600">
                  Período:{" "}
                  <strong>{formatarDia(selectedPessoa.diaChegada)}</strong> (
                  {selectedPessoa.horarioChegada}) até{" "}
                  <strong>{formatarDia(selectedPessoa.diaSaida)}</strong> (
                  {selectedPessoa.horarioSaida}).
                </p>
                <p className="text-2xl font-bold text-indigo-700">
                  {formatCurrency(reaisDeCentavos(resumo.totalCentavos))}
                </p>
                <ul className="space-y-2 text-sm text-gray-700">
                  <li className="flex justify-between gap-3">
                    <span>Estadia a pagar</span>
                    <strong>
                      {formatCurrency(reaisDeCentavos(resumo.estadiaCentavos))}
                    </strong>
                  </li>
                  <li className="flex justify-between gap-3 text-emerald-700">
                    <span>Já pagou na estadia</span>
                    <strong>
                      {formatCurrency(reaisDeCentavos(resumo.pagoCentavos))}
                    </strong>
                  </li>
                  {resumo.linhas.map((linha) => (
                    <li
                      key={linha.itemId}
                      className="flex justify-between gap-3"
                    >
                      <span>
                        {linha.nome}
                        <span className="block text-xs text-gray-500">
                          {linha.sozinho
                            ? "Paga sozinho"
                            : `Dividido entre ${linha.pessoas}`}
                        </span>
                      </span>
                      <strong>
                        {formatCurrency(reaisDeCentavos(linha.centavos))}
                      </strong>
                    </li>
                  ))}
                  {resumo.linhas.length === 0 && (
                    <li className="text-xs text-gray-500">
                      Nenhum item marcado para esta pessoa.
                    </li>
                  )}
                </ul>
              </div>
            );
          })()}
      </Modal>

      <Modal
        isOpen={Boolean(itemModalCategoria)}
        onClose={handleCloseItemModal}
        title={
          editingItem
            ? `Editar item (${itemModalCategoria})`
            : `Novo item (${itemModalCategoria ?? ""})`
        }
        footer={
          <>
            {editingItem && (
              <Button
                type="button"
                variant="danger"
                onClick={handleDeleteItem}
                isLoading={deleteItemMutation.isPending}
                disabled={isMutatingItem}
                className="mr-auto"
              >
                {confirmDeleteItem ? "Confirmar exclusão" : "Excluir"}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={handleCloseItemModal}
              disabled={isMutatingItem}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="financeiro-item-form"
              isLoading={
                createItemMutation.isPending || updateItemMutation.isPending
              }
              disabled={isMutatingItem}
            >
              {editingItem ? "Salvar alterações" : "Salvar item"}
            </Button>
          </>
        }
      >
        <form
          id="financeiro-item-form"
          onSubmit={handleSubmitItem}
          className="space-y-4"
        >
          <TextField
            label="Nome do item"
            placeholder="Ex: Picanha, Gelo, Carvão"
            value={itemForm.nome}
            onChange={(e) => {
              setItemForm((prev) => ({ ...prev, nome: e.target.value }));
              if (itemErrors.nome) {
                setItemErrors((prev) => ({ ...prev, nome: undefined }));
              }
            }}
            error={itemErrors.nome}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Quantidade"
              type="number"
              step="any"
              min="0"
              value={itemForm.quantidade}
              onChange={(e) => {
                setItemForm((prev) => ({
                  ...prev,
                  quantidade: e.target.value as unknown as number,
                }));
                if (itemErrors.quantidade) {
                  setItemErrors((prev) => ({ ...prev, quantidade: undefined }));
                }
              }}
              error={itemErrors.quantidade}
            />

            <TextField
              label="Preço unitário (R$)"
              type="number"
              step="0.01"
              min="0"
              value={itemForm.preco}
              onChange={(e) => {
                setItemForm((prev) => ({
                  ...prev,
                  preco: e.target.value as unknown as number,
                }));
                if (itemErrors.preco) {
                  setItemErrors((prev) => ({ ...prev, preco: undefined }));
                }
              }}
            error={itemErrors.preco}
          />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-gray-700">
              Quem paga
            </legend>
            <p className="text-xs text-gray-500">
              Uma pessoa paga sozinha. Várias pessoas dividem o valor em partes
              iguais.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setQuemPaga(pessoas.map((pessoa) => pessoa.id))}
                disabled={pessoas.length === 0}
              >
                Dividir entre todos
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setQuemPaga([])}
              >
                Limpar
              </Button>
            </div>
            {pessoas.length === 0 ? (
              <p className="text-sm text-gray-500">
                Cadastre pessoas na estadia para marcar quem paga.
              </p>
            ) : (
              <div className="space-y-2">
                {pessoas.map((pessoa) => (
                  <label
                    key={pessoa.id}
                    className="flex items-center gap-2 text-sm text-gray-800"
                  >
                    <input
                      type="checkbox"
                      checked={quemPaga.includes(pessoa.id)}
                      onChange={(event) =>
                        setQuemPaga((atual) =>
                          event.target.checked
                            ? [...atual, pessoa.id]
                            : atual.filter((id) => id !== pessoa.id),
                        )
                      }
                    />
                    {pessoa.nome}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        </form>
      </Modal>
    </main>
  );
}
