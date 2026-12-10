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

const pessoaFormSchema = z
  .object({
    nome: z.string().trim().min(1, "Informe o nome da pessoa."),
    diaChegada: z.string().min(1, "Escolha a data de chegada."),
    horarioChegada: z.string().trim().min(1, "Informe o horário de chegada."),
    diaSaida: z.string().min(1, "Escolha a data de saída."),
    horarioSaida: z.string().trim().min(1, "Informe o horário de saída."),
    dormir: z.boolean(),
    valorPago: z.coerce.number().min(0, "O valor pago não pode ser negativo."),
    valorAPagar: z.coerce
      .number()
      .min(0, "O valor a pagar não pode ser negativo."),
  })
  .superRefine((data, ctx) => {
    if (data.diaSaida < data.diaChegada) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["diaSaida"],
        message: "O dia de saída não pode ser anterior ao dia de chegada.",
      });
    }
  });

type PessoaFormValues = z.infer<typeof pessoaFormSchema>;

const EMPTY_FORM: PessoaFormValues = {
  nome: "",
  diaChegada: "",
  horarioChegada: "18:00",
  diaSaida: "",
  horarioSaida: "16:00",
  dormir: true,
  valorPago: 0,
  valorAPagar: 0,
};

function pessoaParticipaNoDia(
  pessoa: PessoaDTO,
  diaAtivo: string,
  dias: string[],
): boolean {
  const idxAtivo = dias.indexOf(diaAtivo);
  const idxChegada = dias.indexOf(pessoa.diaChegada);
  const idxSaida = dias.indexOf(pessoa.diaSaida);

  if (idxAtivo === -1 || idxChegada === -1 || idxSaida === -1) return false;
  if (idxSaida < idxChegada) return pessoa.diaChegada === diaAtivo;

  return idxAtivo >= idxChegada && idxAtivo <= idxSaida;
}

