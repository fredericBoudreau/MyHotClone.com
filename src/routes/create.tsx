import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";

export const Route = createFileRoute("/create")({
  component: CreatePage,
});

const STEPS = ["Basics", "Likeness", "Voice", "Access", "Review"];
const CATEGORIES = ["Conversation", "Creative", "Nightlife", "Culinary", "Mentorship"];
const TAG_PRESETS = ["literary", "late-night", "calm", "direct", "visual", "playful", "quiet", "musical", "refined", "witty", "kinetic", "warm", "dry", "honest", "precise", "evening"];
const SEEDS = [
  { name: "Lena Voss", look: "Lounge, low light", front: "/kupies/maya.jpg", side: "/kupies/aria.jpg", expression: "/kupies/luna.jpg" },
  { name: "Ari Moreau", look: "Dusk rooftop", front: "/kupies/aria.jpg", side: "/kupies/luna.jpg", expression: "/kupies/maya.jpg" },
  { name: "Mira Chen", look: "Piano room", front: "/kupies/luna.jpg", side: "/kupies/maya.jpg", expression: "/kupies/aria.jpg" },
  { name: "Julien Hart", look: "Wine cellar", front: "/kupies/priya.jpg", side: "/kupies/sofia.jpg", expression: "/kupies/emma.jpg" },
  { name: "Noa Ellison", look: "Rehearsal day", front: "/kupies/sofia.jpg", side: "/kupies/emma.jpg", expression: "/kupies/priya.jpg" },
  { name: "Sable Quinn", look: "Recording booth", front: "/kupies/emma.jpg", side: "/kupies/priya.jpg", expression: "/kupies/sofia.jpg" },
  { name: "Elise Navarro", look: "After service", front: "/kupies/maya.jpg", side: "/kupies/priya.jpg", expression: "/kupies/sofia.jpg" },
  { name: "Theo Lang", look: "Loft daylight", front: "/kupies/aria.jpg", side: "/kupies/emma.jpg", expression: "/kupies/luna.jpg" },
];

type Draft = {
  name: string;
  age: number;
  category: string;
  bio: string;
  tags: string[];
  personality: string;
  seedIndex: number;
  approved: boolean;
  upload: string | null;
  speakingStyle: string;
  boundaries: string;
  phrases: string;
  voiceFile: string | null;
  price: number;
  messageLimit: string;
  imagesEnabled: boolean;
};

const defaultDraft: Draft = {
  name: "",
  age: 27,
  category: "Conversation",
  bio: "",
  tags: [],
  personality: "",
  seedIndex: 0,
  approved: false,
  upload: null,
  speakingStyle: "",
  boundaries: "No graphic sexual content. Do not agree to meet offline. End the thread if it turns cruel.",
  phrases: "",
  voiceFile: null,
  price: 2.4,
  messageLimit: "none",
  imagesEnabled: true,
};

function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem("kupidz-create-draft");
    return raw ? { ...defaultDraft, ...JSON.parse(raw) } : defaultDraft;
  } catch {
    return defaultDraft;
  }
}

function saveDraft(draft: Draft) {
  localStorage.setItem("kupidz-create-draft", JSON.stringify(draft));
}

