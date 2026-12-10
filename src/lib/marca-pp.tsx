export function MarcaPP({ fontSize }: { fontSize: number }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#4f46e5",
        color: "#ffffff",
        fontSize,
        fontWeight: 700,
        letterSpacing: "-0.06em",
      }}
    >
      PP
    </div>
  );
}
