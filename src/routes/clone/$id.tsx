import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/clone/$id")({
  component: ClonePage,
});

function ClonePage() {
  const { id } = Route.useParams();
  const clones = JSON.parse(localStorage.getItem("kupidz-clones") || "[]");
  const clone = clones.find((c: { id: string }) => c.id === id);

  if (!clone) {
    return <div className="flex min-h-dvh items-center justify-center bg-[#090908] text-[#f6f3ee]">Clone not found</div>;
  }

  const reply = clone.phrases?.[0] || clone.personality?.slice(0, 100) || "";

  return (
    <div className="min-h-dvh bg-[#090908] text-[#f6f3ee]" style={{ fontFamily: "Outfit, sans-serif" }}>
      <div className="mx-auto max-w-xl px-6 py-12">
        <div className="mb-6 flex gap-4 rounded-2xl border border-[#2c2926] p-4">
          <img src={clone.front} alt="" className="aspect-[3/4] w-[140px] rounded-xl object-cover" />
          <div>
            <h1 className="text-2xl" style={{ fontFamily: "Newsreader, serif" }}>{clone.name}</h1>
            <p className="text-sm text-[#a39e96]">{clone.age} · {clone.category} · {clone.creator}</p>
            <p className="mt-2 text-sm">{clone.bio}</p>
            <p className="mt-2 text-sm">${clone.price.toFixed(2)} / message</p>
          </div>
        </div>
        <div className="mb-6 rounded-2xl border border-[#2c2926] p-4">
          <p className="text-xs text-[#6f6a64]">Boundaries</p>
          <p className="mt-1 text-sm">{clone.boundaries}</p>
        </div>
        <div className="mb-6 rounded-2xl border border-[#2c2926] p-4">
          <p className="mb-2 text-xs text-[#6f6a64]">Sample</p>
          <div className="mb-2 ml-auto w-fit rounded-2xl bg-[#1c1b19] px-4 py-2 text-sm">What are you like when someone messages you?</div>
          <div className="w-fit rounded-2xl border border-[#2c2926] px-4 py-2 text-sm">{reply}</div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[clone.front, clone.side, clone.expression].map((src: string, i: number) => (
            <img key={i} src={src} alt="" className="aspect-[2/3] rounded-2xl object-cover" />
          ))}
        </div>
      </div>
    </div>
  );
}