function CreatePage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(defaultDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [publishing, setPublishing] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [addingSocial, setAddingSocial] = useState(false);

  useEffect(() => {
    setDraft(loadDraft());
  }, []);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  function update(partial: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...partial }));
  }

  function validate(s: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (draft.name.trim().length < 2) e.name = "Name must be at least 2 characters.";
      if (draft.age < 18 || draft.age > 99) e.age = "Clones are 18–99.";
      if (draft.bio.trim().length < 24) e.bio = "Write at least one clear sentence.";
      if (draft.tags.length < 1) e.tags = "Choose at least one tag.";
      if (draft.personality.trim().length < 40) e.personality = "Give them a temperament, not a label.";
    }
    if (s === 1) {
      if (!draft.approved) e.approved = "Approve the likeness before publishing.";
    }
    if (s === 2) {
      if (draft.speakingStyle.trim().length < 12) e.speakingStyle = "Describe how they speak.";
      if (draft.boundaries.trim().length < 12) e.boundaries = "Set boundaries.";
      if (!draft.phrases.trim()) e.phrases = "Add one line they would actually say.";
    }
    return e;
  }

  function next() {
    const e = validate(step);
    if (Object.keys(e).length) {
      setErrors(e);
      return;
    }
    setErrors({});
    setStep((s) => Math.min(s + 1, 4));
  }

  function publish() {
    for (let i = 0; i < 5; i++) {
      const e = validate(i);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(i);
        return;
      }
    }
    setPublishing(true);
    setTimeout(() => {
      const id = `${draft.name.toLowerCase().replace(/\s+/g, "-").slice(0, 20)}-${Math.random().toString(36).slice(2, 6)}`;
      const seed = SEEDS[draft.seedIndex];
      const clone = {
        id,
        name: draft.name,
        age: draft.age,
        bio: draft.bio,
        tags: draft.tags,
        category: draft.category,
        personality: draft.personality,
        speakingStyle: draft.speakingStyle,
        boundaries: draft.boundaries,
        phrases: draft.phrases.split("\n").filter(Boolean),
        creator: "You",
        price: draft.price,
        messageLimit: draft.messageLimit,
        imagesEnabled: draft.imagesEnabled,
        popularity: 1,
        createdAt: new Date().toISOString(),
        lookLabel: draft.upload ? "Your upload" : seed.look,
        front: draft.upload || seed.front,
        side: draft.upload || seed.side,
        expression: draft.upload || seed.expression,
        owned: true,
      };
      const clones = JSON.parse(localStorage.getItem("kupidz-clones") || "[]");
      clones.push(clone);
      localStorage.setItem("kupidz-clones", JSON.stringify(clones));
      localStorage.removeItem("kupidz-create-draft");
      navigate({ to: `/clone/${id}` });
    }, 500);
  }

  function addTag(tag: string) {
    const t = tag.toLowerCase().trim();
    if (!t || draft.tags.includes(t) || draft.tags.length >= 6) return;
    update({ tags: [...draft.tags, t] });
    setTagInput("");
  }

  const seed = SEEDS[draft.seedIndex];

  return (
    <div className="min-h-dvh bg-[#090908] text-[#f6f3ee]" style={{ fontFamily: "Outfit, sans-serif" }}>
      <div className="mx-auto flex max-w-[1024px]">
        <aside className="sticky top-0 hidden h-dvh w-[200px] shrink-0 flex-col border-r border-[#2c2926] p-6 md:flex">
          <p className="text-xs uppercase tracking-[0.18em] text-[#6f6a64]">New clone</p>
          <h2 className="mt-2 text-lg" style={{ fontFamily: "Newsreader, serif" }}>Step {step + 1} of 5</h2>
          <nav className="mt-6 flex flex-col gap-1">
            {STEPS.map((label, i) => (
              <button
                key={label}
                type="button"
                disabled={i > step}
                onClick={() => i <= step && setStep(i)}
                className={`flex h-11 items-center gap-2 rounded-xl px-3 text-left text-sm ${i === step ? "bg-[#1c1b19]" : i < step ? "text-[#a39e96]" : "text-[#6f6a64]"}`}
              >
                <span className="w-4">{i < step ? "✓" : i + 1}</span>
                {label}
              </button>
            ))}
          </nav>
        </aside>

        <main className="min-h-dvh flex-1 pb-24">
          <div className="flex h-1 gap-1 p-4 md:hidden">
            {STEPS.map((_, i) => (
              <div key={i} className={`h-full flex-1 rounded-full ${i <= step ? "bg-[#f3eee6]" : "bg-[#2c2926]"}`} />
            ))}
          </div>

          <div className="mx-auto max-w-xl px-6 py-8">
            {step === 0 ? (
              <Step1 draft={draft} update={update} errors={errors} tagInput={tagInput} setTagInput={setTagInput} addTag={addTag} />
            ) : step === 1 ? (
              <Step2 draft={draft} update={update} errors={errors} seed={seed} rendering={rendering} setRendering={setRendering} />
            ) : step === 2 ? (
              <Step3 draft={draft} update={update} errors={errors} />
            ) : step === 3 ? (
              <Step4 draft={draft} update={update} />
            ) : (
              <Step5 draft={draft} seed={seed} onEdit={setStep} />
            )}
          </div>
        </main>
      </div>

      <footer className="fixed right-0 bottom-0 left-0 flex h-16 items-center justify-between border-t border-[#2c2926] bg-[#090908] px-6">
        {step > 0 ? (
          <button type="button" onClick={() => setStep((s) => s - 1)} className="h-11 rounded-xl px-5 text-sm">Back</button>
        ) : <span />}
        {step < 4 ? (
          <button type="button" onClick={next} className="h-11 rounded-xl bg-[#f3eee6] px-6 text-sm font-medium text-[#161513] active:scale-[0.98]">Continue</button>
        ) : (
          <button type="button" onClick={publish} disabled={publishing} className="h-11 rounded-xl bg-[#f3eee6] px-6 text-sm font-medium text-[#161513] active:scale-[0.98]">
            {publishing ? "Publishing…" : "Publish clone"}
          </button>
        )}
      </footer>
    </div>
  );
}

