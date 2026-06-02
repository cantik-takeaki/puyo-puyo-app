"use client";

import { useState, useRef, useEffect, useCallback, KeyboardEvent, CSSProperties } from "react";

const DATASETS: Record<string, { label: string; items: string[] }> = {
  prefectures: {
    label: "都道府県",
    items: [
      "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
      "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
      "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県",
      "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県",
      "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県",
      "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県",
      "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県",
    ],
  },
  foods: {
    label: "食べ物",
    items: [
      "ラーメン", "うどん", "そば", "寿司", "天ぷら", "焼き鳥", "刺身",
      "おにぎり", "カレーライス", "焼肉", "しゃぶしゃぶ", "お好み焼き",
      "たこ焼き", "餃子", "チャーハン", "親子丼", "牛丼", "カツ丼",
      "天丼", "うな重", "冷やし中華", "つけ麺", "豚骨ラーメン", "みそラーメン",
      "塩ラーメン", "醤油ラーメン", "ざるそば", "月見そば", "天ぷらそば",
      "ざるうどん", "きつねうどん", "鍋焼きうどん", "すき焼き", "おでん",
    ],
  },
  tech: {
    label: "技術用語",
    items: [
      "TypeScript", "JavaScript", "React", "Next.js", "Vue.js", "Nuxt.js",
      "Angular", "Svelte", "Node.js", "Deno", "Python", "Django", "FastAPI",
      "Go", "Rust", "Kotlin", "Swift", "Flutter", "Docker", "Kubernetes",
      "GraphQL", "REST API", "WebSocket", "PostgreSQL", "MySQL", "MongoDB",
      "Redis", "Elasticsearch", "Tailwind CSS", "Sass", "Webpack", "Vite",
      "Git", "GitHub", "CI/CD", "AWS", "GCP", "Azure", "Vercel", "Netlify",
      "テスト駆動開発", "アジャイル", "スクラム", "マイクロサービス",
    ],
  },
};

function highlight(text: string, query: string) {
  if (!query.trim()) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <span style={{ color: "#FFD040", fontWeight: 800 }}>
        {text.slice(idx, idx + query.length)}
      </span>
      {text.slice(idx + query.length)}
    </>
  );
}

