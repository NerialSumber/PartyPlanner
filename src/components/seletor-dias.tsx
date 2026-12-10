"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

export type DiaEdicao = {
  id: string;
  de: string | null;
  data: string;
};

export function dataDeHoje() {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

export function novoDia(data = ""): DiaEdicao {
  return { id: crypto.randomUUID(), de: null, data };
}

export function diasParaEdicao(dias: string[]): DiaEdicao[] {
  return dias.map((data) => ({ id: data, de: data, data }));
}

export function useDiaAtivo(dias: string[]) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const activeTab =
    escolhido && dias.includes(escolhido) ? escolhido : (dias[0] ?? "");
  return { activeTab, setActiveTab: setEscolhido };
}

export function SeletorDias({
  dias,
  onChange,
}: {
  dias: DiaEdicao[];
  onChange: (dias: DiaEdicao[]) => void;
}) {
  function alterar(id: string, data: string) {
    onChange(dias.map((dia) => (dia.id === id ? { ...dia, data } : dia)));
  }

  function remover(id: string) {
    onChange(dias.filter((dia) => dia.id !== id));
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-gray-700">
        Datas do evento
      </legend>
      <p className="text-xs text-gray-500">
        Cardápio, estadia e caronas usam estes dias. Pode ser qualquer
        quantidade.
      </p>
      <div className="space-y-2">
        {dias.map((dia, index) => (
          <div key={dia.id} className="flex items-center gap-2">
            <input
              type="date"
              aria-label={`Data ${index + 1}`}
              value={dia.data}
              onChange={(event) => alterar(dia.id, event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
            {dias.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => remover(dia.id)}
              >
                Remover
              </Button>
            )}
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => onChange([...dias, novoDia()])}
      >
        + Adicionar dia
      </Button>
    </fieldset>
  );
}
