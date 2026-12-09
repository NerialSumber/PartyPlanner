export function AlteradoPor({ apelido }: { apelido?: string | null }) {
  if (!apelido) return null;

  return (
    <p className="text-xs text-gray-500">
      Última alteração:{" "}
      <span className="font-medium text-gray-700">{apelido}</span>
    </p>
  );
}
