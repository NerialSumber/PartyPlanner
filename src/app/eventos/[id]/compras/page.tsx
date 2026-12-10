"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { z } from "zod";
import { AlteradoPor } from "@/components/alterado-por";
import { AvisoSomenteLeitura } from "@/components/aviso-somente-leitura";
import { useEvento } from "@/components/evento-provider";
import { Button, Card, Modal, Select, TextField } from "@/components/ui";
import { eventoApi } from "@/lib/evento-api";
import { downloadItensTXT, exportItensPDF } from "@/utils/exportItens";

type StatusItem = "COMPRAR" | "COMPRADO" | "BUSCANDO" | "NO_CARRINHO";

interface PessoaResumo {
  id: string;
  nome: string;
}

interface ItemDTO {
  id: string;
  nome: string;
  quantidade: number;
  preco: number;
  status: StatusItem;
  buscadoPorId?: string | null;
  buscadoPor?: PessoaResumo | null;
  alteradoPor?: string | null;
}

const itemFormSchema = z
  .object({
    nome: z.string().trim().min(1, "Informe o nome do item ou ingrediente."),
    quantidade: z.coerce
      .number()
      .positive("A quantidade deve ser maior que zero."),
    preco: z.coerce.number().min(0, "O preço não pode ser negativo."),
    status: z.enum(["COMPRAR", "COMPRADO", "BUSCANDO", "NO_CARRINHO"]),
    buscadoPorId: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "BUSCANDO" && !data.buscadoPorId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["buscadoPorId"],
        message: "Selecione a pessoa que está buscando o item.",
      });
    }
  });

type ItemFormValues = z.infer<typeof itemFormSchema>;

const STATUS_OPTIONS: {
  value: StatusItem;
  label: string;
  badgeClass: string;
}[] = [
  {
    value: "COMPRAR",
    label: "Comprar",
    badgeClass: "bg-amber-100 text-amber-800",
  },
  {
    value: "BUSCANDO",
    label: "Buscando",
    badgeClass: "bg-blue-100 text-blue-800",
  },
  {
    value: "NO_CARRINHO",
    label: "No carrinho",
    badgeClass: "bg-purple-100 text-purple-800",
  },
  {
    value: "COMPRADO",
    label: "Comprado",
    badgeClass: "bg-emerald-100 text-emerald-800",
  },
];

const STATUS_ORDEM: StatusItem[] = [
  "COMPRAR",
  "BUSCANDO",
  "NO_CARRINHO",
  "COMPRADO",
];

const EMPTY_FORM: ItemFormValues = {
  nome: "",
  quantidade: 1,
  preco: 0,
  status: "COMPRAR",
  buscadoPorId: "",
};

async function fetchItens(eventoId: string): Promise<ItemDTO[]> {
  const res = await fetch(eventoApi(eventoId, "/itens"), { cache: "no-store" });
  if (!res.ok) throw new Error("Falha ao carregar os itens.");
  return res.json();
}

