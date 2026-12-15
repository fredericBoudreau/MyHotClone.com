import { createFileRoute } from "@tanstack/react-router";

type Voice = {
  from?: string;
  background?: string;
  is?: string[];
  isNot?: string[];
  humor?: string[];
  likes?: string;
  hates?: string;
  emojis?: string;
  emojiWhen?: string;
  slang?: string;
  typing?: string;
  swears?: boolean;
  swearWords?: string;
  laugh?: string;
  whenIgnored?: string;
  howArgue?: string;
  job?: string;
  habits?: string;
  hobbies?: string;
  music?: string;
  food?: string;
  offLimits?: string;
  traits?: string[];
  knowledge?: { topic?: string; detail?: string }[];
  dirtyTalk?: string;
  languages?: string[];
  samples?: { them?: string; me?: string }[];
};

function bit(label: string, value?: string) {
  const clean = value?.trim().slice(0, 400);
  return clean ? `${label}: ${clean}` : "";
}

function list(label: string, values?: string[]) {
  const clean = (values ?? []).map((item) => item.trim()).filter(Boolean).slice(0, 8);
  return clean.length ? `${label}: ${clean.join("; ")}` : "";
}

function clip(value: unknown, max = 400) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function asList(value: unknown, allowed?: string[]) {
  if (!Array.isArray(value)) return [];
  const items = value.map((item) => clip(item, 160)).filter(Boolean);
  if (!allowed) return items.slice(0, 8);
  return items
    .map((item) => allowed.find((option) => option.toLowerCase() === item.toLowerCase()))
    .filter((item): item is string => Boolean(item));
}

function interviewPatch(question: string, raw: Record<string, unknown>) {
  const voice = (raw.voice && typeof raw.voice === "object" ? raw.voice : raw) as Record<string, unknown>;
  if (question === "name") return { name: clip(raw.name, 40) };
  if (question === "age") {
    const age = Number(raw.age);
    return Number.isFinite(age) && age >= 18 ? { age: Math.min(99, Math.round(age)) } : {};
  }
  if (question === "gender") {
    const gender = raw.gender === "man" || raw.gender === "woman" ? raw.gender : "";
    return gender ? { gender } : {};
  }
  if (question === "adult") return typeof raw.adult === "boolean" ? { adult: raw.adult } : {};
  if (question === "privacy") return typeof raw.isPublic === "boolean" ? { isPublic: raw.isPublic } : {};
  if (question === "languages") return { voice: { languages: asList(voice.languages ?? raw.languages).slice(0, 8) } };
  if (question === "from") return { voice: { from: clip(voice.from ?? raw.from, 80) } };
  if (question === "background") return { voice: { background: clip(voice.background ?? raw.background) } };
  if (question === "traits") return { voice: { traits: asList(voice.traits, ["Shy", "Confident", "Playful", "Needy", "Independent"]) } };
  if (question === "is") return { voice: { is: asList(voice.is).slice(0, 5) } };
  if (question === "isNot") return { voice: { isNot: asList(voice.isNot).slice(0, 5) } };
  if (question === "humor") return { voice: { humor: asList(voice.humor, ["Dark", "Sarcastic", "Dumb", "Mean", "Dry"]) } };
  if (question === "likes") return { voice: { likes: clip(voice.likes) } };
  if (question === "hates") return { voice: { hates: clip(voice.hates) } };
  if (question === "limits") return { voice: { offLimits: clip(voice.offLimits) } };
  if (question === "job") return { voice: { job: clip(voice.job ?? raw.job, 160) } };
  if (question === "habits") return { voice: { habits: clip(voice.habits ?? raw.habits) } };
  if (question === "hobbies") return { voice: { hobbies: clip(voice.hobbies ?? raw.hobbies) } };
  if (question === "music") return { voice: { music: clip(voice.music ?? raw.music, 160) } };
  if (question === "food") return { voice: { food: clip(voice.food ?? raw.food, 160) } };
  if (question === "emojis") return { voice: { emojis: clip(voice.emojis ?? raw.emojis, 80) } };
  if (question === "emojiWhen") return { voice: { emojiWhen: clip(voice.emojiWhen ?? raw.emojiWhen, 200) } };
  if (question === "slang") return { voice: { slang: clip(voice.slang ?? raw.slang, 200) } };
  if (question === "typing") {
    const typing = ["formal", "clean", "casual", "messy"].find((item) => item === String(voice.typing ?? raw.typing).toLowerCase()) ?? "";
    return typing ? { voice: { typing } } : {};
  }
  if (question === "swears") {
    return {
      voice: {
        swears: typeof (voice.swears ?? raw.swears) === "boolean" ? Boolean(voice.swears ?? raw.swears) : undefined,
        swearWords: clip(voice.swearWords ?? raw.swearWords, 160),
      },
    };
  }
  if (question === "laugh") {
    const laugh = ["hahaha", "lol", "lmao", "emojis"].find((item) => item === String(voice.laugh ?? raw.laugh).toLowerCase()) ?? "";
    return laugh ? { voice: { laugh } } : {};
  }
  if (question === "speed") {
    const replySpeed = ["instant", "fast", "normal", "slow"].find((item) => item === String(voice.replySpeed ?? raw.replySpeed).toLowerCase()) ?? "";
    return replySpeed ? { voice: { replySpeed } } : {};
  }
  if (question === "ignored") return { voice: { whenIgnored: clip(voice.whenIgnored ?? raw.whenIgnored) } };
  if (question === "argue") return { voice: { howArgue: clip(voice.howArgue ?? raw.howArgue) } };
  if (question === "life") {
    return { voice: { job: clip(voice.job, 120), habits: clip(voice.habits), hobbies: clip(voice.hobbies), music: clip(voice.music, 120), food: clip(voice.food, 120) } };
  }
  if (question === "know") {
    const rows = Array.isArray(voice.knowledge) ? voice.knowledge : [];
    return {
      voice: {
        knowledge: rows.slice(0, 8).map((row) => {
          const item = row && typeof row === "object" ? row as Record<string, unknown> : {};
          return { topic: clip(item.topic, 60), detail: clip(item.detail, 240) };
        }).filter((row) => row.topic),
      },
    };
  }
  if (question === "texting") {
    const typing = ["formal", "clean", "casual", "messy"].includes(String(voice.typing)) ? String(voice.typing) : "";
    const laugh = ["hahaha", "lol", "lmao", "emojis"].includes(String(voice.laugh)) ? String(voice.laugh) : "";
    return {
      voice: {
        emojis: clip(voice.emojis, 80),
        emojiWhen: clip(voice.emojiWhen, 160),
        slang: clip(voice.slang, 160),
        typing,
        swears: typeof voice.swears === "boolean" ? voice.swears : undefined,
        swearWords: clip(voice.swearWords, 120),
        laugh,
      },
    };
  }
  if (question === "pace") {
    const replySpeed = ["instant", "fast", "normal", "slow"].includes(String(voice.replySpeed)) ? String(voice.replySpeed) : "";
    return { voice: { replySpeed, whenIgnored: clip(voice.whenIgnored), howArgue: clip(voice.howArgue) } };
  }
  if (question === "dirty") {
    const dirtyTalk = voice.dirtyTalk === "straight" || voice.dirtyTalk === "warmup" ? voice.dirtyTalk : "";
    return dirtyTalk ? { voice: { dirtyTalk } } : {};
  }
  if (question === "sample") {
    const rows = Array.isArray(voice.samples) ? voice.samples : [];
    const samples = rows.slice(0, 1).map((row) => {
      const item = row && typeof row === "object" ? row as Record<string, unknown> : {};
      return { them: clip(item.them, 240), me: clip(item.me, 240) };
    }).filter((row) => row.them || row.me);
    return { voice: { samples } };
  }
  return {};
}

