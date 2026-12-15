import { useState } from "react";
import { X } from "lucide-react";
import { useMessenger, type CharacterDraft } from "@/lib/messenger/store";

const races = ["Black", "White", "East Asian", "South Asian", "Southeast Asian", "Latino", "Middle Eastern", "Indigenous", "Pacific Islander", "Mixed"];

const empty: CharacterDraft = {
  gender: "",
  age: "25",
  heritage: "",
};

export function CharacterStudio() {
  const setCreating = useMessenger((s) => s.setCreating);
  const createCharacter = useMessenger((s) => s.createCharacter);
  const [draft, setDraft] = useState<CharacterDraft>(empty);
  const [leaving, setLeaving] = useState(false);
  const ready = draft.gender !== "" && draft.heritage !== "";

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
      <header className="flex shrink-0 items-center justify-between px-4 pt-4 pb-3">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Create a new Clone</p>
        <button type="button" onClick={() => setLeaving(true)} className="inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-medium text-muted">
          <X className="size-4" />
          Leave
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-8 px-5 py-4 pb-10">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Who are they?</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {["Woman", "Man"].map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, gender: option }))}
                  className={`h-11 rounded-2xl px-4 text-sm ${draft.gender === option ? "k-brand font-semibold" : "bg-surface"}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">How old are they?</h2>
            <p className="mt-2 text-2xl font-semibold">{draft.age}</p>
            <input
              type="range"
              min={18}
              max={99}
              value={draft.age}
              onChange={(e) => setDraft((d) => ({ ...d, age: e.target.value }))}
              className="mt-3 w-full accent-[#fd5d09]"
            />
            <div className="mt-1 flex justify-between text-xs text-muted">
              <span>18</span>
              <span>99</span>
            </div>
          </div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">What is their race?</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {races.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, heritage: option }))}
                  className={`h-11 rounded-2xl px-4 text-sm ${draft.heritage === option ? "k-brand font-semibold" : "bg-surface"}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={!ready}
            onClick={() => createCharacter(draft)}
            className="k-brand h-12 rounded-full text-sm font-semibold disabled:opacity-40"
          >
            Create character
          </button>
        </div>
      </div>
      {leaving ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center px-6">
          <button type="button" aria-label="Stay" className="absolute inset-0 bg-black/60" onClick={() => setLeaving(false)} />
          <div role="dialog" aria-modal="true" className="relative w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-xl">
            <p className="text-lg font-semibold leading-snug">Leave now? Your progress will be lost.</p>
            <div className="mt-5 flex flex-col gap-2">
              <button type="button" onClick={() => setCreating(false)} className="h-11 rounded-full bg-canvas text-sm font-semibold">
                Leave
              </button>
              <button type="button" onClick={() => setLeaving(false)} className="k-brand h-11 rounded-full text-sm font-semibold">
                Keep going
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
