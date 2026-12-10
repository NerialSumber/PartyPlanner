"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { z } from "zod";
import { AlteradoPor } from "@/components/alterado-por";
import { AvisoSomenteLeitura } from "@/components/aviso-somente-leitura";
import { useEvento } from "@/components/evento-provider";
import { Button, Card, Modal, TextField } from "@/components/ui";
import { formatarDia } from "@/lib/datas";
import {
  centavosSemDono,
  cotasDoItem,
  reaisDeCentavos,
  resumoPorPessoa,
  subtotalCentavos,
  type ItemDivisivel,
} from "@/lib/divisao";
import { eventoApi } from "@/lib/evento-api";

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
  divididoPor?: { id: string; nome: string }[];
  divididoPorIds?: string[];
  alteradoPor?: string | null;
}

interface GastoDTO {
  id: string;
  nome: string;
  valor: number;
  pagoPor?: { id: string; nome: string }[];
  pagoPorIds?: string[];
  alteradoPor?: string | null;
}

const STATUS_LABEL: Record<StatusItem, string> = {
  COMPRAR: "Comprar",
  BUSCANDO: "Buscando",
  NO_CARRINHO: "No carrinho",
  COMPRADO: "Comprado",
};

const gastoFormSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do gasto."),
  valor: z.coerce.number().min(0, "O valor não pode ser negativo."),
});

type GastoFormValues = z.infer<typeof gastoFormSchema>;

const GASTO_VAZIO: GastoFormValues = { nome: "", valor: 0 };

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function idsDaDivisao(item: ItemFinanceiroDTO): string[] {
  if (item.divididoPorIds && item.divididoPorIds.length > 0) {
    return item.divididoPorIds;
  }
  if (item.divididoPor && item.divididoPor.length > 0) {
    return item.divididoPor.map((pessoa) => pessoa.id);
  }
  return [];
}

function idsDoGasto(gasto: GastoDTO): string[] {
  if (gasto.pagoPorIds && gasto.pagoPorIds.length > 0) {
    return gasto.pagoPorIds;
  }
  if (gasto.pagoPor && gasto.pagoPor.length > 0) {
    return gasto.pagoPor.map((pessoa) => pessoa.id);
  }
  return [];
}

function itemParaDivisao(item: ItemFinanceiroDTO): ItemDivisivel {
  return {
    id: item.id,
    nome: item.nome,
    quantidade: item.quantidade,
    preco: Number(item.preco || 0),
    divididoPorIds: idsDaDivisao(item),
    status: item.status,
  };
}

function gastoParaDivisao(gasto: GastoDTO): ItemDivisivel {
  return {
    id: gasto.id,
    nome: gasto.nome,
    quantidade: 1,
    preco: Number(gasto.valor || 0),
    divididoPorIds: idsDoGasto(gasto),
  };
}

function descreverDivisao(item: ItemDivisivel, pessoas: PessoaDTO[]) {
  const ids = [...new Set(item.divididoPorIds)];
  if (ids.length === 0) return "Sem dono";
  const nomes = ids
    .map((id) => pessoas.find((pessoa) => pessoa.id === id)?.nome)
    .filter((nome): nome is string => Boolean(nome));
  if (nomes.length <= 1) return `Só ${nomes[0] ?? "uma pessoa"} paga`;
  const cota = cotasDoItem(item)[0]?.centavos ?? 0;
  return `Dividido entre ${nomes.join(", ")} · ${formatCurrency(reaisDeCentavos(cota))} cada`;
}

function Esqueletos() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((n) => (
        <div
          key={n}
          className="h-32 animate-pulse rounded-xl border border-gray-200 bg-white p-4"
        />
      ))}
    </div>
  );
}

