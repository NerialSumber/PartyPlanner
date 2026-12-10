"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { z } from "zod";
import { AlteradoPor } from "@/components/alterado-por";
import { AvisoSomenteLeitura } from "@/components/aviso-somente-leitura";
import { useEvento } from "@/components/evento-provider";
import { Button, Card, Modal, Select, Tabs, TextField } from "@/components/ui";
import { useDiaAtivo } from "@/components/seletor-dias";
import { eventoApi } from "@/lib/evento-api";
import { formatarDia } from "@/lib/datas";

type StatusItem = "COMPRAR" | "COMPRADO" | "BUSCANDO" | "NO_CARRINHO";

interface ItemResumo {
  id: string;
  nome: string;
  quantidade: number;
  preco: number;
  status: StatusItem;
}

interface RefeicaoDTO {
  id: string;
  nome: string;
  dia: string;
  quantidadePessoas: number;
  itens: ItemResumo[];
  alteradoPor?: string | null;
}

const refeicaoFormSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome da refeição."),
  dia: z.string().min(1, "Escolha uma data do evento."),
  quantidadePessoas: z.coerce
    .number()
    .int("A quantidade de pessoas deve ser um número inteiro.")
    .min(1, "Informe ao menos 1 pessoa."),
  itemIds: z.array(z.string()),
});

type RefeicaoFormValues = z.infer<typeof refeicaoFormSchema>;

const EMPTY_FORM: RefeicaoFormValues = {
  nome: "",
  dia: "",
  quantidadePessoas: 1,
  itemIds: [],
};

