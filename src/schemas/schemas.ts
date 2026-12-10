import { z } from "zod";

// ==========================================
// ENUMS COMPARTILHADOS
// ==========================================
export const StatusItemEnum = z.enum([
  "COMPRAR",
  "COMPRADO",
  "BUSCANDO",
  "NO_CARRINHO",
]);

export const DiaEventoEnum = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida.");

// ==========================================
// 1. ITEM / INGREDIENTE
// ==========================================
const itemFields = {
  nome: z.string().min(1, "O nome do item é obrigatório"),
  quantidade: z.coerce
    .number({ error: "Informe uma quantidade válida" })
    .positive("A quantidade deve ser maior que zero"),
  preco: z.coerce
    .number({ error: "Informe um preço válido" })
    .min(0, "O preço não pode ser negativo"),
  status: StatusItemEnum,
  buscadoPorId: z
    .string()
    .uuid("Selecione uma pessoa válida")
    .nullable()
    .optional(),
};

function refineItemBuscando(
  data: {
    status?: z.infer<typeof StatusItemEnum>;
    buscadoPorId?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  // Regra de negócio: status BUSCANDO exige a pessoa responsável
  if (data.status === "BUSCANDO" && !data.buscadoPorId) {
    ctx.addIssue({
      code: "custom",
      message: "Selecione quem está buscando este item",
      path: ["buscadoPorId"],
    });
  }
}

export const itemSchema = z
  .object({
    ...itemFields,
    status: StatusItemEnum.default("COMPRAR"),
  })
  .superRefine(refineItemBuscando);

export const updateItemSchema = z
  .object(itemFields)
  .partial()
  .superRefine(refineItemBuscando);

// ==========================================
// 2. PESSOA (ESTADIA)
// ==========================================
const pessoaFields = {
  nome: z.string().min(1, "O nome da pessoa é obrigatório"),
  diaChegada: DiaEventoEnum,
  horarioChegada: z.string().min(1, "Informe o horário de chegada"),
  diaSaida: DiaEventoEnum,
  horarioSaida: z.string().min(1, "Informe o horário de saída"),
  dormir: z.boolean(),
  valorPago: z.coerce.number().min(0, "O valor pago não pode ser negativo"),
  valorAPagar: z.coerce
    .number()
    .min(0, "O valor a pagar não pode ser negativo"),
};

function refineIntervaloEstadia(
  data: {
    diaChegada?: string;
    diaSaida?: string;
  },
  ctx: z.RefinementCtx,
) {
  if (data.diaChegada && data.diaSaida && data.diaSaida < data.diaChegada) {
    ctx.addIssue({
      code: "custom",
      message: "O dia de saída não pode ser anterior ao dia de chegada",
      path: ["diaSaida"],
    });
  }
}

export const pessoaSchema = z
  .object({
    ...pessoaFields,
    dormir: z.boolean().default(false),
    valorPago: z.coerce
      .number()
      .min(0, "O valor pago não pode ser negativo")
      .default(0),
    valorAPagar: z.coerce
      .number()
      .min(0, "O valor a pagar não pode ser negativo")
      .default(0),
  })
  .superRefine(refineIntervaloEstadia);

export const updatePessoaSchema = z
  .object(pessoaFields)
  .partial()
  .superRefine(refineIntervaloEstadia);

// ==========================================
// 3. CARRO (CARONAS)
// ==========================================
export const carroSchema = z.object({
  motorista: z.string().min(1, "O nome do motorista é obrigatório"),
  vagas: z.coerce
    .number({ error: "Informe o número de vagas" })
    .int("As vagas devem ser um número inteiro")
    .min(0, "O número de vagas não pode ser negativo"),
  saidaDia: DiaEventoEnum,
  saidaHora: z.string().min(1, "Informe o horário de saída"),
  passageirosIds: z.array(z.string().uuid()).default([]),
});

export const updateCarroSchema = carroSchema.partial();

// ==========================================
// 4. REFEIÇÃO (CARDÁPIO)
// ==========================================
export const refeicaoSchema = z.object({
  nome: z.string().min(1, "O nome da refeição é obrigatório"),
  dia: DiaEventoEnum,
  quantidadePessoas: z.coerce
    .number({ error: "Informe a quantidade de pessoas" })
    .int("Deve ser um número inteiro")
    .positive("Deve atender pelo menos 1 pessoa"),
  itensIds: z
    .array(z.string().uuid())
    .min(1, "Adicione pelo menos um ingrediente"),
});

export const updateRefeicaoSchema = refeicaoSchema.partial();

// ==========================================
// TIPOS INFERIDOS PARA O FRONTEND / BACKEND
// ==========================================
export type StatusItem = z.infer<typeof StatusItemEnum>;
export type DiaEvento = z.infer<typeof DiaEventoEnum>;
export type ItemInput = z.infer<typeof itemSchema>;
export type PessoaInput = z.infer<typeof pessoaSchema>;
export type CarroInput = z.infer<typeof carroSchema>;
export type RefeicaoInput = z.infer<typeof refeicaoSchema>;
