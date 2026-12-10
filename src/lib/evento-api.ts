export function eventoApi(eventoId: string, path: string) {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `/api/eventos/${eventoId}${suffix}`;
}

export type PerfilResumo = {
  id: string;
  apelido: string;
};

export type EventoDTO = {
  id: string;
  nome: string;
  dias: string[];
  alteradoPor: string;
  criadoPor: PerfilResumo;
  gestores: PerfilResumo[];
  createdAt: string;
  updatedAt: string;
};