async function fetchRefeicoes(eventoId: string): Promise<RefeicaoDTO[]> {
  const res = await fetch(eventoApi(eventoId, "/refeicoes"), {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Falha ao carregar as refeições.");
  return res.json();
}

async function fetchItens(eventoId: string): Promise<ItemResumo[]> {
  const res = await fetch(eventoApi(eventoId, "/itens"), { cache: "no-store" });
  if (!res.ok) throw new Error("Falha ao carregar os ingredientes/itens.");
  return res.json();
}

export default function CardapioPage() {
  const queryClient = useQueryClient();
  const { eventoId, evento, podeGerenciar } = useEvento();
  const dias = evento?.dias ?? [];
  const { activeTab, setActiveTab } = useDiaAtivo(dias);
  const [buscaIngrediente, setBuscaIngrediente] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRefeicao, setEditingRefeicao] = useState<RefeicaoDTO | null>(
    null,
  );
  const [formData, setFormData] = useState<RefeicaoFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<
    Partial<Record<keyof RefeicaoFormValues, string>>
  >({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const {
    data: refeicoes = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["refeicoes", eventoId],
    queryFn: () => fetchRefeicoes(eventoId),
  });

  const { data: itensDisponiveis = [], isLoading: isLoadingItens } = useQuery({
    queryKey: ["itens", eventoId],
    queryFn: () => fetchItens(eventoId),
  });

  const createMutation = useMutation({
    mutationFn: async (payload: RefeicaoFormValues) => {
      const res = await fetch(eventoApi(eventoId, "/refeicoes"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Erro ao criar refeição.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["refeicoes"] });
      toast.success("Refeição adicionada ao cardápio!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível criar a refeição.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: RefeicaoFormValues;
    }) => {
      const res = await fetch(eventoApi(eventoId, `/refeicoes/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Erro ao atualizar refeição.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["refeicoes"] });
      toast.success("Refeição atualizada com sucesso!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível atualizar a refeição.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(eventoApi(eventoId, `/refeicoes/${id}`), {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Erro ao excluir refeição.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["refeicoes"] });
      toast.success("Refeição excluída com sucesso!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível excluir a refeição.");
    },
  });

  const isMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  const refeicoesDoDia = refeicoes.filter((r) => r.dia === activeTab);

  const tabOptions = dias.map((dia) => ({
    value: dia,
    label: formatarDia(dia),
    badge: refeicoes.filter((r) => r.dia === dia).length,
  }));
  const opcoesDia = dias.map((dia) => ({
    value: dia,
    label: formatarDia(dia),
  }));

  const itensFiltrados = itensDisponiveis.filter((item) =>
    item.nome.toLowerCase().includes(buscaIngrediente.trim().toLowerCase()),
  );

  function handleOpenCreate() {
    setEditingRefeicao(null);
    setFormData({
      ...EMPTY_FORM,
      dia: activeTab,
    });
    setBuscaIngrediente("");
    setErrors({});
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function handleOpenEdit(refeicao: RefeicaoDTO) {
    setEditingRefeicao(refeicao);
    setFormData({
      nome: refeicao.nome,
      dia: refeicao.dia,
      quantidadePessoas: refeicao.quantidadePessoas,
      itemIds: refeicao.itens.map((i) => i.id),
    });
    setBuscaIngrediente("");
    setErrors({});
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function resetModal() {
    setIsModalOpen(false);
    setEditingRefeicao(null);
    setBuscaIngrediente("");
    setErrors({});
    setConfirmDelete(false);
  }

  function handleCloseModal() {
    if (isMutating) return;
    resetModal();
  }

  function handleFieldChange<K extends keyof RefeicaoFormValues>(
    field: K,
    value: RefeicaoFormValues[K],
  ) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function handleToggleItem(itemId: string) {
    setFormData((prev) => {
      const exists = prev.itemIds.includes(itemId);
      const nextIds = exists
        ? prev.itemIds.filter((id) => id !== itemId)
        : [...prev.itemIds, itemId];
      return { ...prev, itemIds: nextIds };
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = refeicaoFormSchema.safeParse(formData);

    if (!parsed.success) {
      const fieldErrors: Partial<Record<keyof RefeicaoFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof RefeicaoFormValues | undefined;
        if (key && !fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      setErrors(fieldErrors);
      toast.warn("Verifique os campos destacados antes de salvar.");
      return;
    }

    if (editingRefeicao) {
      updateMutation.mutate({ id: editingRefeicao.id, payload: parsed.data });
    } else {
      createMutation.mutate(parsed.data);
    }
  }

  function handleDelete() {
    if (!editingRefeicao) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteMutation.mutate(editingRefeicao.id);
  }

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
              Cardápio
            </h1>
            <p className="text-sm text-gray-600">
              Refeições por dia com ingredientes vinculados. Clique em um card
              para editar ou excluir via modal.
            </p>
          </div>

          {podeGerenciar && dias.length > 0 && (
            <Button type="button" onClick={handleOpenCreate}>
              + Nova refeição
            </Button>
          )}
        </div>

        <AvisoSomenteLeitura />

        {dias.length === 0 && !isLoading && (
          <Card className="py-8 text-center text-sm text-gray-600">
            Defina as datas na página do evento. O cardápio usa esses dias.
          </Card>
        )}

        {dias.length > 0 && (
          <Tabs
            tabs={tabOptions}
            activeTab={activeTab}
            onChange={(dia) => setActiveTab(dia)}
          />
        )}

        {isLoading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-44 animate-pulse rounded-xl border border-gray-200 bg-white p-4"
              />
            ))}
          </div>
        )}

        {isError && (
          <Card className="space-y-3 py-8 text-center">
            <p className="text-sm font-medium text-red-600">
              Não foi possível carregar o cardápio.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                queryClient.invalidateQueries({ queryKey: ["refeicoes"] })
              }
            >
              Tentar novamente
            </Button>
          </Card>
        )}

        {dias.length > 0 &&
          !isLoading &&
          !isError &&
          refeicoesDoDia.length === 0 && (
            <Card className="space-y-3 py-10 text-center">
              <p className="text-sm text-gray-600">
                Nenhuma refeição cadastrada para {formatarDia(activeTab)}.
              </p>
              {podeGerenciar && (
                <Button type="button" onClick={handleOpenCreate}>
                  Adicionar refeição em {formatarDia(activeTab)}
                </Button>
              )}
            </Card>
          )}

        {dias.length > 0 &&
          !isLoading &&
          !isError &&
          refeicoesDoDia.length > 0 && (
            <section
              aria-label={`Refeições - ${formatarDia(activeTab)}`}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {refeicoesDoDia.map((refeicao) => (
                <Card
                  key={refeicao.id}
                  onClick={
                    podeGerenciar ? () => handleOpenEdit(refeicao) : undefined
                  }
                  className="flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base leading-snug font-semibold text-gray-900">
                        {refeicao.nome}
                      </h2>
                      <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">
                        {refeicao.quantidadePessoas}{" "}
                        {refeicao.quantidadePessoas === 1
                          ? "pessoa"
                          : "pessoas"}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                        Ingredientes / Itens ({refeicao.itens.length})
                      </p>
                      {refeicao.itens.length === 0 ? (
                        <p className="text-xs text-gray-400 italic">
                          Nenhum ingrediente selecionado
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {refeicao.itens.map((item) => (
                            <span
                              key={item.id}
                              className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-700"
                            >
                              {item.nome} ({item.quantidade})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <AlteradoPor apelido={refeicao.alteradoPor} />
                  <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs font-medium text-indigo-600">
                    <span>{formatarDia(refeicao.dia)}</span>
                    <span>
                      {podeGerenciar ? "Editar / Excluir" : "Somente consulta"}
                    </span>
                  </div>
                </Card>
              ))}
            </section>
          )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingRefeicao ? "Editar refeição" : "Nova refeição"}
        size="lg"
        footer={
          <>
            {editingRefeicao && (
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
              form="refeicao-modal-form"
              isLoading={createMutation.isPending || updateMutation.isPending}
              disabled={isMutating}
            >
              {editingRefeicao ? "Salvar alterações" : "Criar refeição"}
            </Button>
          </>
        }
      >
        <form
          id="refeicao-modal-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <TextField
            label="Nome da refeição"
            placeholder="Ex: Churrasco, Café da manhã, Macarronada"
            value={formData.nome}
            onChange={(e) => handleFieldChange("nome", e.target.value)}
            error={errors.nome}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Dia"
              options={opcoesDia}
              value={formData.dia}
              onChange={(e) => handleFieldChange("dia", e.target.value)}
              error={errors.dia}
            />

            <TextField
              label="Quantidade de pessoas"
              type="number"
              min="1"
              step="1"
              value={formData.quantidadePessoas}
              onChange={(e) =>
                handleFieldChange(
                  "quantidadePessoas",
                  e.target.value as unknown as number,
                )
              }
              error={errors.quantidadePessoas}
            />
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">
                Ingredientes / Itens ({formData.itemIds.length} selecionados)
              </span>
            </div>

            <TextField
              label="Buscar ingrediente"
              placeholder="Filtrar por nome..."
              value={buscaIngrediente}
              onChange={(e) => setBuscaIngrediente(e.target.value)}
            />

            <div className="max-h-52 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
              {isLoadingItens ? (
                <p className="p-3 text-xs text-gray-500">
                  Carregando itens disponíveis...
                </p>
              ) : itensFiltrados.length === 0 ? (
                <p className="p-3 text-xs text-gray-500">
                  Nenhum item encontrado.
                </p>
              ) : (
                itensFiltrados.map((item) => {
                  const checked = formData.itemIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex cursor-pointer items-center justify-between px-3.5 py-2.5 transition-colors ${
                        checked ? "bg-indigo-50/70" : "hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleItem(item.id)}
                          className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-sm font-medium text-gray-900">
                          {item.nome}
                        </span>
                      </div>
                      <span className="text-xs text-gray-500">
                        Qtd: {item.quantidade}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </form>
      </Modal>
    </main>
  );
}