export default function SuggestTool() {
  const [dataset, setDataset] = useState<keyof typeof DATASETS>("prefectures");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [selected, setSelected] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const items = DATASETS[dataset].items;
  const filtered = query.trim()
    ? items.filter((s) => s.toLowerCase().includes(query.toLowerCase())).slice(0, 10)
    : [];

  const select = useCallback((value: string) => {
    setQuery(value);
    setSelected(value);
    setOpen(false);
    setActiveIdx(-1);
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open || filtered.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter" && activeIdx >= 0) {
      e.preventDefault();
      select(filtered[activeIdx]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIdx(-1);
    }
  };

  useEffect(() => {
    if (activeIdx >= 0 && listRef.current) {
      const el = listRef.current.children[activeIdx] as HTMLElement;
      el?.scrollIntoView({ block: "nearest" });
    }
  }, [activeIdx]);

  useEffect(() => {
    setQuery("");
    setSelected(null);
    setOpen(false);
    setActiveIdx(-1);
  }, [dataset]);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "radial-gradient(ellipse at 30% 20%, #1e0a3c 0%, #080820 45%, #000208 100%)",
        padding: 24,
        fontFamily: "'Geist Sans', 'Segoe UI', sans-serif",
      }}
    >
      <div style={{ width: "100%", maxWidth: 520 }}>
        {/* Title */}
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div
            style={{
              fontSize: 32,
              fontWeight: 900,
              letterSpacing: 2,
              background: "linear-gradient(135deg, #CC88FF 0%, #88BBFF 50%, #FFD040 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              marginBottom: 8,
            }}
          >
            テキスト補完
          </div>
          <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 13, letterSpacing: 1 }}>
            Autocomplete UI
          </div>
        </div>

        {/* Dataset tabs */}
        <div
          style={{
            display: "flex",
            gap: 8,
            marginBottom: 20,
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.07)",
            borderRadius: 14,
            padding: 6,
          }}
        >
          {Object.entries(DATASETS).map(([key, { label }]) => {
            const active = dataset === key;
            return (
              <button
                key={key}
                onClick={() => setDataset(key as keyof typeof DATASETS)}
                style={{
                  flex: 1,
                  padding: "8px 0",
                  borderRadius: 10,
                  border: "none",
                  background: active ? "rgba(150,100,255,0.3)" : "transparent",
                  color: active ? "#CC88FF" : "rgba(255,255,255,0.4)",
                  fontSize: 13,
                  fontWeight: active ? 700 : 400,
                  cursor: "pointer",
                  transition: "all 0.15s",
                  letterSpacing: 0.5,
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Input + dropdown wrapper */}
        <div style={{ position: "relative" }}>
          {/* Input */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              background: "rgba(255,255,255,0.06)",
              border: `1.5px solid ${open && filtered.length > 0 ? "rgba(150,100,255,0.6)" : "rgba(255,255,255,0.1)"}`,
              borderRadius: open && filtered.length > 0 ? "14px 14px 0 0" : 14,
              padding: "0 16px",
              transition: "border-color 0.15s",
              backdropFilter: "blur(12px)",
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="rgba(150,100,255,0.7)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ flexShrink: 0 }}
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected(null);
                setOpen(true);
                setActiveIdx(-1);
              }}
              onFocus={() => { if (filtered.length > 0) setOpen(true); }}
              onBlur={() => setTimeout(() => setOpen(false), 120)}
              onKeyDown={onKeyDown}
              placeholder={`${DATASETS[dataset].label}を検索…`}
              style={{
                flex: 1,
                background: "transparent",
                border: "none",
                outline: "none",
                color: "#fff",
                fontSize: 16,
                padding: "16px 12px",
                caretColor: "#CC88FF",
              }}
            />
            {query && (
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { setQuery(""); setSelected(null); setOpen(false); inputRef.current?.focus(); }}
                style={{
                  background: "none",
                  border: "none",
                  color: "rgba(255,255,255,0.35)",
                  cursor: "pointer",
                  fontSize: 18,
                  lineHeight: 1,
                  padding: 4,
                  borderRadius: 6,
                  flexShrink: 0,
                }}
              >
                ×
              </button>
            )}
          </div>

          {/* Dropdown */}
          {open && filtered.length > 0 && (
            <ul
              ref={listRef}
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                margin: 0,
                padding: "6px 0",
                listStyle: "none",
                background: "rgba(8,8,32,0.95)",
                backdropFilter: "blur(20px)",
                border: "1.5px solid rgba(150,100,255,0.6)",
                borderTop: "1px solid rgba(150,100,255,0.2)",
                borderRadius: "0 0 14px 14px",
                maxHeight: 320,
                overflowY: "auto",
                zIndex: 100,
                boxShadow: "0 16px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(100,50,255,0.1)",
              }}
            >
              {filtered.map((item, i) => (
                <li
                  key={item}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => select(item)}
                  onMouseEnter={() => setActiveIdx(i)}
                  style={{
                    padding: "11px 18px",
                    cursor: "pointer",
                    fontSize: 15,
                    color: i === activeIdx ? "#fff" : "rgba(255,255,255,0.75)",
                    background:
                      i === activeIdx
                        ? "rgba(150,100,255,0.2)"
                        : "transparent",
                    borderLeft: i === activeIdx
                      ? "2px solid rgba(150,100,255,0.8)"
                      : "2px solid transparent",
                    transition: "background 0.08s",
                    letterSpacing: 0.3,
                  }}
                >
                  {highlight(item, query)}
                </li>
              ))}
            </ul>
          )}

          {/* No results */}
          {open && query.trim() && filtered.length === 0 && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                padding: "16px 18px",
                background: "rgba(8,8,32,0.95)",
                backdropFilter: "blur(20px)",
                border: "1.5px solid rgba(150,100,255,0.4)",
                borderTop: "1px solid rgba(150,100,255,0.15)",
                borderRadius: "0 0 14px 14px",
                color: "rgba(255,255,255,0.35)",
                fontSize: 14,
                textAlign: "center",
              }}
            >
              「{query}」に一致する候補がありません
            </div>
          )}
        </div>

        {/* Selected result */}
        {selected && (
          <div
            style={{
              marginTop: 20,
              padding: "16px 20px",
              background: "rgba(150,100,255,0.1)",
              border: "1px solid rgba(150,100,255,0.3)",
              borderRadius: 14,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "#CC88FF",
                boxShadow: "0 0 8px rgba(200,136,255,0.8)",
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 11, letterSpacing: 2, marginBottom: 4 }}>
                選択済み
              </div>
              <div style={{ color: "#fff", fontSize: 16, fontWeight: 600 }}>{selected}</div>
            </div>
          </div>
        )}

        {/* Hint */}
        <div
          style={{
            marginTop: 28,
            color: "rgba(255,255,255,0.2)",
            fontSize: 11,
            textAlign: "center",
            letterSpacing: 1,
            lineHeight: 2,
          }}
        >
          ↑↓ で選択 ／ Enter で確定 ／ Esc で閉じる
        </div>
      </div>
    </div>
  );
}