function Field({ label, tip, counter, error, children }: { label: string; tip?: string; counter?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="mb-2 flex items-center justify-between">
        <label className="text-sm font-medium">{label}</label>
        {counter ? <span className="text-xs text-[#6f6a64]">{counter}</span> : null}
      </div>
      {children}
      {tip ? <p className="mt-1 text-xs text-[#6f6a64]">{tip}</p> : null}
      {error ? <p className="mt-1 text-xs text-[#c45c4a]">{error}</p> : null}
    </div>
  );
}

function Step1({ draft, update, errors, tagInput, setTagInput, addTag }: { draft: Draft; update: (p: Partial<Draft>) => void; errors: Record<string, string>; tagInput: string; setTagInput: (s: string) => void; addTag: (t: string) => void }) {
  return (
    <>
      <p className="mb-6 text-sm text-[#a39e96]">The public card. Keep it specific enough that a stranger knows who they are about to message.</p>
      <div className="flex gap-4">
        <div className="flex-1">
          <Field label="Name" tip="The name fans will see. It does not have to be your legal name." error={errors.name}>
            <input value={draft.name} onChange={(e) => update({ name: e.target.value })} placeholder="Lena Voss" className="h-12 w-full rounded-2xl border border-[#2c2926] bg-[#141311] px-4 text-base outline-none" />
          </Field>
        </div>
        <div className="w-24">
          <Field label="Age" tip="Clones on MyHotClone are adults. 18 is the floor." error={errors.age}>
            <input value={draft.age} onChange={(e) => update({ age: parseInt(e.target.value.replace(/\D/g, "").slice(0, 2)) || 18 })} className="h-12 w-full rounded-2xl border border-[#2c2926] bg-[#141311] px-4 text-base outline-none" />
          </Field>
        </div>
      </div>
      <Field label="Category" tip="Where the clone sits in Discover. Pick the room, not every interest.">
        <select value={draft.category} onChange={(e) => update({ category: e.target.value })} className="h-12 w-full rounded-2xl border border-[#2c2926] bg-[#141311] px-4 text-base outline-none">
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Short bio" tip="One or two sentences. This is the line under the name." counter={`${draft.bio.length}/180`} error={errors.bio}>
        <textarea value={draft.bio} onChange={(e) => update({ bio: e.target.value.slice(0, 180) })} placeholder="Late-night novelist who answers slowly and remembers the detail." rows={3} className="w-full rounded-2xl border border-[#2c2926] bg-[#141311] p-4 text-base outline-none" />
      </Field>
      <Field label="Tags" tip="Up to six. Fans filter the marketplace with these." error={errors.tags}>
        <div className="mb-2 flex flex-wrap gap-2">
          {TAG_PRESETS.map((tag) => (
            <button key={tag} type="button" onClick={() => draft.tags.includes(tag) ? update({ tags: draft.tags.filter((t) => t !== tag) }) : addTag(tag)} className={`h-9 rounded-full px-3 text-sm ${draft.tags.includes(tag) ? "bg-[#f3eee6] text-[#161513]" : "border border-[#2c2926]"}`}>
              {tag}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addTag(tagInput)} placeholder="Add a tag" className="h-11 flex-1 rounded-2xl border border-[#2c2926] bg-[#141311] px-4 text-sm outline-none" />
          <button type="button" onClick={() => addTag(tagInput)} className="h-11 rounded-2xl bg-[#f3eee6] px-4 text-sm text-[#161513]">Add</button>
        </div>
      </Field>
      <Field label="Personality summary" tip="Temperament, not a résumé. What they notice, what they refuse to perform." counter={`${draft.personality.length}/600`} error={errors.personality}>
        <textarea value={draft.personality} onChange={(e) => update({ personality: e.target.value.slice(0, 600) })} placeholder="Measured and a little severe. She will not fill a silence just to be liked." rows={4} className="w-full rounded-2xl border border-[#2c2926] bg-[#141311] p-4 text-base outline-none" />
      </Field>
    </>
  );
}

function Step2({ draft, update, errors, seed, rendering, setRendering }: { draft: Draft; update: (p: Partial<Draft>) => void; errors: Record<string, string>; seed: typeof SEEDS[0]; rendering: boolean; setRendering: (b: boolean) => void }) {
  const img = draft.upload || seed.front;
  return (
    <>
      <p className="mb-6 text-sm text-[#a39e96]">Approve a sheet before the clone can be published. Studio studies are demo references. Use a likeness you have rights to.</p>
      <div className={`relative mb-4 grid grid-cols-3 gap-3 ${rendering ? "opacity-50" : ""}`}>
        {["Front", "Side", "Expression"].map((label, i) => (
          <div key={label} className="overflow-hidden rounded-2xl border border-[#2c2926]">
            <img src={draft.upload || [seed.front, seed.side, seed.expression][i]} alt="" className="aspect-[2/3] w-full object-cover" />
            <p className="py-2 text-center text-xs text-[#a39e96]">{draft.upload ? ["Upload", "Crop", "Detail"][i] : label}</p>
          </div>
        ))}
        {rendering ? <div className="absolute inset-0 flex items-center justify-center text-sm">Rendering study…</div> : null}
      </div>
      <p className="mb-4 text-xs text-[#6f6a64]">{draft.upload ? "Using your upload. Side and expression stay the same file." : seed.look}</p>
      <div className="mb-4 flex gap-2 overflow-x-auto">
        {SEEDS.map((s, i) => (
          <button key={s.name} type="button" onClick={() => update({ seedIndex: i, approved: false, upload: null })} className={`h-20 w-14 shrink-0 overflow-hidden rounded-lg border-2 ${i === draft.seedIndex && !draft.upload ? "border-[#f3eee6]" : "border-transparent"}`}>
            <img src={s.front} alt="" className="size-full object-cover" />
          </button>
        ))}
      </div>
      <div className="flex gap-3">
        <button type="button" onClick={() => { setRendering(true); setTimeout(() => { update({ seedIndex: (draft.seedIndex + 1) % SEEDS.length, approved: false, upload: null }); setRendering(false); }, 700); }} className="h-11 rounded-xl border border-[#2c2926] px-4 text-sm">Regenerate</button>
        <label className="flex h-11 cursor-pointer items-center rounded-xl border border-[#2c2926] px-4 text-sm">
          Upload reference
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => update({ upload: r.result as string, approved: false }); r.readAsDataURL(f); }} />
        </label>
        {draft.approved ? (
          <span className="flex h-11 items-center text-sm text-[#8aa384]">Likeness approved</span>
        ) : (
          <button type="button" onClick={() => update({ approved: true })} className="h-11 rounded-xl bg-[#f3eee6] px-4 text-sm text-[#161513]">Approve look</button>
        )}
      </div>
      {errors.approved ? <p className="mt-2 text-xs text-[#c45c4a]">{errors.approved}</p> : null}
    </>
  );
}

