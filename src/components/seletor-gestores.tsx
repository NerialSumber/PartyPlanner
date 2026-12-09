import type { PerfilResumo } from "@/lib/evento-api";

export function SeletorGestores({
  perfis,
  selecionados,
  onChange,
  fixos,
  rotuloFixo,
}: {
  perfis: PerfilResumo[];
  selecionados: string[];
  onChange: (ids: string[]) => void;
  fixos: string[];
  rotuloFixo: string;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-gray-700">
        Quem pode gerenciar
      </legend>
      <div className="space-y-2 rounded-lg border border-gray-200 p-3">
        {perfis.map((perfil) => {
          const fixo = fixos.includes(perfil.id);
          const marcado = fixo || selecionados.includes(perfil.id);
          return (
            <label
              key={perfil.id}
              className="flex items-center gap-2 text-sm text-gray-800"
            >
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300 text-indigo-600"
                checked={marcado}
                disabled={fixo}
                onChange={(event) => {
                  if (fixo) return;
                  onChange(
                    event.target.checked
                      ? [...selecionados, perfil.id]
                      : selecionados.filter((id) => id !== perfil.id),
                  );
                }}
              />
              <span>
                {perfil.apelido}
                {fixo ? ` (${rotuloFixo})` : ""}
              </span>
            </label>
          );
        })}
      </div>
      <p className="text-xs text-gray-500">
        Só esses apelidos conseguem alterar cardápio, estadia, compras, caronas
        e o próprio evento.
      </p>
    </fieldset>
  );
}
