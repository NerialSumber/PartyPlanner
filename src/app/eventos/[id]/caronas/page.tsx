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

interface PessoaResumo {
  id: string;
  nome: string;
}

interface CarroDTO {
  id: string;
  motorista: string;
  vagas: number;
  saidaDia: string;
  saidaHora: string;
  passageiros: PessoaResumo[];
  alteradoPor?: string | null;
}

const carroFormSchema = z.object({
  motorista: z.string().trim().min(1, "Informe o nome do motorista."),
  vagas: z.coerce
    .number()
    .int("O número de vagas deve ser inteiro.")
    .min(0, "As vagas sobrando não podem ser negativas."),
  saidaDia: z.string().min(1, "Escolha a data de saída."),
  saidaHora: z.string().trim().min(1, "Informe o horário de saída."),
  passageiroIds: z.array(z.string()),
});

type CarroFormValues = z.infer<typeof carroFormSchema>;

const EMPTY_FORM: CarroFormValues = {
  motorista: "",
  vagas: 3,
  saidaDia: "",
  saidaHora: "18:00",
  passageiroIds: [],
};

async function fetchCarros(eventoId: string): Promise<CarroDTO[]> {
  const res = await fetch(eventoApi(eventoId, "/carros"), {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Falha ao carregar as caronas.");
  return res.json();
}

async function fetchPessoas(eventoId: string): Promise<PessoaResumo[]> {
  const res = await fetch(eventoApi(eventoId, "/pessoas"), {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Falha ao carregar as pessoas.");
  return res.json();
}

export default function CaronasPage() {
  const queryClient = useQueryClient();
  const { eventoId, evento, podeGerenciar } = useEvento();
  const dias = evento?.dias ?? [];
  const { activeTab, setActiveTab } = useDiaAtivo(dias);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCarro, setEditingCarro] = useState<CarroDTO | null>(null);
  const [formData, setFormData] = useState<CarroFormValues>(EMPTY_FORM);
  const [selectedPassageiroId, setSelectedPassageiroId] = useState("");
  const [editingPassageiroIndex, setEditingPassageiroIndex] = useState<
    number | null
  >(null);
  const [replacementPassageiroId, setReplacementPassageiroId] = useState("");
  const [errors, setErrors] = useState<
    Partial<Record<keyof CarroFormValues, string>>
  >({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const {
    data: carros = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["carros", eventoId],
    queryFn: () => fetchCarros(eventoId),
  });

  const { data: pessoas = [] } = useQuery({
    queryKey: ["pessoas", eventoId],
    queryFn: () => fetchPessoas(eventoId),
  });

  const createMutation = useMutation({
    mutationFn: async (payload: CarroFormValues) => {
      const res = await fetch(eventoApi(eventoId, "/carros"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Erro ao cadastrar carro.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["carros"] });
      toast.success("Carona cadastrada com sucesso!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível cadastrar a carona.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: CarroFormValues;
    }) => {
      const res = await fetch(eventoApi(eventoId, `/carros/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Erro ao atualizar carona.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["carros"] });
      toast.success("Carona atualizada com sucesso!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível atualizar a carona.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(eventoApi(eventoId, `/carros/${id}`), {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Erro ao excluir carona.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["carros"] });
      toast.success("Carona excluída com sucesso!");
      resetModal();
    },
    onError: () => {
      toast.error("Não foi possível excluir a carona.");
    },
  });

  const isMutating =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending;

  const carrosDoDia = carros.filter((c) => c.saidaDia === activeTab);

  const tabOptions = dias.map((dia) => ({
    value: dia,
    label: formatarDia(dia),
    badge: carros.filter((c) => c.saidaDia === dia).length,
  }));
  const opcoesDia = dias.map((dia) => ({
    value: dia,
    label: formatarDia(dia),
  }));

  function getPessoaNome(id: string): string {
    return (
      pessoas.find((p) => p.id === id)?.nome ??
      editingCarro?.passageiros.find((p) => p.id === id)?.nome ??
      "Pessoa"
    );
  }

  function resetPassageiroSubstates() {
    setSelectedPassageiroId("");
    setEditingPassageiroIndex(null);
    setReplacementPassageiroId("");
  }

  function handleOpenCreate() {
    setEditingCarro(null);
    setFormData({
      ...EMPTY_FORM,
      saidaDia: activeTab,
    });
    resetPassageiroSubstates();
    setErrors({});
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function handleOpenEdit(carro: CarroDTO) {
    setEditingCarro(carro);
    setFormData({
      motorista: carro.motorista,
      vagas: carro.vagas,
      saidaDia: carro.saidaDia,
      saidaHora: carro.saidaHora,
      passageiroIds: carro.passageiros.map((p) => p.id),
    });
    resetPassageiroSubstates();
    setErrors({});
    setConfirmDelete(false);
    setIsModalOpen(true);
  }

  function resetModal() {
    setIsModalOpen(false);
    setEditingCarro(null);
    resetPassageiroSubstates();
    setErrors({});
    setConfirmDelete(false);
  }

  function handleCloseModal() {
    if (isMutating) return;
    resetModal();
  }

  function handleFieldChange<K extends keyof CarroFormValues>(
    field: K,
    value: CarroFormValues[K],
  ) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function handleAddPassageiro() {
    if (!selectedPassageiroId) return;
    if (formData.passageiroIds.includes(selectedPassageiroId)) {
      toast.warn("Essa pessoa já está na lista de passageiros deste carro.");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      passageiroIds: [...prev.passageiroIds, selectedPassageiroId],
    }));
    setSelectedPassageiroId("");
  }

  function handleStartEditPassageiro(index: number) {
    setEditingPassageiroIndex(index);
    setReplacementPassageiroId(formData.passageiroIds[index] ?? "");
  }

  function handleSavePassageiroEdit(index: number) {
    if (!replacementPassageiroId) return;
    const duplicate = formData.passageiroIds.some(
      (id, idx) => id === replacementPassageiroId && idx !== index,
    );
    if (duplicate) {
      toast.warn("Essa pessoa já consta como passageiro neste carro.");
      return;
    }

    setFormData((prev) => {
      const updated = [...prev.passageiroIds];
      updated[index] = replacementPassageiroId;
      return { ...prev, passageiroIds: updated };
    });
    setEditingPassageiroIndex(null);
    setReplacementPassageiroId("");
  }

  function handleRemovePassageiro(index: number) {
    setFormData((prev) => ({
      ...prev,
      passageiroIds: prev.passageiroIds.filter((_, idx) => idx !== index),
    }));
    if (editingPassageiroIndex === index) {
      setEditingPassageiroIndex(null);
      setReplacementPassageiroId("");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = carroFormSchema.safeParse(formData);

    if (!parsed.success) {
      const fieldErrors: Partial<Record<keyof CarroFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof CarroFormValues | undefined;
        if (key && !fieldErrors[key]) {
          fieldErrors[key] = issue.message;
        }
      }
      setErrors(fieldErrors);
      toast.warn("Verifique os campos destacados antes de salvar.");
      return;
    }

    if (editingCarro) {
      updateMutation.mutate({ id: editingCarro.id, payload: parsed.data });
    } else {
      createMutation.mutate(parsed.data);
    }
  }

  function handleDelete() {
    if (!editingCarro) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteMutation.mutate(editingCarro.id);
  }

  const availablePassageiroOptions = pessoas
    .filter((p) => !formData.passageiroIds.includes(p.id))
    .map((p) => ({ value: p.id, label: p.nome }));

  const replacementOptions = pessoas.map((p) => ({
    value: p.id,
    label: p.nome,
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
              Caronas
            </h1>
            <p className="text-sm text-gray-600">
              Carros por dia com vagas sobrando e passageiros. Clique em um card
              para gerenciar o carro e sua lista de passageiros.
            </p>
          </div>

          {podeGerenciar && dias.length > 0 && (
            <Button type="button" onClick={handleOpenCreate}>
              + Novo carro
            </Button>
          )}
        </div>

        <AvisoSomenteLeitura />

        {dias.length === 0 && !isLoading && (
          <Card className="py-8 text-center text-sm text-gray-600">
            Defina as datas na página do evento. As caronas usam esses dias.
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
              Não foi possível carregar as caronas.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                queryClient.invalidateQueries({ queryKey: ["carros"] })
              }
            >
              Tentar novamente
            </Button>
          </Card>
        )}

        {dias.length > 0 &&
          !isLoading &&
          !isError &&
          carrosDoDia.length === 0 && (
            <Card className="space-y-3 py-10 text-center">
              <p className="text-sm text-gray-600">
                Nenhum carro cadastrado para {formatarDia(activeTab)}.
              </p>
              {podeGerenciar && (
                <Button type="button" onClick={handleOpenCreate}>
                  Adicionar carro em {formatarDia(activeTab)}
                </Button>
              )}
            </Card>
          )}

        {dias.length > 0 &&
          !isLoading &&
          !isError &&
          carrosDoDia.length > 0 && (
            <section
              aria-label={`Caronas - ${formatarDia(activeTab)}`}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {carrosDoDia.map((carro) => (
                <Card
                  key={carro.id}
                  onClick={
                    podeGerenciar ? () => handleOpenEdit(carro) : undefined
                  }
                  className="flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="block text-[11px] font-medium tracking-wide text-gray-400 uppercase">
                          Motorista
                        </span>
                        <h2 className="text-base font-semibold text-gray-900">
                          {carro.motorista}
                        </h2>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          carro.vagas > 0
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {carro.vagas}{" "}
                        {carro.vagas === 1 ? "vaga sobrando" : "vagas sobrando"}
                      </span>
                    </div>

                    <p className="text-xs text-gray-600">
                      <strong className="text-gray-800">Saída:</strong>{" "}
                      {formatarDia(carro.saidaDia)} às {carro.saidaHora}
                    </p>

                    <div className="space-y-1.5">
                      <p className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                        Passageiros ({carro.passageiros.length})
                      </p>
                      {carro.passageiros.length === 0 ? (
                        <p className="text-xs text-gray-400 italic">
                          Nenhum passageiro alocado
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {carro.passageiros.map((passageiro) => (
                            <span
                              key={passageiro.id}
                              className="rounded-md bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-800"
                            >
                              {passageiro.nome}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <AlteradoPor apelido={carro.alteradoPor} />
                  <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs font-medium text-indigo-600">
                    <span>{formatarDia(carro.saidaDia)}</span>
                    <span>
                      {podeGerenciar
                        ? "Gerenciar carro / passageiros"
                        : "Somente consulta"}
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
        title={editingCarro ? "Editar carro e passageiros" : "Novo carro"}
        size="lg"
        footer={
          <>
            {editingCarro && (
              <Button
                type="button"
                variant="danger"
                onClick={handleDelete}
                isLoading={deleteMutation.isPending}
                disabled={isMutating}
                className="mr-auto"
              >
                {confirmDelete ? "Confirmar exclusão" : "Excluir carro"}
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
              form="carro-modal-form"
              isLoading={createMutation.isPending || updateMutation.isPending}
              disabled={isMutating}
            >
              {editingCarro ? "Salvar alterações" : "Criar carro"}
            </Button>
          </>
        }
      >
        <form
          id="carro-modal-form"
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              label="Motorista"
              placeholder="Nome do motorista"
              value={formData.motorista}
              onChange={(e) => handleFieldChange("motorista", e.target.value)}
              error={errors.motorista}
            />

            <TextField
              label="Vagas sobrando"
              type="number"
              min="0"
              step="1"
              value={formData.vagas}
              onChange={(e) =>
                handleFieldChange("vagas", e.target.value as unknown as number)
              }
              error={errors.vagas}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Dia da saída"
              options={opcoesDia}
              value={formData.saidaDia}
              onChange={(e) => handleFieldChange("saidaDia", e.target.value)}
              error={errors.saidaDia}
            />

            <TextField
              label="Horário de saída"
              type="time"
              value={formData.saidaHora}
              onChange={(e) => handleFieldChange("saidaHora", e.target.value)}
              error={errors.saidaHora}
            />
          </div>

          <div className="space-y-3 border-t border-gray-200 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">
                Passageiros do carro ({formData.passageiroIds.length})
              </h3>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Select
                  label="Adicionar passageiro"
                  placeholder="Selecione uma pessoa"
                  options={availablePassageiroOptions}
                  value={selectedPassageiroId}
                  onChange={(e) => setSelectedPassageiroId(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={handleAddPassageiro}
                disabled={!selectedPassageiroId || isMutating}
              >
                + Adicionar
              </Button>
            </div>

            {formData.passageiroIds.length === 0 ? (
              <p className="py-2 text-xs text-gray-500">
                Nenhum passageiro na lista deste carro.
              </p>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {formData.passageiroIds.map((passageiroId, index) => {
                  const isEditingThis = editingPassageiroIndex === index;
                  const nomeAtual = getPessoaNome(passageiroId);

                  return (
                    <Card
                      key={`${passageiroId}-${index}`}
                      className="bg-gray-50/70 p-3! shadow-none!"
                    >
                      {isEditingThis ? (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                          <div className="flex-1">
                            <Select
                              label="Alterar passageiro"
                              options={replacementOptions}
                              value={replacementPassageiroId}
                              onChange={(e) =>
                                setReplacementPassageiroId(e.target.value)
                              }
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleSavePassageiroEdit(index)}
                            >
                              Salvar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setEditingPassageiroIndex(null);
                                setReplacementPassageiroId("");
                              }}
                            >
                              Cancelar
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-gray-900">
                            {nomeAtual}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleStartEditPassageiro(index)}
                            >
                              Editar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => handleRemovePassageiro(index)}
                            >
                              Remover
                            </Button>
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </form>
      </Modal>
    </main>
  );
}