function Step3({ draft, update, errors }: { draft: Draft; update: (p: Partial<Draft>) => void; errors: Record<string, string> }) {
  return (
    <>
      <p className="mb-6 text-sm text-[#a39e96]">How they speak, what they will not do, and a few lines in their mouth. A voice file is preview-only.</p>
      <Field label="Speaking style" tip="Cadence, warmth, habits. Not a list of topics." error={errors.speakingStyle}>
        <textarea value={draft.speakingStyle} onChange={(e) => update({ speakingStyle: e.target.value })} placeholder="Short sentences. Dry. Never uses pet names." rows={3} className="w-full rounded-2xl border border-[#2c2926] bg-[#141311] p-4 text-base outline-none" />
      </Field>
      <Field label="Boundaries" tip="The clone should be able to repeat this when a request goes too far." error={errors.boundaries}>
        <textarea value={draft.boundaries} onChange={(e) => update({ boundaries: e.target.value })} rows={3} className="w-full rounded-2xl border border-[#2c2926] bg-[#141311] p-4 text-base outline-none" />
      </Field>
      <Field label="Example phrases" tip="Three lines is enough. The chat uses them when someone opens a thread." error={errors.phrases}>
        <textarea value={draft.phrases} onChange={(e) => update({ phrases: e.target.value })} placeholder={"Start with the detail, not the greeting.\nI remember what you don't repeat."} rows={3} className="w-full rounded-2xl border border-[#2c2926] bg-[#141311] p-4 text-base outline-none" />
      </Field>
      <div className="rounded-2xl border border-dashed border-[#2c2926] p-4">
        <p className="text-sm font-medium">Voice sample</p>
        <p className="mt-1 text-xs text-[#6f6a64]">Optional. Stored as a filename on this device only. Nothing is uploaded.</p>
        {draft.voiceFile ? (
          <div className="mt-3 flex h-8 items-end gap-0.5">
            {Array.from({ length: 20 }).map((_, i) => <div key={i} className="w-1 rounded-full bg-[#f3eee6]" style={{ height: `${20 + Math.random() * 80}%` }} />)}
          </div>
        ) : (
          <label className="mt-3 flex h-16 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#2c2926] text-sm text-[#6f6a64]">
            Drop audio or click
            <input type="file" accept="audio/*" className="sr-only" onChange={(e) => update({ voiceFile: e.target.files?.[0]?.name || null })} />
          </label>
        )}
      </div>
    </>
  );
}

