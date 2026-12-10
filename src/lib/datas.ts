import { z } from "zod";

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export function dataValida(valor: string) {
  if (!DATA_ISO.test(valor)) return false;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return (
    data.getUTCFullYear() === ano &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === dia
  );
}

export const dataIsoSchema = z
  .string()
  .refine(dataValida, "Informe uma data válida.");

export function formatarDia(iso: string) {
  if (!dataValida(iso)) return iso;
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  const semana = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    timeZone: "UTC",
  }).format(data);
  const numero = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(data);
  return `${semana} ${numero}`;
}

export function resumirDias(dias: string[]) {
  if (dias.length === 0) return "Nenhuma data";
  return dias.map((dia) => formatarDia(dia)).join(", ");
}

export function ordenarDias(dias: string[]) {
  return [...dias].sort();
}