function contarDiasEstadia(pessoa: PessoaDTO, dias: string[]): number {
  const idxChegada = dias.indexOf(pessoa.diaChegada);
  const idxSaida = dias.indexOf(pessoa.diaSaida);
  if (idxChegada === -1 || idxSaida === -1 || idxSaida < idxChegada) return 1;
  return idxSaida - idxChegada + 1;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

async function fetchPessoas(eventoId: string): Promise<PessoaDTO[]> {
  const res = await fetch(eventoApi(eventoId, "/pessoas"), {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Falha ao carregar a lista de estadia.");
  return res.json();
}

export default function EstadiaPage() {
  const queryClient = useQueryClient();
  const { eventoId, evento, podeGerenciar } = useEvento();
  const dias = evento?.dias ?? [];
  const { activeTab, setActiveTab } = useDiaAtivo(dias);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPessoa, setEditingPessoa] = useState<PessoaDTO | null>(null);
  const [formData, setFormData] = useState<PessoaFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<
    Partial<Record<keyof PessoaFormValues, string>>
  >({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const {
    data: pessoas = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["pessoas", eventoId],
    queryFn: () => fetchPessoas(eventoId),
  });

  const createMutation = useMutation({
    mutationFn: async (payload: PessoaFormValues) => {
      const res = await fetch(eventoApi(eventoId, "/pessoas"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Erro ao adicionar pessoa.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pessoas"] });
      toast.success("Pessoa adicionada à estadia!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível adicionar a pessoa.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: PessoaFormValues;
    }) => {
      const res = await fetch(eventoApi(eventoId, `/pessoas/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Erro ao atualizar pessoa.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pessoas"] });
      toast.success("Dados de estadia atualizados!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível atualizar os dados.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(eventoApi(eventoId, `/pessoas/${id}`), {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Erro ao remover pessoa.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pessoas"] });
      toast.success("Pessoa removida da estadia!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível remover a pessoa.");
    },
  });

  const isMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  const pessoasDoDia = pessoas.filter((p) =>
    pessoaParticipaNoDia(p, activeTab, dias),
  );

  const tabOptions = dias.map((dia) => ({
    value: dia,
    label: formatarDia(dia),
    badge: pessoas.filter((p) => pessoaParticipaNoDia(p, dia, dias)).length,
  }));
  const opcoesDia = dias.map((dia) => ({
    value: dia,
    label: formatarDia(dia),
  }));

  function handleOpenCreate() {
    setEditingPessoa(null);
    setFormData({
      ...EMPTY_FORM,
      diaChegada: activeTab,
      diaSaida: activeTab,
    });
    setErrors({});
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function handleOpenEdit(pessoa: PessoaDTO) {
    setEditingPessoa(pessoa);
    setFormData({
      nome: pessoa.nome,
      diaChegada: pessoa.diaChegada,
      horarioChegada: pessoa.horarioChegada,
      diaSaida: pessoa.diaSaida,
      horarioSaida: pessoa.horarioSaida,
      dormir: pessoa.dormir,
      valorPago: pessoa.valorPago,
      valorAPagar: pessoa.valorAPagar,
    });
    setErrors({});
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function resetModal() {
    setIsModalOpen(false);
    setEditingPessoa(null);
    setErrors({});
    setConfirmDelete(false);
  }

  function handleCloseModal() {
    if (isMutating) return;
    resetModal();
  }

  function handleFieldChange<K extends keyof PessoaFormValues>(
    field: K,
    value: PessoaFormValues[K],
  ) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = pessoaFormSchema.safeParse(formData);

    if (!parsed.success) {
      const fieldErrors: Partial<Record<keyof PessoaFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof PessoaFormValues | undefined;
        if (key && !fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      setErrors(fieldErrors);
      toast.warn("Verifique os campos destacados antes de salvar.");
      return;
    }

    if (editingPessoa) {
      updateMutation.mutate({ id: editingPessoa.id, payload: parsed.data });
    } else {
      createMutation.mutate(parsed.data);
    }
  }

  function handleDelete() {
    if (!editingPessoa) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteMutation.mutate(editingPessoa.id);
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
              Estadia
            </h1>
            <p className="text-sm text-gray-600">
              Pessoas presentes em cada dia do intervalo de chegada até saída.
              Clique em um card para editar ou excluir.
            </p>
          </div>

          {podeGerenciar && dias.length > 0 && (
            <Button type="button" onClick={handleOpenCreate}>
              + Adicionar pessoa
            </Button>
          )}
        </div>

        <AvisoSomenteLeitura />

        {dias.length === 0 && !isLoading && (
          <Card className="py-8 text-center text-sm text-gray-600">
            Defina as datas na página do evento. A estadia usa esses dias.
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
        )}

        {dias.length > 0 &&
          !isLoading &&
          !isError &&
          pessoasDoDia.length === 0 && (
            <Card className="space-y-3 py-10 text-center">
              <p className="text-sm text-gray-600">
                Nenhuma pessoa registrada para {formatarDia(activeTab)}.
              </p>
              {podeGerenciar && (
                <Button type="button" onClick={handleOpenCreate}>
                  Adicionar pessoa em {formatarDia(activeTab)}
                </Button>
              )}
            </Card>
          )}

        {dias.length > 0 &&
          !isLoading &&
          !isError &&
          pessoasDoDia.length > 0 && (
            <section
              aria-label={`Pessoas na estadia - ${formatarDia(activeTab)}`}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {pessoasDoDia.map((pessoa) => {
                const totalDias = contarDiasEstadia(pessoa, dias);

                return (
                  <Card
                    key={pessoa.id}
                    onClick={
                      podeGerenciar ? () => handleOpenEdit(pessoa) : undefined
                    }
                    className="flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-base font-semibold text-gray-900">
                          {pessoa.nome}
                        </h2>
                        <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                          {totalDias} {totalDias === 1 ? "dia" : "dias"}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs text-gray-600">
                        <p>
                          <strong className="text-gray-800">Chegada:</strong>{" "}
                          {formatarDia(pessoa.diaChegada)} às{" "}
                          {pessoa.horarioChegada}
                        </p>
                        <p>
                          <strong className="text-gray-800">Saída:</strong>{" "}
                          {formatarDia(pessoa.diaSaida)} às{" "}
                          {pessoa.horarioSaida}
                        </p>
                      </div>

                      <div>
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            pessoa.dormir
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {pessoa.dormir
                            ? "Vai dormir no local"
                            : "Não dorme no local"}
                        </span>
                      </div>
                      <AlteradoPor apelido={pessoa.alteradoPor} />
                    </div>

                    <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs">
                      <span className="text-gray-600">
                        Pago:{" "}
                        <strong className="text-emerald-700">
                          {formatCurrency(pessoa.valorPago)}
                        </strong>
                      </span>
                      <span className="text-gray-600">
                        A pagar:{" "}
                        <strong className="text-gray-900">
                          {formatCurrency(pessoa.valorAPagar)}
                        </strong>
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
          editingPessoa
            ? "Editar pessoa na estadia"
            : "Adicionar pessoa na estadia"
        }
        footer={
          <>
            {editingPessoa && (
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
              form="estadia-modal-form"
              isLoading={createMutation.isPending || updateMutation.isPending}
              disabled={isMutating}
            >
              {editingPessoa ? "Salvar alterações" : "Adicionar"}
            </Button>
          </>
        }
      >
        <form
          id="estadia-modal-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <TextField
            label="Nome"
            placeholder="Nome completo ou apelido"
            value={formData.nome}
            onChange={(e) => handleFieldChange("nome", e.target.value)}
            error={errors.nome}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Dia da chegada"
              options={opcoesDia}
              value={formData.diaChegada}
              onChange={(e) => handleFieldChange("diaChegada", e.target.value)}
              error={errors.diaChegada}
            />

            <TextField
              label="Horário de chegada"
              type="time"
              value={formData.horarioChegada}
              onChange={(e) =>
                handleFieldChange("horarioChegada", e.target.value)
              }
              error={errors.horarioChegada}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Dia da saída"
              options={opcoesDia}
              value={formData.diaSaida}
              onChange={(e) => handleFieldChange("diaSaida", e.target.value)}
              error={errors.diaSaida}
            />

            <TextField
              label="Horário de saída"
              type="time"
              value={formData.horarioSaida}
              onChange={(e) =>
                handleFieldChange("horarioSaida", e.target.value)
              }
              error={errors.horarioSaida}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Valor pago (R$)"
              type="number"
              step="0.01"
              min="0"
              value={formData.valorPago}
              onChange={(e) =>
                handleFieldChange(
                  "valorPago",
                  e.target.value as unknown as number,
                )
              }
              error={errors.valorPago}
            />

            <TextField
              label="Valor a pagar (R$)"
              type="number"
              step="0.01"
              min="0"
              value={formData.valorAPagar}
              onChange={(e) =>
                handleFieldChange(
                  "valorAPagar",
                  e.target.value as unknown as number,
                )
              }
              error={errors.valorAPagar}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 pt-1 select-none">
            <input
              type="checkbox"
              checked={formData.dormir}
              onChange={(e) => handleFieldChange("dormir", e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-sm font-medium text-gray-700">
              Vai dormir no local
            </span>
          </label>
        </form>
      </Modal>
    </main>
  );
}