function Step4({ draft, update }: { draft: Draft; update: (p: Partial<Draft>) => void }) {
  const youKeep = draft.price * 0.8;
  const platform = draft.price * 0.2;
  return (
    <>
      <p className="mb-6 text-sm text-[#a39e96]">Billing is simulated. The split is real enough to read before you publish.</p>
      <Field label="Message price" tip="What a fan pays per message in this demo.">
        <div className="flex items-center gap-4">
          <input type="range" min="0.5" max="12" step="0.1" value={draft.price} onChange={(e) => update({ price: parseFloat(e.target.value) })} className="flex-1" />
          <span className="text-sm">${draft.price.toFixed(2)}</span>
        </div>
      </Field>
      <div className="mb-6 rounded-2xl border border-[#2c2926] p-4">
        <div className="flex justify-between py-2"><span>Fan pays</span><span>${draft.price.toFixed(2)}</span></div>
        <div className="flex justify-between py-2"><span>You keep · 80%</span><span>${youKeep.toFixed(2)}</span></div>
        <div className="flex justify-between py-2"><span>Platform</span><span>${platform.toFixed(2)}</span></div>
      </div>
      <Field label="Message limit">
        <div className="flex gap-2">
          {[{ id: "none", label: "No daily cap" }, { id: "50", label: "50 messages / day" }, { id: "200", label: "200 messages / day" }].map((opt) => (
            <button key={opt.id} type="button" onClick={() => update({ messageLimit: opt.id })} className={`h-11 flex-1 rounded-xl text-sm ${draft.messageLimit === opt.id ? "bg-[#f3eee6] text-[#161513]" : "border border-[#2c2926]"}`}>{opt.label}</button>
          ))}
        </div>
      </Field>
      <div className="flex items-center justify-between rounded-2xl border border-[#2c2926] p-4">
        <div>
          <p className="text-sm font-medium">Image requests</p>
          <p className="text-xs text-[#6f6a64]">Fans can ask for an approved frame in chat.</p>
        </div>
        <button type="button" onClick={() => update({ imagesEnabled: !draft.imagesEnabled })} className={`h-7 w-12 rounded-full p-1 ${draft.imagesEnabled ? "bg-[#f3eee6]" : "bg-[#2c2926]"}`}>
          <span className={`block size-5 rounded-full bg-[#161513] transition-transform ${draft.imagesEnabled ? "translate-x-5" : ""}`} />
        </button>
      </div>
    </>
  );
}