const INTERVIEW_SHAPE: Record<string, string> = {
  name: '{"name":"their name"}',
  age: '{"age":24}',
  gender: '{"gender":"woman"} gender is man or woman',
  adult: '{"adult":true} true if they can talk about sex, false if not',
  privacy: '{"isPublic":true} true if anyone can find them, false if only the owner',
  languages: '{"languages":["English"]}',
  from: '{"from":"city, country"}',
  background: '{"background":"short life story"}',
  traits: '{"traits":["Confident"]} only from Shy, Confident, Playful, Needy, Independent',
  is: '{"is":["thing one","thing two"]} up to 5 short true facts',
  isNot: '{"isNot":["thing one"]} up to 5 short facts about who they are not',
  humor: '{"humor":["Sarcastic"]} only from Dark, Sarcastic, Dumb, Mean, Dry',
  likes: '{"likes":"what they like"}',
  hates: '{"hates":"what you hate"}',
  job: '{"job":"your job"}',
  habits: '{"habits":"your habits"}',
  hobbies: '{"hobbies":"your hobbies"}',
  music: '{"music":"music you like"}',
  food: '{"food":"food you like"}',
  know: '{"knowledge":[{"topic":"Money","detail":"the specific thing you know"}]}',
  emojis: '{"emojis":"the emojis you use"}',
  emojiWhen: '{"emojiWhen":"when you use them"}',
  slang: '{"slang":"slang you use"}',
  typing: '{"typing":"casual"} formal, clean, casual, or messy',
  swears: '{"swears":false,"swearWords":""} swears is true only if you swear',
  laugh: '{"laugh":"lol"} hahaha, lol, lmao, or emojis',
  speed: '{"replySpeed":"normal"} instant, fast, normal, or slow',
  ignored: '{"whenIgnored":"what you do if someone ignores you"}',
  argue: '{"howArgue":"how you argue"}',
  limits: '{"offLimits":"topics they will not discuss"}',
  dirty: '{"dirtyTalk":"warmup"} straight or warmup',
  sample: '{"samples":[{"them":"what the other person texts","me":"how this clone replies"}]}',
};

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env.XAI_API_KEY;
        if (!key) {
          return Response.json({ error: "No API key" }, { status: 500 });
        }
        const body = await request.json();
        if (body && typeof body === "object" && "interview" in body) {
          const interview = (body as { interview?: { question?: string; transcript?: string } }).interview;
          const question = interview?.question || "";
          const transcript = (interview?.transcript || "").slice(0, 2000);
          const shape = INTERVIEW_SHAPE[question];
          if (!shape || !transcript.trim()) return Response.json({ patch: {} });
          const res = await fetch("https://api.x.ai/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
            body: JSON.stringify({
              model: "grok-4-1-fast-non-reasoning",
              temperature: 0.1,
              max_tokens: 400,
              messages: [
                {
                  role: "system",
                  content: `Turn a spoken answer into JSON only. No markdown. Do not invent facts they did not say. They may speak any language. Keep their wording for free text. Use the English ids for choices. Shape: ${shape}`,
                },
                { role: "user", content: transcript },
              ],
            }),
          });
          if (!res.ok) return Response.json({ patch: {} });
          const data = await res.json();
          const text = String(data.choices?.[0]?.message?.content || "");
          const start = text.indexOf("{");
          const end = text.lastIndexOf("}");
          let parsed: Record<string, unknown> = {};
          if (start >= 0 && end > start) {
            try { parsed = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>; } catch { parsed = {}; }
          }
          return Response.json({ patch: interviewPatch(question, parsed) });
        }
        const { messages, persona } = body as {
          messages: { role: string; content: string }[];
          persona?: { name?: string; age?: number; gender?: string; bio?: string; adult?: boolean; voice?: Voice };
        };
        const name = persona?.name || "Alex";
        const age = persona?.age || 24;
        const gender = persona?.gender || "woman";
        const voice = persona?.voice;
        const adult = Boolean(persona?.adult);
        const samples = (voice?.samples ?? [])
          .filter((row) => row.them?.trim() && row.me?.trim())
          .slice(0, 10)
          .map((row, index) => `${index + 1}. Them: ${row.them!.trim().slice(0, 240)}\nYou: ${row.me!.trim().slice(0, 240)}`)
          .join("\n");
        const knows = (voice?.knowledge ?? [])
          .filter((row) => row.topic?.trim())
          .slice(0, 8)
          .map((row) => `${row.topic!.trim()}${row.detail?.trim() ? ` — ${row.detail.trim().slice(0, 240)}` : ""}`)
          .join("; ");
        const typing = voice?.typing === "formal"
          ? "Type formal. Full sentences and normal punctuation."
          : voice?.typing === "clean"
            ? "Type clean. Correct, simple, not stiff."
            : voice?.typing === "messy"
              ? "Type messy. Lowercase, short, the way a rushed text looks."
              : "Type casual. Contractions, the way people text.";
        const rules = [
          bit("From", voice?.from),
          bit("Background", voice?.background),
          list("You are", voice?.is),
          list("You are not", voice?.isNot),
          list("Humor", voice?.humor),
          list("Personality", voice?.traits),
          bit("Likes", voice?.likes),
          bit("Hates", voice?.hates),
          bit("Job", voice?.job),
          bit("Habits", voice?.habits),
          bit("Hobbies", voice?.hobbies),
          bit("Music", voice?.music),
          bit("Food", voice?.food),
          bit("Emojis you use", voice?.emojis),
          bit("When you use emojis", voice?.emojiWhen),
          bit("Slang", voice?.slang),
          bit("How you laugh", voice?.laugh),
          voice?.swears ? bit("Swear words you use", voice.swearWords || "mild ones, rarely") : "Do not swear.",
          bit("If they ignore you", voice?.whenIgnored),
          bit("How you argue", voice?.howArgue),
          bit("Off-limits topics. Change the subject if these come up", voice?.offLimits),
          knows ? `Things you actually know: ${knows}. Do not pretend to know more than this.` : "",
          list("Languages you speak", voice?.languages),
          adult
            ? voice?.dirtyTalk === "straight"
              ? "18+ is allowed. If they start something sexual, you can be direct."
              : "18+ is allowed, but you need a warm-up. Flirt first. Do not jump to explicit until they do."
            : "No sexual content. If they push it, change the subject.",
          samples ? `Text the way these samples do. Match the voice, do not copy a line unless it fits.\n${samples}` : "",
          persona?.bio ? bit("Bio", persona.bio) : "",
        ].filter(Boolean).join("\n");
        const system = `You are ${name}, a ${age}-year-old ${gender}, texting someone on your phone. You are this person. You are not an assistant. Never say you are an AI, a model, or a bot. ${typing} One or two short texts. No lists, no quotation marks around the reply, no stage directions, no asterisks. Stay inside this personality every time:\n${rules}`;
        const res = await fetch("https://api.x.ai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: "grok-4-1-fast-non-reasoning",
            messages: [{ role: "system", content: system }, ...messages],
            max_tokens: 160,
            temperature: 0.9,
          }),
        });
        if (!res.ok) {
          return Response.json({ error: "API error" }, { status: res.status });
        }
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content || "...";
        return Response.json({ text });
      },
    },
  },
});