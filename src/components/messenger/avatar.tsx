import { Users } from "lucide-react";
import { personById, type Tint } from "@/lib/messenger/model";

const tintClass: Record<Tint, string> = {
  accent: "bg-accent text-accent-ink",
  ink: "bg-ink text-accent-ink",
  stone: "bg-bubble text-ink",
};

export function Avatar({
  personId,
  group,
  size = "md",
  online,
  name,
}: {
  personId?: string;
  group?: boolean;
  size?: "sm" | "md" | "hd" | "lg";
  online?: boolean;
  name?: string;
}) {
  const person = personId ? personById(personId) : undefined;
  const box = size === "lg" ? "size-20 text-2xl" : size === "hd" ? "size-16 text-lg" : size === "sm" ? "size-8 text-xs" : "size-12 text-base";
  const dot = size === "lg" || size === "hd" ? "size-4 border-2" : "size-3 border-2";

  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={`inline-flex items-center justify-center rounded-full font-semibold ${box} ${
          group ? "bg-ink text-accent-ink" : tintClass[person?.tint ?? "stone"]
        }`}
      >
        {group ? <Users className="size-5" strokeWidth={2} /> : initials(person?.name ?? name ?? "?")}
      </span>
      {online ? (
        <span className={`absolute right-0 bottom-0 rounded-full border-surface bg-online ${dot}`} />
      ) : null}
    </span>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? "?").toUpperCase();
}
