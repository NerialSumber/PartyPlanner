export type ItemDivisivel = {
  id: string;
  nome: string;
  quantidade: number;
  preco: number;
  divididoPorIds: string[];
  categoria?: string;
  status?: string;
};

export type PessoaGasto = {
  id: string;
  nome: string;
  valorAPagar: number;
  valorPago: number;
};

export type OrigemLinha = "compra" | "gasto";

export type LinhaGasto = {
  itemId: string;
  nome: string;
  centavos: number;
  sozinho: boolean;
  pessoas: number;
  origem: OrigemLinha;
};

export type ResumoPessoa = {
  pessoaId: string;
  nome: string;
  estadiaCentavos: number;
  pagoCentavos: number;
  comprasCentavos: number;
  gastosCentavos: number;
  totalCentavos: number;
  linhas: LinhaGasto[];
};

export function centavosDeReais(valor: number) {
  return Math.round(Number(valor || 0) * 100);
}

export function reaisDeCentavos(centavos: number) {
  return centavos / 100;
}

export function subtotalCentavos(item: { preco: number; quantidade: number }) {
  return Math.round(
    Number(item.preco || 0) * Number(item.quantidade || 0) * 100,
  );
}

export function partirCentavos(total: number, quantidade: number) {
  if (quantidade <= 0 || total <= 0) return [] as number[];
  const base = Math.floor(total / quantidade);
  let resto = total - base * quantidade;
  return Array.from({ length: quantidade }, () => {
    const parte = base + (resto > 0 ? 1 : 0);
    if (resto > 0) resto -= 1;
    return parte;
  });
}

export function cotasDoItem(item: ItemDivisivel) {
  const ids = [...new Set(item.divididoPorIds)].sort();
  const partes = partirCentavos(subtotalCentavos(item), ids.length);
  return ids.map((pessoaId, indice) => ({
    pessoaId,
    centavos: partes[indice] ?? 0,
  }));
}

function linhasDaPessoa(
  pessoaId: string,
  itens: ItemDivisivel[],
  origem: OrigemLinha,
) {
  const linhas: LinhaGasto[] = [];
  let centavos = 0;
  for (const item of itens) {
    const cota = cotasDoItem(item).find((parte) => parte.pessoaId === pessoaId);
    if (!cota) continue;
    centavos += cota.centavos;
    linhas.push({
      itemId: item.id,
      nome: item.nome,
      centavos: cota.centavos,
      sozinho: new Set(item.divididoPorIds).size === 1,
      pessoas: new Set(item.divididoPorIds).size,
      origem,
    });
  }
  return { centavos, linhas };
}

export function resumoPorPessoa(
  pessoas: PessoaGasto[],
  itens: ItemDivisivel[],
  gastos: ItemDivisivel[] = [],
): ResumoPessoa[] {
  return pessoas.map((pessoa) => {
    const compras = linhasDaPessoa(pessoa.id, itens, "compra");
    const extras = linhasDaPessoa(pessoa.id, gastos, "gasto");
    const estadiaCentavos = centavosDeReais(pessoa.valorAPagar);
    return {
      pessoaId: pessoa.id,
      nome: pessoa.nome,
      estadiaCentavos,
      pagoCentavos: centavosDeReais(pessoa.valorPago),
      comprasCentavos: compras.centavos,
      gastosCentavos: extras.centavos,
      totalCentavos: estadiaCentavos + compras.centavos + extras.centavos,
      linhas: [...compras.linhas, ...extras.linhas],
    };
  });
}

export function centavosSemDono(itens: ItemDivisivel[]) {
  return itens.reduce(
    (acc, item) =>
      item.divididoPorIds.length === 0 ? acc + subtotalCentavos(item) : acc,
    0,
  );
}
