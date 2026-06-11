"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Sparkles, Moon, Star, BookOpen, Copy, Check, RefreshCw } from "lucide-react";

// ── Twinkling star canvas ────────────────────────────────────────────────────
function StarField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    const stars = Array.from({ length: 200 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.3 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      speed: 0.003 + Math.random() * 0.008,
    }));

    let animId: number;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      stars.forEach((s) => {
        s.phase += s.speed;
        const opacity = 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(s.phase));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(210, 200, 255, ${opacity})`;
        ctx.fill();
      });
      animId = requestAnimationFrame(draw);
    };
    draw();

    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 z-0 pointer-events-none" />;
}

// ── Constants ────────────────────────────────────────────────────────────────
const THEMES = [
  { id: "fantasy", label: "Fantasy", emoji: "🧙", desc: "Magic & wonder" },
  { id: "comedy",  label: "Comedy",  emoji: "😄", desc: "Silly & funny"  },
  { id: "scifi",   label: "Sci-Fi",  emoji: "🚀", desc: "Space adventure" },
  { id: "horror",  label: "Horror",  emoji: "👻", desc: "Spooky (kid-safe!)" },
] as const;

type ThemeId = (typeof THEMES)[number]["id"];

const THEME_GUIDANCE: Record<ThemeId, string> = {
  fantasy: "magical, with enchanted forests, friendly dragons, and wondrous spells",
  comedy:  "hilariously funny, with silly misunderstandings and laugh-out-loud moments",
  scifi:   "adventurous, with friendly robots, cool spaceships, and futuristic gadgets",
  horror:  "mildly mysterious and spooky — think friendly ghosts and harmless surprises, NOT scary",
};

function buildPrompt(name: string, age: string, theme: ThemeId, plot: string): string {
  const label = THEMES.find((t) => t.id === theme)?.label ?? theme;
  return `You are a warm, creative children's bedtime story writer.

Write a ${label}-themed bedtime story for a ${age}-year-old child named ${name}.

The story is inspired by this plot from their day: "${plot}"

Requirements:
- ${name} is the hero of the story
- Tone: ${THEME_GUIDANCE[theme]}
- Use simple, age-appropriate language for a ${age}-year-old
- Length: 300–400 words
- End peacefully — ${name} feels happy, safe, and sleepy
- Write ONLY the story text, no title, no headers`;
}

// ── Main page ────────────────────────────────────────────────────────────────
export default function Home() {
  const [name,    setName]    = useState("");
  const [age,     setAge]     = useState("");
  const [theme,   setTheme]   = useState<ThemeId | "">("");
  const [plot,    setPlot]    = useState("");
  const [story,   setStory]   = useState("");
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");
  const [copied,  setCopied]  = useState(false);
  const [apiKey,  setApiKey]  = useState(
    process.env.NEXT_PUBLIC_OPENROUTER_API_KEY ?? ""
  );
  const storyRef = useRef<HTMLDivElement>(null);

  const generate = useCallback(async () => {
    if (!name.trim() || !age || !theme || !plot.trim()) {
      setError("Please fill in all fields before generating the story.");
      return;
    }
    if (!apiKey.trim()) {
      setError("Please enter your OpenRouter API key.");
      return;
    }

    setLoading(true);
    setError("");
    setStory("");

    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey.trim()}`,
          "Content-Type": "application/json",
          "HTTP-Referer": window.location.origin,
          "X-Title": "Bedtime Story Maker",
        },
        body: JSON.stringify({
          model: "anthropic/claude-haiku-4-5",
          messages: [{ role: "user", content: buildPrompt(name, age, theme as ThemeId, plot) }],
          max_tokens: 700,
          temperature: 0.88,
          stream: true,
        }),
      });

      if (!res.ok) {
        const detail = await res.text();
        throw new Error(`OpenRouter error ${res.status}: ${detail}`);
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error("No response body");

      let accumulated = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        for (const line of chunk.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (raw === "[DONE]") continue;
          try {
            const parsed = JSON.parse(raw);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              accumulated += delta;
              setStory(accumulated);
            }
          } catch {
            // skip malformed chunks
          }
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [name, age, theme, plot, apiKey]);

  // Scroll to story when it first appears
  const storyStarted = story.length > 0;
  useEffect(() => {
    if (storyStarted && storyRef.current) {
      storyRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [storyStarted]);

  const copyStory = async () => {
    await navigator.clipboard.writeText(story);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const reset = () => {
    setName(""); setAge(""); setTheme(""); setPlot(""); setStory(""); setError("");
  };

  const showApiInput = !process.env.NEXT_PUBLIC_OPENROUTER_API_KEY;

  return (
    <main
      className="relative min-h-screen overflow-x-hidden"
      style={{
        background:
          "radial-gradient(ellipse at 18% 38%, #1e1050 0%, #0a0a2e 55%, #04041a 100%)",
      }}
    >
      <StarField />

      {/* Glowing moon (top-right) */}
      <div
        className="fixed top-8 right-10 w-20 h-20 rounded-full pointer-events-none z-10"
        style={{
          background:
            "radial-gradient(circle at 33% 33%, #fffbe8, #ffd97d 60%, #f59e0b)",
          boxShadow:
            "0 0 18px #ffd97d, 0 0 60px rgba(255,185,0,0.35), 0 0 120px rgba(255,140,0,0.15)",
        }}
      >
        <div className="absolute top-[30%] left-[55%] w-3 h-3 rounded-full bg-yellow-500/30" />
        <div className="absolute top-[55%] left-[28%] w-2 h-2 rounded-full bg-yellow-500/20" />
      </div>

      <div className="relative z-10 mx-auto max-w-2xl px-4 py-14">

        {/* ── Header ── */}
        <header className="mb-10 text-center">
          <div className="mb-2 flex items-center justify-center gap-3">
            <Moon className="h-8 w-8 fill-yellow-200 text-yellow-200" />
            <h1 className="text-[2.4rem] font-bold leading-tight tracking-tight text-yellow-100 drop-shadow-lg">
              Bedtime Story Maker
            </h1>
            <Star className="h-6 w-6 fill-yellow-300 text-yellow-300" />
          </div>
          <p className="text-indigo-300">
            Turn your child&apos;s day into a magical bedtime adventure ✨
          </p>
        </header>

        {/* ── Form card ── */}
        <div
          className="mb-8 rounded-3xl p-8"
          style={{
            background: "rgba(11, 7, 38, 0.82)",
            backdropFilter: "blur(28px)",
            border: "1px solid rgba(120, 80, 255, 0.18)",
            boxShadow:
              "0 8px 40px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.04)",
          }}
        >
          {/* API key input (shown when env var not set) */}
          {showApiInput && (
            <div className="mb-6">
              <label className="mb-2 block text-sm font-medium text-indigo-200">
                OpenRouter API Key{" "}
                <span className="font-normal text-indigo-400">
                  — get yours free at openrouter.ai
                </span>
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-or-..."
                className="night-input w-full font-mono text-sm"
              />
            </div>
          )}

          {/* Name + Age row */}
          <div className="mb-6 grid grid-cols-2 gap-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-indigo-200">
                Child&apos;s Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Emma"
                className="night-input w-full"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-indigo-200">
                Age
              </label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="e.g. 6"
                min="1"
                max="15"
                className="night-input w-full"
              />
            </div>
          </div>

          {/* Theme selector */}
          <div className="mb-6">
            <label className="mb-3 block text-sm font-medium text-indigo-200">
              Story Theme
            </label>
            <div className="grid grid-cols-2 gap-3">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  className={`theme-btn ${theme === t.id ? "theme-active" : ""}`}
                >
                  <span className="text-2xl leading-none">{t.emoji}</span>
                  <div>
                    <p className="font-semibold text-white">{t.label}</p>
                    <p className="text-xs text-indigo-300">{t.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Plot textarea */}
          <div className="mb-6">
            <label className="mb-2 block text-sm font-medium text-indigo-200">
              What happened today?{" "}
              <span className="font-normal text-indigo-400">(the plot)</span>
            </label>
            <textarea
              value={plot}
              onChange={(e) => setPlot(e.target.value)}
              placeholder="e.g. Emma went to the park and found a glowing key under the big oak tree…"
              rows={4}
              className="night-input w-full resize-none"
            />
          </div>

          {/* Error message */}
          {error && (
            <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {/* Buttons row */}
          <div className="flex gap-3">
            <button
              onClick={generate}
              disabled={loading}
              className="generate-btn flex-1"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg
                    className="h-5 w-5 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      cx="12" cy="12" r="10"
                      stroke="currentColor" strokeWidth="4"
                      className="opacity-25"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  Weaving your story…
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  <Sparkles className="h-5 w-5" />
                  Generate Story
                </span>
              )}
            </button>

            {(story || name || plot) && (
              <button
                onClick={reset}
                className="rounded-2xl border border-indigo-500/30 bg-indigo-900/30 px-4 text-indigo-300 transition hover:bg-indigo-900/50"
                title="Start over"
              >
                <RefreshCw className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* ── Story output ── */}
        {(story || loading) && (
          <div
            ref={storyRef}
            className="rounded-3xl p-8"
            style={{
              background: "rgba(5, 3, 22, 0.92)",
              backdropFilter: "blur(28px)",
              border: "1px solid rgba(255, 215, 100, 0.18)",
              boxShadow:
                "0 8px 40px rgba(0,0,0,0.65), 0 0 80px rgba(255,185,0,0.05)",
            }}
          >
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <BookOpen className="h-5 w-5 text-yellow-300" />
                <h2 className="text-lg font-bold text-yellow-100">
                  Your Bedtime Story
                </h2>
              </div>
              {story && !loading && (
                <button onClick={copyStory} className="copy-btn">
                  {copied ? (
                    <>
                      <Check className="h-4 w-4" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" /> Copy
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="story-text whitespace-pre-wrap leading-relaxed text-indigo-100">
              {story}
              {loading && <span className="cursor-blink" />}
            </p>

            {story && !loading && (
              <div className="mt-8 text-center text-sm tracking-wide text-indigo-400">
                🌙 &nbsp; Sweet dreams, {name}! &nbsp; 🌙
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
