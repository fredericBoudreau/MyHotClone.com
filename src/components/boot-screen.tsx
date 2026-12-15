import { useEffect, useState } from "react";

export function BootScreen() {
  const [phase, setPhase] = useState<"on" | "off" | "gone">("on");

  useEffect(() => {
    const fade = window.setTimeout(() => setPhase("off"), 200);
    const done = window.setTimeout(() => setPhase("gone"), 350);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(done);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      aria-hidden
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        background: "var(--color-canvas)",
        opacity: phase === "off" ? 0 : 1,
        transition: "opacity 220ms ease",
        pointerEvents: "auto",
      }}
    >
      <img src="/logo.png" alt="" width={72} height={72} style={{ width: 72, height: 72, objectFit: "contain" }} />
      <p style={{ margin: 0, fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif", fontSize: 28, fontWeight: 700, letterSpacing: "-0.04em", color: "var(--color-ink)" }}>
        MyHotClone
      </p>
      <span
        style={{
          width: 22,
          height: 22,
          marginTop: 8,
          borderRadius: "999px",
          border: "2px solid var(--color-line)",
          borderTopColor: "#FFC000",
          animation: "k-boot-spin 0.7s linear infinite",
        }}
      />
      <style>{`@keyframes k-boot-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}