function Step5({ draft, seed, onEdit }: { draft: Draft; seed: typeof SEEDS[0]; onEdit: (s: number) => void }) {
  const img = draft.upload || seed.front;
  const reply = draft.phrases.split("\n").filter(Boolean)[0] || draft.personality.slice(0, 100);
  return (
    <>
      <p className="mb-6 text-sm text-[#a39e96]">Read it the way a fan will. Edit any step before it goes live.</p>
      <p className="mb-4 text-xs text-[#6f6a64]">This is an AI clone. It is not the creator, and it cannot meet you offline.</p>
      <div className="mb-4 flex gap-4 rounded-2xl border border-[#2c2926] p-4">
        <img src={img} alt="" className="aspect-[3/4] w-[140px] rounded-xl object-cover" />
        <div>
          <h3 className="text-xl" style={{ fontFamily: "Newsreader, serif" }}>{draft.name || "Untitled"}</h3>
          <p className="text-sm text-[#a39e96]">{draft.age} · {draft.category} · You</p>
          <p className="mt-2 text-sm">{draft.bio}</p>
          <p className="mt-2 text-sm">${draft.price.toFixed(2)} / message</p>
        </div>
      </div>
      <div className="mb-6 flex gap-4 text-sm">
        <button type="button" onClick={() => onEdit(0)} className="underline">Edit basics</button>
        <button type="button" onClick={() => onEdit(1)} className="underline">Edit likeness</button>
        <button type="button" onClick={() => onEdit(2)} className="underline">Edit voice</button>
        <button type="button" onClick={() => onEdit(3)} className="underline">Edit access</button>
      </div>
      <div className="mb-6 rounded-2xl border border-[#2c2926] p-4">
        <p className="mb-2 text-xs text-[#6f6a64]">Sample thread</p>
        <div className="mb-2 ml-auto w-fit rounded-2xl bg-[#1c1b19] px-4 py-2 text-sm">What are you like when someone messages you?</div>
        <div className="w-fit rounded-2xl border border-[#2c2926] px-4 py-2 text-sm">{reply}</div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[draft.upload || seed.front, draft.upload || seed.side, draft.upload || seed.expression].map((src, i) => (
          <img key={i} src={src} alt="" className="aspect-[2/3] rounded-2xl object-cover" />
        ))}
      </div>
    </>
  );
}
