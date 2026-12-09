"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { z } from "zod";
import { AlteradoPor } from "@/components/alterado-por";
import { AvisoSomenteLeitura } from "@/components/aviso-somente-leitura";
import { useEvento } from "@/components/evento-provider";
import { Button, Card, Modal, Select, Tabs, TextField } from "@/components/ui";
import { eventoApi } from "@/lib/evento-api";

type AbaFinanceiro = "ESTADIA" | "MERCADO" | "ESPETO" | "ETC";
type CategoriaItem = "MERCADO" | "ESPETO" | "ETC";
type StatusItem = "COMPRAR" | "COMPRADO" | "BUSCANDO" | "NO_CARRINHO";
type DiaEvento = "SEXTA" | "SABADO" | "DOMINGO";

interface PessoaDTO {
  id: string;
  nome: string;
  diaChegada: DiaEvento;
  horarioChegada: string;
  diaSaida: DiaEvento;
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

const DIA_LABELS: Record<DiaEvento, string> = {
  SEXTA: "Sexta",
  SABADO: "Sábado",
  DOMINGO: "Domingo",
};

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

  // Divisão de pessoas por categoria (Mercado, Espeto, Etc)
  const [divisaoPorCategoria, setDivisaoPorCategoria] = useState<
    Record<CategoriaItem, string[]>
  >({
    MERCADO: [],
    ESPETO: [],
    ETC: [],
  });
  const [selectAddPessoaId, setSelectAddPessoaId] = useState<
    Record<CategoriaItem, string>
  >({
    MERCADO: "",
    ESPETO: "",
    ETC: "",
  });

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
          divididoPorIds: divisaoPorCategoria[categoria],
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
          divididoPorIds: divisaoPorCategoria[categoria],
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

  const isMutatingItem =
    createItemMutation.isPending ||
    updateItemMutation.isPending ||
    deleteItemMutation.isPending;