async function fetchPessoas(eventoId: string): Promise<PessoaResumo[]> {
  const res = await fetch(eventoApi(eventoId, "/pessoas"), {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Falha ao carregar as pessoas.");
  return res.json();
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function getStatusMeta(status: StatusItem) {
  return STATUS_OPTIONS.find((s) => s.value === status) ?? STATUS_OPTIONS[0];
}

export default function ListaComprasPage() {
  const queryClient = useQueryClient();
  const { eventoId, podeGerenciar } = useEvento();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemDTO | null>(null);
  const [formData, setFormData] = useState<ItemFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<
    Partial<Record<keyof ItemFormValues, string>>
  >({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const {
    data: itens = [],
    isLoading: isLoadingItens,
    isError: isErrorItens,
  } = useQuery({
    queryKey: ["itens", eventoId],
    queryFn: () => fetchItens(eventoId),
  });

  const { data: pessoas = [] } = useQuery({
    queryKey: ["pessoas", eventoId],
    queryFn: () => fetchPessoas(eventoId),
  });

  useEffect(() => {
    if (formData.status !== "BUSCANDO" && formData.buscadoPorId) {
      setFormData((prev) => ({ ...prev, buscadoPorId: "" }));
    }
  }, [formData.status, formData.buscadoPorId]);

  const createMutation = useMutation({
    mutationFn: async (payload: ItemFormValues) => {
      const res = await fetch(eventoApi(eventoId, "/itens"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          buscadoPorId:
            payload.status === "BUSCANDO" ? payload.buscadoPorId : null,
        }),
      });
      if (!res.ok) throw new Error("Erro ao criar item.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      toast.success("Item cadastrado com sucesso!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível cadastrar o item.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: ItemFormValues;
    }) => {
      const res = await fetch(eventoApi(eventoId, `/itens/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          buscadoPorId:
            payload.status === "BUSCANDO" ? payload.buscadoPorId : null,
        }),
      });
      if (!res.ok) throw new Error("Erro ao atualizar item.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      toast.success("Item atualizado com sucesso!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível atualizar o item.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(eventoApi(eventoId, `/itens/${id}`), {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Erro ao excluir item.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      toast.success("Item excluído com sucesso!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível excluir o item.");
    },
  });

  const isMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  const lista = [...itens].sort(
    (a, b) => STATUS_ORDEM.indexOf(a.status) - STATUS_ORDEM.indexOf(b.status),
  );
  const totalAComprar = lista
    .filter((item) => item.status !== "COMPRADO")
    .reduce((acc, item) => acc + item.preco * item.quantidade, 0);

  function getItensComResponsavel() {
    return lista.map((item) => ({
      ...item,
      buscadoPor:
        item.buscadoPor ??
        pessoas.find((p) => p.id === item.buscadoPorId) ??
        null,
    }));
  }

  function handleExportTXT() {
    if (lista.length === 0) {
      toast.info("Não há itens na lista de compras para baixar.");
      return;
    }
    downloadItensTXT(
      getItensComResponsavel(),
      "LISTA DE COMPRAS",
      "lista-de-compras.txt",
    );
    toast.success("Arquivo TXT baixado!");
  }

  function handleExportPDF() {
    if (lista.length === 0) {
      toast.info("Não há itens na lista de compras para exportar.");
      return;
    }
    exportItensPDF(getItensComResponsavel(), "Lista de compras");
  }

  function handleOpenCreate() {
    setEditingItem(null);
    setFormData(EMPTY_FORM);
    setErrors({});
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function handleOpenEdit(item: ItemDTO) {
    setEditingItem(item);
    setFormData({
      nome: item.nome,
      quantidade: item.quantidade,
      preco: item.preco,
      status: item.status,
      buscadoPorId: item.buscadoPorId ?? item.buscadoPor?.id ?? "",
    });
    setErrors({});
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function resetModal() {
    setIsModalOpen(false);
    setEditingItem(null);
    setErrors({});
    setConfirmDelete(false);
  }

  function handleCloseModal() {
    if (isMutating) return;
    resetModal();
  }

  function handleFieldChange<K extends keyof ItemFormValues>(
    field: K,
    value: ItemFormValues[K],
  ) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = itemFormSchema.safeParse(formData);

    if (!parsed.success) {
      const fieldErrors: Partial<Record<keyof ItemFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ItemFormValues | undefined;
        if (key && !fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      setErrors(fieldErrors);
      toast.warn("Verifique os campos destacados antes de salvar.");
      return;
    }

    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, payload: parsed.data });
    } else {
      createMutation.mutate(parsed.data);
    }
  }

  function handleDelete() {
    if (!editingItem) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteMutation.mutate(editingItem.id);
  }

  const pessoaOptions = pessoas.map((pessoa) => ({
    value: pessoa.id,
    label: pessoa.nome,
  }));

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <Link
              href={`/eventos/${eventoId}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              ← Voltar para o evento
            </Link>
            <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
              Lista de compras
            </h1>
            <p className="text-sm text-gray-600">
              Tudo que falta comprar, o que já está no carrinho e o que já foi
              comprado. Clique em um card para editar ou excluir.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={handleExportTXT}
                disabled={lista.length === 0}
              >
                Baixar TXT
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleExportPDF}
                disabled={lista.length === 0}
              >
                Baixar PDF
              </Button>
            </div>
            <Card className="shrink-0 px-4 py-2.5">
              <span className="block text-xs text-gray-500">
                Total a comprar
              </span>
              <strong className="text-lg font-bold text-gray-900">
                {formatCurrency(totalAComprar)}
              </strong>
            </Card>
            {podeGerenciar && (
              <Button type="button" onClick={handleOpenCreate}>
                + Novo item
              </Button>
            )}
          </div>
        </div>

        <AvisoSomenteLeitura />

        {isLoadingItens && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-xl border border-gray-200 bg-white p-4"
              />
            ))}
          </div>
        )}

        {isErrorItens && (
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
        )}

        {!isLoadingItens && !isErrorItens && itens.length === 0 && (
          <Card className="space-y-3 py-10 text-center">
            <p className="text-sm text-gray-600">
              Nenhum item na lista de compras ainda.
            </p>
            {podeGerenciar && (
              <Button type="button" onClick={handleOpenCreate}>
                Adicionar primeiro item
              </Button>
            )}
          </Card>
        )}

        {!isLoadingItens && !isErrorItens && lista.length > 0 && (
          <section
            aria-label="Lista de compras"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {lista.map((item) => {
              const statusMeta = getStatusMeta(item.status);
              const responsavelNome =
                item.buscadoPor?.nome ??
                pessoas.find((p) => p.id === item.buscadoPorId)?.nome;

              return (
                <Card
                  key={item.id}
                  onClick={
                    podeGerenciar ? () => handleOpenEdit(item) : undefined
                  }
                  className="flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base leading-snug font-semibold text-gray-900">
                        {item.nome}
                      </h2>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    {item.status === "BUSCANDO" && responsavelNome && (
                      <p className="inline-block rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                        Buscando: {responsavelNome}
                      </p>
                    )}
                    <AlteradoPor apelido={item.alteradoPor} />
                  </div>

                  <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-sm">
                    <span className="text-gray-600">
                      Qtd:{" "}
                      <strong className="text-gray-900">
                        {item.quantidade}
                      </strong>
                    </span>
                    <span className="font-semibold text-gray-900">
                      {formatCurrency(item.preco)}
                    </span>
                  </div>
                </Card>
              );
            })}
          </section>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={
          editingItem ? "Editar item" : "Novo item"
        }
        footer={
          <>
            {editingItem && (
              <Button
                type="button"
                variant="danger"
                onClick={handleDelete}
                isLoading={deleteMutation.isPending}
                disabled={isMutating}
                className="mr-auto"
              >
                {confirmDelete ? "Confirmar exclusão" : "Excluir"}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={handleCloseModal}
              disabled={isMutating}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="item-modal-form"
              isLoading={createMutation.isPending || updateMutation.isPending}
              disabled={isMutating}
            >
              {editingItem ? "Salvar alterações" : "Criar item"}
            </Button>
          </>
        }
      >
        <form
          id="item-modal-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <TextField
            label="Nome"
            placeholder="Ex: Carvão, Pão de alho, Refrigerante"
            value={formData.nome}
            onChange={(e) => handleFieldChange("nome", e.target.value)}
            error={errors.nome}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Quantidade"
              type="number"
              step="any"
              min="0"
              value={formData.quantidade}
              onChange={(e) =>
                handleFieldChange(
                  "quantidade",
                  e.target.value as unknown as number,
                )
              }
              error={errors.quantidade}
            />

            <TextField
              label="Preço (R$)"
              type="number"
              step="0.01"
              min="0"
              value={formData.preco}
              onChange={(e) =>
                handleFieldChange("preco", e.target.value as unknown as number)
              }
              error={errors.preco}
            />
          </div>

          <Select
            label="Status"
            options={STATUS_OPTIONS.map(({ value, label }) => ({
              value,
              label,
            }))}
            value={formData.status}
            onChange={(e) =>
              handleFieldChange("status", e.target.value as StatusItem)
            }
            error={errors.status}
          />

          {formData.status === "BUSCANDO" && (
            <Select
              label="Quem está buscando?"
              placeholder="Selecione uma pessoa"
              options={pessoaOptions}
              value={formData.buscadoPorId ?? ""}
              onChange={(e) =>
                handleFieldChange("buscadoPorId", e.target.value)
              }
              error={errors.buscadoPorId}
            />
          )}
        </form>
      </Modal>
    </main>
  );
}