function SeletorQuemPaga({
  pessoas,
  selecionados,
  onChange,
}: {
  pessoas: PessoaDTO[];
  selecionados: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-gray-700">Quem paga</legend>
      <p className="text-xs text-gray-500">
        Uma pessoa paga sozinha. Várias pessoas dividem o valor em partes
        iguais. Sem marcação, o valor fica sem dono.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onChange(pessoas.map((pessoa) => pessoa.id))}
          disabled={pessoas.length === 0}
        >
          Dividir entre todos
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange([])}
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
                checked={selecionados.includes(pessoa.id)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...selecionados, pessoa.id]
                      : selecionados.filter((id) => id !== pessoa.id),
                  )
                }
              />
              {pessoa.nome}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function ResumoGastos({
  pessoas,
  itens,
  gastos,
  podeGerenciar,
  dividindo,
  onDividirTudo,
  onAbrirPessoa,
}: {
  pessoas: PessoaDTO[];
  itens: ItemDivisivel[];
  gastos: ItemDivisivel[];
  podeGerenciar: boolean;
  dividindo: boolean;
  onDividirTudo: () => void;
  onAbrirPessoa: (pessoa: PessoaDTO) => void;
}) {
  const resumos = resumoPorPessoa(pessoas, itens, gastos);
  const semDono = reaisDeCentavos(centavosSemDono([...itens, ...gastos]));

  return (
    <section aria-label="Quanto cada pessoa vai gastar" className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Quanto cada um vai gastar
          </h2>
          <p className="text-sm text-gray-600">
            A estadia entra no valor a pagar de cada pessoa. A lista de compras
            e os gastos adicionais entram na parte de quem foi marcado.
          </p>
        </div>
        {podeGerenciar && (
          <Button
            type="button"
            variant="secondary"
            onClick={onDividirTudo}
            isLoading={dividindo}
            disabled={
              pessoas.length === 0 ||
              (itens.length === 0 && gastos.length === 0)
            }
          >
            Dividir todos
          </Button>
        )}
      </div>

      {semDono > 0 && (
        <p className="text-sm text-amber-800">
          Ainda há {formatCurrency(semDono)} sem dono. Divida entre todo mundo
          ou marque quem paga em cada item e gasto.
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
                <ul className="space-y-0.5 text-xs text-gray-600">
                  <li>
                    Estadia{" "}
                    {formatCurrency(reaisDeCentavos(resumo.estadiaCentavos))}
                  </li>
                  <li>
                    Compras{" "}
                    {formatCurrency(reaisDeCentavos(resumo.comprasCentavos))}
                  </li>
                  <li>
                    Adicionais{" "}
                    {formatCurrency(reaisDeCentavos(resumo.gastosCentavos))}
                  </li>
                </ul>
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

async function fetchGastos(eventoId: string): Promise<GastoDTO[]> {
  const res = await fetch(eventoApi(eventoId, "/gastos"), {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Falha ao carregar gastos adicionais.");
  return res.json();
}

export default function FinanceiroPage() {
  const queryClient = useQueryClient();
  const { eventoId, podeGerenciar } = useEvento();

  const [selectedPessoa, setSelectedPessoa] = useState<PessoaDTO | null>(null);

  const [itemEmDivisao, setItemEmDivisao] = useState<ItemFinanceiroDTO | null>(
    null,
  );
  const [quemPagaItem, setQuemPagaItem] = useState<string[]>([]);

  const [gastoAberto, setGastoAberto] = useState(false);
  const [gastoEditando, setGastoEditando] = useState<GastoDTO | null>(null);
  const [gastoForm, setGastoForm] = useState<GastoFormValues>(GASTO_VAZIO);
  const [gastoErrors, setGastoErrors] = useState<
    Partial<Record<keyof GastoFormValues, string>>
  >({});
  const [quemPagaGasto, setQuemPagaGasto] = useState<string[]>([]);
  const [confirmDeleteGasto, setConfirmDeleteGasto] = useState(false);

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

  const {
    data: gastos = [],
    isLoading: isLoadingGastos,
    isError: isErrorGastos,
  } = useQuery({
    queryKey: ["gastos", eventoId],
    queryFn: () => fetchGastos(eventoId),
  });

  const itensDivisao = itens.map(itemParaDivisao);
  const gastosDivisao = gastos.map(gastoParaDivisao);

  const salvarDivisaoItem = useMutation({
    mutationFn: async () => {
      if (!itemEmDivisao) throw new Error("Item ausente.");
      const res = await fetch(
        eventoApi(eventoId, `/itens/${itemEmDivisao.id}`),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ divididoPorIds: quemPagaItem }),
        },
      );
      if (!res.ok) throw new Error("Erro ao marcar quem paga.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      toast.success("Quem paga o item foi atualizado.");
      setItemEmDivisao(null);
    },
    onError: () => {
      toast.error("Não foi possível marcar quem paga o item.");
    },
  });

  const criarGasto = useMutation({
    mutationFn: async (payload: GastoFormValues) => {
      const res = await fetch(eventoApi(eventoId, "/gastos"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, pagoPorIds: quemPagaGasto }),
      });
      if (!res.ok) throw new Error("Erro ao criar gasto.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gastos"] });
      toast.success("Gasto adicional adicionado.");
      fecharGasto();
    },
    onError: () => {
      toast.error("Não foi possível adicionar o gasto.");
    },
  });

  const atualizarGasto = useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: GastoFormValues;
    }) => {
      const res = await fetch(eventoApi(eventoId, `/gastos/${id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, pagoPorIds: quemPagaGasto }),
      });
      if (!res.ok) throw new Error("Erro ao atualizar gasto.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gastos"] });
      toast.success("Gasto adicional atualizado.");
      fecharGasto();
    },
    onError: () => {
      toast.error("Não foi possível atualizar o gasto.");
    },
  });

  const excluirGasto = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(eventoApi(eventoId, `/gastos/${id}`), {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Erro ao excluir gasto.");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gastos"] });
      toast.success("Gasto adicional excluído.");
      fecharGasto();
    },
    onError: () => {
      toast.error("Não foi possível excluir o gasto.");
    },
  });

  const dividirTudo = useMutation({
    mutationFn: async () => {
      const ids = pessoas.map((pessoa) => pessoa.id);
      const respostas = await Promise.all([
        ...itens.map((item) =>
          fetch(eventoApi(eventoId, `/itens/${item.id}`), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ divididoPorIds: ids }),
          }),
        ),
        ...gastos.map((gasto) =>
          fetch(eventoApi(eventoId, `/gastos/${gasto.id}`), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pagoPorIds: ids }),
          }),
        ),
      ]);
      if (respostas.some((res) => !res.ok)) {
        throw new Error("Erro ao dividir.");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["itens"] });
      queryClient.invalidateQueries({ queryKey: ["gastos"] });
      toast.success(
        "A lista de compras e os gastos adicionais foram divididos entre as pessoas.",
      );
    },
    onError: () => {
      toast.error("Não foi possível dividir tudo.");
    },
  });

  const salvandoGasto = criarGasto.isPending || atualizarGasto.isPending;
  const ocupadoGasto =
    salvandoGasto || excluirGasto.isPending || dividirTudo.isPending;

  const totalEstadiaPago = pessoas.reduce(
    (acc, pessoa) => acc + Number(pessoa.valorPago || 0),
    0,
  );
  const totalEstadiaAPagar = pessoas.reduce(
    (acc, pessoa) => acc + Number(pessoa.valorAPagar || 0),
    0,
  );
  const totalCompras = itensDivisao.reduce(
    (acc, item) => acc + Number(item.preco || 0) * Number(item.quantidade || 0),
    0,
  );
  const totalGastos = gastos.reduce(
    (acc, gasto) => acc + Number(gasto.valor || 0),
    0,
  );
  const semDonoCompras = reaisDeCentavos(centavosSemDono(itensDivisao));
  const semDonoGastos = reaisDeCentavos(centavosSemDono(gastosDivisao));

  function abrirDivisaoItem(item: ItemFinanceiroDTO) {
    setItemEmDivisao(item);
    setQuemPagaItem(idsDaDivisao(item));
  }

  function abrirNovoGasto() {
    setGastoAberto(true);
    setGastoEditando(null);
    setGastoForm(GASTO_VAZIO);
    setGastoErrors({});
    setQuemPagaGasto([]);
    setConfirmDeleteGasto(false);
  }

  function abrirGasto(gasto: GastoDTO) {
    setGastoAberto(true);
    setGastoEditando(gasto);
    setGastoForm({ nome: gasto.nome, valor: Number(gasto.valor || 0) });
    setGastoErrors({});
    setQuemPagaGasto(idsDoGasto(gasto));
    setConfirmDeleteGasto(false);
  }

  function fecharGasto() {
    setGastoAberto(false);
    setGastoEditando(null);
    setGastoErrors({});
    setQuemPagaGasto([]);
    setConfirmDeleteGasto(false);
  }

  function handleSubmitGasto(event: React.FormEvent) {
    event.preventDefault();
    const parsed = gastoFormSchema.safeParse(gastoForm);
    if (!parsed.success) {
      const fieldErrors: Partial<Record<keyof GastoFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof GastoFormValues | undefined;
        if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setGastoErrors(fieldErrors);
      toast.warn("Verifique os campos do gasto antes de salvar.");
      return;
    }

    if (gastoEditando) {
      atualizarGasto.mutate({ id: gastoEditando.id, payload: parsed.data });
    } else {
      criarGasto.mutate(parsed.data);
    }
  }

  function handleExcluirGasto() {
    if (!gastoEditando) return;
    if (!confirmDeleteGasto) {
      setConfirmDeleteGasto(true);
      return;
    }
    excluirGasto.mutate(gastoEditando.id);
  }

  const resumoSelecionado = selectedPessoa
    ? resumoPorPessoa([selectedPessoa], itensDivisao, gastosDivisao)[0]
    : null;

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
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
            As contas vêm da estadia, da lista de compras e dos gastos
            adicionais que você criar, como bebida.
          </p>
        </div>

        <ResumoGastos
          pessoas={pessoas}
          itens={itensDivisao}
          gastos={gastosDivisao}
          podeGerenciar={podeGerenciar}
          dividindo={dividirTudo.isPending}
          onDividirTudo={() => dividirTudo.mutate()}
          onAbrirPessoa={setSelectedPessoa}
        />

        <AvisoSomenteLeitura />

        <section aria-label="Estadia" className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-gray-900">Estadia</h2>
            <p className="text-sm text-gray-600">
              Valores de quem está no evento. Não faz parte da lista de compras.
            </p>
          </div>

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
                Total a pagar na estadia
              </span>
              <strong className="text-xl font-bold text-gray-900">
                {formatCurrency(totalEstadiaAPagar)}
              </strong>
            </Card>
          </div>

          {isLoadingPessoas ? (
            <Esqueletos />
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
                    <h3 className="text-base font-semibold text-gray-900">
                      {pessoa.nome}
                    </h3>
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

        <section aria-label="Lista de compras" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-gray-900">
                Lista de compras
              </h2>
              <p className="text-sm text-gray-600">
                Todos os itens da lista, comprados ou não. Marque quem paga
                sozinho ou quem divide. Novos itens entram pela lista de
                compras.
              </p>
            </div>
            <Link
              href={`/eventos/${eventoId}/compras`}
              className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
            >
              Abrir lista de compras
            </Link>
          </div>

          <Card>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="block text-xs text-gray-500">
                  Total da lista
                </span>
                <strong className="text-xl font-bold text-gray-900">
                  {formatCurrency(totalCompras)}
                </strong>
              </div>
              <div>
                <span className="block text-xs text-gray-500">
                  Ainda sem dono
                </span>
                <strong className="text-xl font-bold text-amber-700">
                  {formatCurrency(semDonoCompras)}
                </strong>
              </div>
            </div>
          </Card>

          {isLoadingItens ? (
            <Esqueletos />
          ) : isErrorItens ? (
            <Card className="space-y-3 py-8 text-center">
              <p className="text-sm font-medium text-red-600">
                Não foi possível carregar a lista de compras.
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
          ) : itens.length === 0 ? (
            <Card className="space-y-3 py-8 text-center">
              <p className="text-sm text-gray-600">
                Nenhum item na lista de compras.
              </p>
              <Link
                href={`/eventos/${eventoId}/compras`}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
              >
                Cadastrar item na lista de compras
              </Link>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {itens.map((item) => {
                const divisao = itemParaDivisao(item);
                const subtotal = reaisDeCentavos(subtotalCentavos(divisao));
                return (
                  <Card
                    key={item.id}
                    onClick={
                      podeGerenciar ? () => abrirDivisaoItem(item) : undefined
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
                        {STATUS_LABEL[item.status] ?? item.status}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600">
                      {descreverDivisao(divisao, pessoas)}
                    </p>
                    <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-sm">
                      <span className="text-xs text-gray-500">
                        {item.quantidade} ×{" "}
                        {formatCurrency(Number(item.preco || 0))}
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
        </section>

        <section aria-label="Gastos adicionais" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-gray-900">
                Gastos adicionais
              </h2>
              <p className="text-sm text-gray-600">
                Gastos que não estão na lista de compras. Crie quantos quiser,
                com o nome e o valor, e marque quem paga.
              </p>
            </div>
            {podeGerenciar && (
              <Button type="button" onClick={abrirNovoGasto}>
                Adicionar gasto
              </Button>
            )}
          </div>

          <Card>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="block text-xs text-gray-500">
                  Total dos gastos
                </span>
                <strong className="text-xl font-bold text-gray-900">
                  {formatCurrency(totalGastos)}
                </strong>
              </div>
              <div>
                <span className="block text-xs text-gray-500">
                  Ainda sem dono
                </span>
                <strong className="text-xl font-bold text-amber-700">
                  {formatCurrency(semDonoGastos)}
                </strong>
              </div>
            </div>
          </Card>

          {isLoadingGastos ? (
            <Esqueletos />
          ) : isErrorGastos ? (
            <Card className="space-y-3 py-8 text-center">
              <p className="text-sm font-medium text-red-600">
                Não foi possível carregar os gastos adicionais.
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  queryClient.invalidateQueries({ queryKey: ["gastos"] })
                }
              >
                Tentar novamente
              </Button>
            </Card>
          ) : gastos.length === 0 ? (
            <Card className="space-y-3 py-8 text-center">
              <p className="text-sm text-gray-600">
                Nenhum gasto adicional ainda.
              </p>
              {podeGerenciar && (
                <Button type="button" onClick={abrirNovoGasto}>
                  Adicionar gasto
                </Button>
              )}
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gastos.map((gasto) => {
                const divisao = gastoParaDivisao(gasto);
                return (
                  <Card
                    key={gasto.id}
                    onClick={
                      podeGerenciar ? () => abrirGasto(gasto) : undefined
                    }
                    className="flex flex-col justify-between gap-3"
                  >
                    <div>
                      <h3 className="text-base font-semibold text-gray-900">
                        {gasto.nome}
                      </h3>
                      <AlteradoPor apelido={gasto.alteradoPor} />
                    </div>
                    <p className="text-xs text-gray-600">
                      {descreverDivisao(divisao, pessoas)}
                    </p>
                    <div className="flex items-center justify-end border-t border-gray-100 pt-3">
                      <strong className="text-gray-900">
                        {formatCurrency(Number(gasto.valor || 0))}
                      </strong>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <Modal
        isOpen={Boolean(selectedPessoa && resumoSelecionado)}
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
        {selectedPessoa && resumoSelecionado && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Período: <strong>{formatarDia(selectedPessoa.diaChegada)}</strong>{" "}
              ({selectedPessoa.horarioChegada}) até{" "}
              <strong>{formatarDia(selectedPessoa.diaSaida)}</strong> (
              {selectedPessoa.horarioSaida}).
            </p>
            <p className="text-2xl font-bold text-indigo-700">
              {formatCurrency(reaisDeCentavos(resumoSelecionado.totalCentavos))}
            </p>
            <ul className="space-y-2 text-sm text-gray-700">
              <li className="flex justify-between gap-3">
                <span>Estadia a pagar</span>
                <strong>
                  {formatCurrency(
                    reaisDeCentavos(resumoSelecionado.estadiaCentavos),
                  )}
                </strong>
              </li>
              <li className="flex justify-between gap-3 text-emerald-700">
                <span>Já pagou na estadia</span>
                <strong>
                  {formatCurrency(
                    reaisDeCentavos(resumoSelecionado.pagoCentavos),
                  )}
                </strong>
              </li>
              <li className="flex justify-between gap-3">
                <span>Lista de compras</span>
                <strong>
                  {formatCurrency(
                    reaisDeCentavos(resumoSelecionado.comprasCentavos),
                  )}
                </strong>
              </li>
              <li className="flex justify-between gap-3">
                <span>Gastos adicionais</span>
                <strong>
                  {formatCurrency(
                    reaisDeCentavos(resumoSelecionado.gastosCentavos),
                  )}
                </strong>
              </li>
              {resumoSelecionado.linhas.map((linha) => (
                <li
                  key={`${linha.origem}-${linha.itemId}`}
                  className="flex justify-between gap-3"
                >
                  <span>
                    {linha.nome}
                    <span className="block text-xs text-gray-500">
                      {linha.origem === "gasto"
                        ? "Gasto adicional"
                        : "Lista de compras"}
                      {" · "}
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
              {resumoSelecionado.linhas.length === 0 && (
                <li className="text-xs text-gray-500">
                  Nenhum item ou gasto marcado para esta pessoa.
                </li>
              )}
            </ul>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(itemEmDivisao)}
        onClose={() => {
          if (salvarDivisaoItem.isPending) return;
          setItemEmDivisao(null);
        }}
        title={
          itemEmDivisao ? `Quem paga — ${itemEmDivisao.nome}` : "Quem paga"
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setItemEmDivisao(null)}
              disabled={salvarDivisaoItem.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="financeiro-divisao-item"
              isLoading={salvarDivisaoItem.isPending}
            >
              Salvar
            </Button>
          </>
        }
      >
        {itemEmDivisao && (
          <form
            id="financeiro-divisao-item"
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              salvarDivisaoItem.mutate();
            }}
          >
            <p className="text-sm text-gray-600">
              Total do item:{" "}
              <strong>
                {formatCurrency(
                  reaisDeCentavos(
                    subtotalCentavos(itemParaDivisao(itemEmDivisao)),
                  ),
                )}
              </strong>
              . O nome, a quantidade e o preço ficam na lista de compras.
            </p>
            <SeletorQuemPaga
              pessoas={pessoas}
              selecionados={quemPagaItem}
              onChange={setQuemPagaItem}
            />
          </form>
        )}
      </Modal>

      <Modal
        isOpen={gastoAberto}
        onClose={() => {
          if (ocupadoGasto) return;
          fecharGasto();
        }}
        title={gastoEditando ? "Editar gasto" : "Novo gasto"}
        footer={
          <>
            {gastoEditando && (
              <Button
                type="button"
                variant="danger"
                onClick={handleExcluirGasto}
                isLoading={excluirGasto.isPending}
                disabled={ocupadoGasto}
                className="mr-auto"
              >
                {confirmDeleteGasto ? "Confirmar exclusão" : "Excluir"}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={fecharGasto}
              disabled={ocupadoGasto}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="financeiro-gasto-form"
              isLoading={salvandoGasto}
              disabled={ocupadoGasto}
            >
              {gastoEditando ? "Salvar alterações" : "Salvar gasto"}
            </Button>
          </>
        }
      >
        <form
          id="financeiro-gasto-form"
          onSubmit={handleSubmitGasto}
          className="space-y-4"
        >
          <TextField
            label="Nome"
            placeholder="Ex: Bebida"
            value={gastoForm.nome}
            onChange={(event) => {
              setGastoForm((prev) => ({ ...prev, nome: event.target.value }));
              if (gastoErrors.nome) {
                setGastoErrors((prev) => ({ ...prev, nome: undefined }));
              }
            }}
            error={gastoErrors.nome}
          />
          <TextField
            label="Valor (R$)"
            type="number"
            step="0.01"
            min="0"
            value={gastoForm.valor}
            onChange={(event) => {
              setGastoForm((prev) => ({
                ...prev,
                valor: event.target.value as unknown as number,
              }));
              if (gastoErrors.valor) {
                setGastoErrors((prev) => ({ ...prev, valor: undefined }));
              }
            }}
            error={gastoErrors.valor}
          />
          <SeletorQuemPaga
            pessoas={pessoas}
            selecionados={quemPagaGasto}
            onChange={setQuemPagaGasto}
          />
        </form>
      </Modal>
    </main>
  );
}