  const itensMercadoComprados = useMemo(
    () =>
      itens.filter((i) => i.categoria === "MERCADO" && i.status === "COMPRADO"),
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

  function getPessoasSelecionadasDaCategoria(
    categoria: CategoriaItem,
    listaItens: ItemFinanceiroDTO[],
  ): PessoaDTO[] {
    const manualIds = divisaoPorCategoria[categoria];
    if (manualIds.length > 0) {
      return pessoas.filter((p) => manualIds.includes(p.id));
    }
    const inferredIds = new Set<string>();
    for (const item of listaItens) {
      for (const pid of getItemDivisaoIds(item)) {
        inferredIds.add(pid);
      }
    }
    return pessoas.filter((p) => inferredIds.has(p.id));
  }

  function handleAddPessoaDivisao(categoria: CategoriaItem) {
    const pid = selectAddPessoaId[categoria];
    if (!pid) return;

    const current = divisaoPorCategoria[categoria];
    if (current.includes(pid)) {
      toast.warn("Essa pessoa já está selecionada para dividir o valor.");
      return;
    }

    setDivisaoPorCategoria((prev) => ({
      ...prev,
      [categoria]: [...prev[categoria], pid],
    }));
    setSelectAddPessoaId((prev) => ({ ...prev, [categoria]: "" }));
  }

  function handleRemovePessoaDivisao(
    categoria: CategoriaItem,
    pessoaId: string,
  ) {
    setDivisaoPorCategoria((prev) => ({
      ...prev,
      [categoria]: prev[categoria].filter((id) => id !== pessoaId),
    }));
  }

  function handleOpenCreateItem(categoria: CategoriaItem) {
    setItemModalCategoria(categoria);
    setEditingItem(null);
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
    const itemDivIds = getItemDivisaoIds(item);
    if (itemDivIds.length > 0) {
      setDivisaoPorCategoria((prev) => ({
        ...prev,
        [categoria]: itemDivIds,
      }));
    }
    setItemErrors({});
    setConfirmDeleteItem(false);
  }

  function resetItemModal() {
    setItemModalCategoria(null);
    setEditingItem(null);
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

  function renderSecaoItensComDivisao(
    categoria: CategoriaItem,
    titulo: string,
    descricao: string,
    lista: ItemFinanceiroDTO[],
    textoBotaoNovo: string,
  ) {
    const total = getTotalCategoria(lista);
    const pessoasSelecionadas = getPessoasSelecionadasDaCategoria(
      categoria,
      lista,
    );
    const valorPorPessoa =
      pessoasSelecionadas.length > 0 ? total / pessoasSelecionadas.length : 0;

    const optionsDisponiveis = pessoas
      .filter((p) => !pessoasSelecionadas.some((sel) => sel.id === p.id))
      .map((p) => ({ value: p.id, label: p.nome }));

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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <span className="block text-xs text-gray-500">Total da aba</span>
              <strong className="text-xl font-bold text-gray-900">
                {formatCurrency(total)}
              </strong>
            </div>
            <div>
              <span className="block text-xs text-gray-500">
                Pessoas dividindo ({pessoasSelecionadas.length})
              </span>
              <strong className="text-base font-semibold text-gray-900">
                {pessoasSelecionadas.length > 0
                  ? `${pessoasSelecionadas.length} ${
                      pessoasSelecionadas.length === 1 ? "pessoa" : "pessoas"
                    }`
                  : "Nenhuma selecionada"}
              </strong>
            </div>
            <div>
              <span className="block text-xs text-gray-500">
                Valor por pessoa
              </span>
              <strong className="text-xl font-bold text-indigo-600">
                {formatCurrency(valorPorPessoa)}
              </strong>
            </div>
          </div>

          <div className="space-y-3 border-t border-gray-100 pt-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Select
                  label="Escolher pessoas para dividir o valor"
                  placeholder="Selecione uma pessoa cadastrada"
                  options={optionsDisponiveis}
                  disabled={!podeGerenciar}
                  value={selectAddPessoaId[categoria]}
                  onChange={(e) =>
                    setSelectAddPessoaId((prev) => ({
                      ...prev,
                      [categoria]: e.target.value,
                    }))
                  }
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => handleAddPessoaDivisao(categoria)}
                disabled={!podeGerenciar || !selectAddPessoaId[categoria]}
              >
                + Incluir pessoa
              </Button>
            </div>

            {pessoasSelecionadas.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pessoasSelecionadas.map((pessoa) => (
                  <span
                    key={pessoa.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-800"
                  >
                    <span>{pessoa.nome}</span>
                    <button
                      type="button"
                      onClick={() =>
                        podeGerenciar &&
                        handleRemovePessoaDivisao(categoria, pessoa.id)
                      }
                      disabled={!podeGerenciar}
                      className="leading-none font-bold text-indigo-600 hover:text-red-600"
                      aria-label={`Remover ${pessoa.nome} da divisão`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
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
            Controle de Estadia, Mercado (itens comprados), Espeto e Etc, com
            divisão entre pessoas cadastradas.
          </p>
        </div>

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
                        {DIA_LABELS[pessoa.diaChegada]} →{" "}
                        {DIA_LABELS[pessoa.diaSaida]}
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
            "Mercado — Itens Comprados",
            "Itens de mercado já comprados, com opção de adicionar um novo item na hora, editar ou excluir.",
            itensMercadoComprados,
            "+ Adicionar item de mercado",
          )}

        {activeTab === "ESPETO" &&
          renderSecaoItensComDivisao(
            "ESPETO",
            "Espeto",
            "Itens de espeto com soma total, divisão entre pessoas e CRUD completo.",
            itensEspeto,
            "+ Adicionar item de espeto",
          )}

        {activeTab === "ETC" &&
          renderSecaoItensComDivisao(
            "ETC",
            "Etc",
            "Outros itens diversos com soma total, divisão entre pessoas e CRUD completo.",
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
        {selectedPessoa && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Período: <strong>{DIA_LABELS[selectedPessoa.diaChegada]}</strong>{" "}
              ({selectedPessoa.horarioChegada}) até{" "}
              <strong>{DIA_LABELS[selectedPessoa.diaSaida]}</strong> (
              {selectedPessoa.horarioSaida}).
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <span className="block text-xs font-medium text-emerald-800">
                  Quanto pagou
                </span>
                <strong className="text-xl font-bold text-emerald-900">
                  {formatCurrency(Number(selectedPessoa.valorPago || 0))}
                </strong>
              </div>

              <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                <span className="block text-xs font-medium text-red-800">
                  Quanto deve (a pagar)
                </span>
                <strong className="text-xl font-bold text-red-900">
                  {formatCurrency(Number(selectedPessoa.valorAPagar || 0))}
                </strong>
              </div>
            </div>
          </div>
        )}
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
        </form>
      </Modal>
    </main>
  );
}
