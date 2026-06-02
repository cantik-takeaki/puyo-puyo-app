"use client";

import { useState, useEffect, useCallback, useRef, useMemo, CSSProperties } from "react";

// ─── Constants ───────────────────────────────────────────────────────────────

const ROWS = 12;
const COLS = 6;
const COLORS = ["red", "blue", "green", "yellow", "purple"] as const;
type PuyoColor = (typeof COLORS)[number];
type Cell = PuyoColor | null;
type Board = Cell[][];
type Rotation = 0 | 1 | 2 | 3;

interface FallingPair {
  mainColor: PuyoColor;
  subColor: PuyoColor;
  mainRow: number;
  mainCol: number;
  rotation: Rotation;
}

// Sub-puyo offset relative to main: 0=up, 1=right, 2=down, 3=left
const SUB_OFFSET: Record<Rotation, [number, number]> = {
  0: [-1, 0],
  1: [0, 1],
  2: [1, 0],
  3: [0, -1],
};

const COLOR_THEME: Record<PuyoColor, { primary: string; glow: string; light: string }> = {
  red:    { primary: "#FF3040", glow: "rgba(255,48,64,0.9)",   light: "#FF9090" },
  blue:   { primary: "#2080FF", glow: "rgba(32,128,255,0.9)",  light: "#80C0FF" },
  green:  { primary: "#20D050", glow: "rgba(32,208,80,0.9)",   light: "#80FFB0" },
  yellow: { primary: "#FFD020", glow: "rgba(255,208,32,0.9)",  light: "#FFE880" },
  purple: { primary: "#A020FF", glow: "rgba(160,32,255,0.9)",  light: "#D080FF" },
};

// Deterministic stars — no Math.random() to avoid hydration mismatch
const STARS = Array.from({ length: 35 }, (_, i) => ({
  id: i,
  size: 1.5 + ((i * 37) % 30) / 10,
  left: (i * 137) % 100,
  top: (i * 173) % 100,
  duration: 2 + ((i * 3) % 30) / 10,
  delay: (i * 7) % 30 / 10,
  color: i % 3 === 0 ? "#CC88FF" : i % 3 === 1 ? "#88BBFF" : "#FFBBFF",
}));

// Chain score bonus table
const CHAIN_BONUS = [0, 1, 8, 16, 32, 64, 64, 128, 128, 256, 256, 256];

// ─── Pure game logic ─────────────────────────────────────────────────────────

const createBoard = (): Board =>
  Array.from({ length: ROWS }, () => Array(COLS).fill(null));

const randomColor = (): PuyoColor =>
  COLORS[Math.floor(Math.random() * COLORS.length)];

const randomPair = () => ({ main: randomColor(), sub: randomColor() });

function getSubPos(pair: FallingPair): [number, number] {
  const [dr, dc] = SUB_OFFSET[pair.rotation];
  return [pair.mainRow + dr, pair.mainCol + dc];
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < ROWS && col >= 0 && col < COLS;
}

function cellFree(board: Board, row: number, col: number): boolean {
  return inBounds(row, col) && board[row][col] === null;
}

function pairFits(board: Board, pair: FallingPair): boolean {
  const [sr, sc] = getSubPos(pair);
  return cellFree(board, pair.mainRow, pair.mainCol) && cellFree(board, sr, sc);
}

function applyGravity(board: Board): Board {
  const b = board.map((r) => [...r]);
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (b[r][c] !== null) {
        b[write][c] = b[r][c];
        if (write !== r) b[r][c] = null;
        write--;
      }
    }
  }
  return b;
}

interface MatchResult {
  board: Board;
  removed: number;
  poppingKeys: Set<string>;
}

function findAndClear(board: Board): MatchResult {
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const toRemove: boolean[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const DIRS: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (visited[r][c] || !board[r][c]) continue;
      const color = board[r][c];
      const group: [number, number][] = [];
      const q: [number, number][] = [[r, c]];
      visited[r][c] = true;
      while (q.length) {
        const [cr, cc] = q.shift()!;
        group.push([cr, cc]);
        for (const [dr, dc] of DIRS) {
          const [nr, nc] = [cr + dr, cc + dc];
          if (inBounds(nr, nc) && !visited[nr][nc] && board[nr][nc] === color) {
            visited[nr][nc] = true;
            q.push([nr, nc]);
          }
        }
      }
      if (group.length >= 4) {
        group.forEach(([gr, gc]) => { toRemove[gr][gc] = true; });
      }
    }
  }

  const newBoard = board.map((row) => [...row]);
  let removed = 0;
  const poppingKeys = new Set<string>();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (toRemove[r][c]) {
        newBoard[r][c] = null;
        removed++;
        poppingKeys.add(`${r}-${c}`);
      }
    }
  }
  return { board: newBoard, removed, poppingKeys };
}

function simulatePlacement(board: Board, pair: FallingPair): { chains: number; heightPenalty: number } {
  let cur = pair;
  while (true) {
    const next = { ...cur, mainRow: cur.mainRow + 1 };
    const [sr, sc] = getSubPos(next);
    if (cellFree(board, next.mainRow, next.mainCol) && cellFree(board, sr, sc)) {
      cur = next;
    } else break;
  }

  const nb = board.map((r) => [...r]);
  const [sr, sc] = getSubPos(cur);
  if (inBounds(cur.mainRow, cur.mainCol)) nb[cur.mainRow][cur.mainCol] = cur.mainColor;
  if (inBounds(sr, sc)) nb[sr][sc] = cur.subColor;

  let b = applyGravity(nb);
  let chains = 0;
  while (true) {
    const { board: afterClear, removed } = findAndClear(b);
    if (removed === 0) break;
    chains++;
    b = applyGravity(afterClear);
  }

  let heightPenalty = 0;
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (b[r][c] !== null) { heightPenalty += ROWS - r; break; }
    }
  }
  return { chains, heightPenalty };
}

function computeBestPlacement(board: Board, pair: FallingPair): FallingPair | null {
  let bestChains = -1;
  let bestPenalty = Infinity;
  let bestPair: FallingPair | null = null;

  for (let rot = 0; rot < 4; rot++) {
    for (let col = 0; col < COLS; col++) {
      const candidate: FallingPair = { ...pair, mainCol: col, rotation: rot as Rotation, mainRow: 1 };
      if (!pairFits(board, candidate)) continue;
      const { chains, heightPenalty } = simulatePlacement(board, candidate);
      if (chains > bestChains || (chains === bestChains && heightPenalty < bestPenalty)) {
        bestChains = chains;
        bestPenalty = heightPenalty;
        bestPair = candidate;
      }
    }
  }
  return bestPair;
}

function calcScore(chainNum: number, removed: number): number {
  const bonus = CHAIN_BONUS[Math.min(chainNum, CHAIN_BONUS.length - 1)] ?? 256;
  return 10 * removed * Math.max(1, bonus);
}

function getGhostPair(board: Board, pair: FallingPair): FallingPair {
  let cur = pair;
  while (true) {
    const next = { ...cur, mainRow: cur.mainRow + 1 };
    const [sr, sc] = getSubPos(next);
    if (cellFree(board, next.mainRow, next.mainCol) && cellFree(board, sr, sc)) {
      cur = next;
    } else break;
  }
  return cur;
}

// ─── Component ───────────────────────────────────────────────────────────────

type Phase = "idle" | "falling" | "clearing" | "gameover";

export default function PuyoGame() {
  const [board, setBoard] = useState<Board>(createBoard);
  const [falling, setFalling] = useState<FallingPair | null>(null);
  const [nextPair, setNextPair] = useState<{ main: PuyoColor; sub: PuyoColor }>(
    () => randomPair()
  );
  const [phase, setPhase] = useState<Phase>("idle");
  const [score, setScore] = useState(0);
  const [chain, setChain] = useState(0);
  const [showChain, setShowChain] = useState(false);
  const [poppingKeys, setPoppingKeys] = useState<Set<string>>(new Set());
  const [level, setLevel] = useState(1);
  const [totalChains, setTotalChains] = useState(0);
  const [suggestEnabled, setSuggestEnabled] = useState(false);

  const boardRef = useRef(board);
  const phaseRef = useRef(phase);
  const fallingRef = useRef(falling);
  boardRef.current = board;
  phaseRef.current = phase;
  fallingRef.current = falling;

  const fallSpeed = Math.max(150, 900 - (level - 1) * 80);

  // ── Spawn ──────────────────────────────────────────────────────────────────

  const spawnPair = useCallback(
    (b: Board, np: { main: PuyoColor; sub: PuyoColor }) => {
      const pair: FallingPair = {
        mainColor: np.main,
        subColor: np.sub,
        mainRow: 1,
        mainCol: 2,
        rotation: 0,
      };
      if (!pairFits(b, pair)) {
        setPhase("gameover");
        return;
      }
      setFalling(pair);
      setPhase("falling");
    },
    []
  );

  // ── Clearing chain ─────────────────────────────────────────────────────────

  const runClearingChain = useCallback(
    (
      b: Board,
      chainNum: number,
      accScore: number,
      spawn: (b: Board, np: { main: PuyoColor; sub: PuyoColor }) => void
    ) => {
      const { board: afterClear, removed, poppingKeys: pk } = findAndClear(b);

      if (removed > 0) {
        const newChain = chainNum + 1;
        const newScore = accScore + calcScore(newChain, removed);

        setPoppingKeys(pk);
        setChain(newChain);
        if (newChain >= 2) setShowChain(true);

        setTimeout(() => {
          setPoppingKeys(new Set());
          const afterGrav = applyGravity(afterClear);
          setBoard(afterGrav);
          setTimeout(() => runClearingChain(afterGrav, newChain, newScore, spawn), 250);
        }, 420);
      } else {
        setScore((s) => s + accScore);
        setTotalChains((prev) => {
          const next = prev + chainNum;
          setLevel(Math.floor(next / 5) + 1);
          return next;
        });
        setTimeout(
          () => {
            setShowChain(false);
            setChain(0);
            setNextPair((np) => {
              spawn(b, np);
              return randomPair();
            });
          },
          chainNum >= 2 ? 700 : 0
        );
      }
    },
    []
  );

  // ── Land ───────────────────────────────────────────────────────────────────

  const landPair = useCallback(
    (b: Board, pair: FallingPair) => {
      const nb = b.map((r) => [...r]);
      const [sr, sc] = getSubPos(pair);
      if (inBounds(pair.mainRow, pair.mainCol)) nb[pair.mainRow][pair.mainCol] = pair.mainColor;
      if (inBounds(sr, sc)) nb[sr][sc] = pair.subColor;

      setFalling(null);
      setPhase("clearing");

      const afterGrav = applyGravity(nb);
      setBoard(afterGrav);
      setTimeout(() => runClearingChain(afterGrav, 0, 0, spawnPair), 200);
    },
    [runClearingChain, spawnPair]
  );

  // ── Auto fall ──────────────────────────────────────────────────────────────

  useEffect(() => {
    if (phase !== "falling") return;
    const id = setInterval(() => {
      if (phaseRef.current !== "falling") return;
      const prev = fallingRef.current;
      if (!prev) return;
      const next = { ...prev, mainRow: prev.mainRow + 1 };
      const [sr, sc] = getSubPos(next);
      if (
        cellFree(boardRef.current, next.mainRow, next.mainCol) &&
        cellFree(boardRef.current, sr, sc)
      ) {
        setFalling(next);
      } else {
        landPair(boardRef.current, prev);
      }
    }, fallSpeed);
    return () => clearInterval(id);
  }, [phase, fallSpeed, landPair]);

  // ── Controls ───────────────────────────────────────────────────────────────

  const moveH = useCallback((dc: number) => {
    if (phaseRef.current !== "falling") return;
    setFalling((prev) => {
      if (!prev) return prev;
      const next = { ...prev, mainCol: prev.mainCol + dc };
      return pairFits(boardRef.current, next) ? next : prev;
    });
  }, []);

  const rotate = useCallback(() => {
    if (phaseRef.current !== "falling") return;
    setFalling((prev) => {
      if (!prev) return prev;
      const newRot = ((prev.rotation + 1) % 4) as Rotation;
      const next = { ...prev, rotation: newRot };
      if (pairFits(boardRef.current, next)) return next;
      for (const kick of [-1, 1]) {
        const kicked = { ...next, mainCol: next.mainCol + kick };
        if (pairFits(boardRef.current, kicked)) return kicked;
      }
      return prev;
    });
  }, []);

  const softDrop = useCallback(() => {
    if (phaseRef.current !== "falling") return;
    setFalling((prev) => {
      if (!prev) return prev;
      const next = { ...prev, mainRow: prev.mainRow + 1 };
      const [sr, sc] = getSubPos(next);
      if (cellFree(boardRef.current, next.mainRow, next.mainCol) && cellFree(boardRef.current, sr, sc)) {
        return next;
      }
      landPair(boardRef.current, prev);
      return null;
    });
  }, [landPair]);

  const hardDrop = useCallback(() => {
    if (phaseRef.current !== "falling") return;
    setFalling((prev) => {
      if (!prev) return prev;
      let cur = prev;
      while (true) {
        const next = { ...cur, mainRow: cur.mainRow + 1 };
        const [sr, sc] = getSubPos(next);
        if (cellFree(boardRef.current, next.mainRow, next.mainCol) && cellFree(boardRef.current, sr, sc)) {
          cur = next;
        } else break;
      }
      landPair(boardRef.current, cur);
      return null;
    });
  }, [landPair]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, () => void> = {
        ArrowLeft: () => moveH(-1),
        ArrowRight: () => moveH(1),
        ArrowDown: softDrop,
        ArrowUp: rotate,
        z: rotate,
        Z: rotate,
        " ": hardDrop,
      };
      if (map[e.key]) {
        e.preventDefault();
        map[e.key]();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moveH, softDrop, rotate, hardDrop]);

  // ── Start / Restart ────────────────────────────────────────────────────────

  const startGame = useCallback(() => {
    const b = createBoard();
    const first = randomPair();
    const second = randomPair();
    setBoard(b);
    setScore(0);
    setChain(0);
    setLevel(1);
    setTotalChains(0);
    setShowChain(false);
    setPoppingKeys(new Set());
    setNextPair(second);
    spawnPair(b, first);
  }, [spawnPair]);

  // ── Suggestion ─────────────────────────────────────────────────────────────

  const suggestion = useMemo(() => {
    if (!suggestEnabled || !falling || phase !== "falling") return null;
    return computeBestPlacement(board, falling);
  }, [suggestEnabled, falling, board, phase]);

  const suggestionGhost = suggestion ? getGhostPair(board, suggestion) : null;

  // ── Build display board ────────────────────────────────────────────────────

  const ghost = falling ? getGhostPair(board, falling) : null;

  const displayBoard: Array<Array<{ color: Cell; isGhost?: boolean; isPopping?: boolean; isSuggestion?: boolean }>> =
    board.map((row, r) =>
      row.map((color, c) => ({
        color,
        isPopping: poppingKeys.has(`${r}-${c}`),
      }))
    );

  if (suggestionGhost) {
    const [sgsr, sgsc] = getSubPos(suggestionGhost);
    if (inBounds(suggestionGhost.mainRow, suggestionGhost.mainCol) && !displayBoard[suggestionGhost.mainRow][suggestionGhost.mainCol].color)
      displayBoard[suggestionGhost.mainRow][suggestionGhost.mainCol] = { color: suggestion!.mainColor, isSuggestion: true };
    if (inBounds(sgsr, sgsc) && !displayBoard[sgsr][sgsc].color)
      displayBoard[sgsr][sgsc] = { color: suggestion!.subColor, isSuggestion: true };
  }

  if (ghost && ghost.mainRow !== falling?.mainRow) {
    const [gsr, gsc] = getSubPos(ghost);
    if (inBounds(ghost.mainRow, ghost.mainCol) && !displayBoard[ghost.mainRow][ghost.mainCol].color)
      displayBoard[ghost.mainRow][ghost.mainCol] = { color: falling!.mainColor, isGhost: true };
    if (inBounds(gsr, gsc) && !displayBoard[gsr][gsc].color)
      displayBoard[gsr][gsc] = { color: falling!.subColor, isGhost: true };
  }

  if (falling) {
    const [sr, sc] = getSubPos(falling);
    if (inBounds(falling.mainRow, falling.mainCol))
      displayBoard[falling.mainRow][falling.mainCol] = { color: falling.mainColor };
    if (inBounds(sr, sc))
      displayBoard[sr][sc] = { color: falling.subColor };
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background:
          "radial-gradient(ellipse at 30% 20%, #1e0a3c 0%, #080820 45%, #000208 100%)",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Stars */}
      {STARS.map((s) => (
        <div
          key={s.id}
          style={{
            position: "fixed",
            width: s.size,
            height: s.size,
            borderRadius: "50%",
            background: s.color,
            left: `${s.left}%`,
            top: `${s.top}%`,
            animation: `twinkle ${s.duration}s ease-in-out ${s.delay}s infinite`,
            pointerEvents: "none",
          }}
        />
      ))}

      {/* Layout */}
      <div style={{ display: "flex", gap: 20, alignItems: "flex-start", padding: 20 }}>

        {/* Left panel — score / next */}
        <div style={PANEL}>
          <Stat label="SCORE" value={score.toLocaleString()} glow="#BB88FF" />
          <Stat label="LEVEL" value={String(level)} glow="#88DDFF" />
          <div>
            <FieldLabel>NEXT</FieldLabel>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, marginTop: 10 }}>
              <PuyoBall color={nextPair.sub} size={44} />
              <PuyoBall color={nextPair.main} size={44} />
            </div>
          </div>
        </div>

        {/* Board */}
        <div style={{ position: "relative" }}>

          {/* Chain banner */}
          {showChain && chain >= 2 && (
            <div
              style={{
                position: "absolute",
                top: -68,
                left: "50%",
                transform: "translateX(-50%)",
                whiteSpace: "nowrap",
                fontSize: 28,
                fontWeight: 900,
                color: "#FFD040",
                textShadow:
                  "0 0 20px rgba(255,208,64,1), 0 0 50px rgba(255,208,64,0.4)",
                animation: "chainPop 0.45s cubic-bezier(0.175,0.885,0.32,1.275) forwards",
                letterSpacing: 3,
                zIndex: 20,
              }}
            >
              {chain === 2 ? "×2 CHAIN!" : chain === 3 ? "×3 CHAIN!!" : `×${chain} CHAIN!!!`}
            </div>
          )}

          {/* Board container */}
          <div
            style={{
              background: "rgba(0,4,24,0.75)",
              backdropFilter: "blur(12px)",
              border: "1px solid rgba(150,100,255,0.22)",
              borderRadius: 18,
              padding: 10,
              boxShadow:
                "0 0 80px rgba(100,50,255,0.18), 0 0 30px rgba(80,40,200,0.12), inset 0 0 24px rgba(0,0,0,0.6)",
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${COLS}, 46px)`,
                gridTemplateRows: `repeat(${ROWS}, 46px)`,
                gap: 2,
              }}
            >
              {displayBoard.map((row, r) =>
                row.map((cell, c) => (
                  <div
                    key={`${r}-${c}`}
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 8,
                      background: cell.color
                        ? "transparent"
                        : "rgba(255,255,255,0.018)",
                      border: cell.color
                        ? "none"
                        : "1px solid rgba(255,255,255,0.04)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {cell.color && (
                      <div
                        style={{
                          animation: cell.isPopping
                            ? "popOut 0.42s ease-out forwards"
                            : cell.isSuggestion
                            ? "suggestPulse 1.2s ease-in-out infinite"
                            : undefined,
                          opacity: cell.isGhost ? 0.3 : cell.isSuggestion ? 0.65 : 1,
                          outline: cell.isSuggestion ? "2px solid rgba(255,220,50,0.85)" : undefined,
                          borderRadius: "50%",
                        }}
                      >
                        <PuyoBall color={cell.color} size={44} />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Overlay — idle / gameover */}
          {(phase === "idle" || phase === "gameover") && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "rgba(0,0,12,0.88)",
                borderRadius: 18,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                backdropFilter: "blur(8px)",
                gap: 18,
              }}
            >
              {phase === "gameover" ? (
                <>
                  <div
                    style={{
                      fontSize: 34,
                      fontWeight: 900,
                      color: "#FF4060",
                      textShadow: "0 0 30px rgba(255,64,96,0.9)",
                      letterSpacing: 5,
                    }}
                  >
                    GAME OVER
                  </div>
                  <div style={{ color: "rgba(255,255,255,0.55)", fontSize: 15 }}>
                    Score: {score.toLocaleString()}
                  </div>
                </>
              ) : (
                <div
                  style={{
                    fontSize: 38,
                    fontWeight: 900,
                    letterSpacing: 3,
                    background:
                      "linear-gradient(135deg,#FF4060 0%,#4080FF 30%,#40DD80 55%,#FFD040 75%,#CC40FF 100%)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    backgroundClip: "text",
                  }}
                >
                  PUYO PUYO
                </div>
              )}
              <StartButton label={phase === "gameover" ? "RETRY" : "START"} onClick={startGame} />
              {phase === "idle" && (
                <div
                  style={{
                    color: "rgba(255,255,255,0.35)",
                    fontSize: 11,
                    letterSpacing: 1,
                    textAlign: "center",
                    lineHeight: 2.2,
                  }}
                >
                  ← → 移動 ／ ↑ or Z 回転
                  <br />↓ 落とす ／ Space 即落とし
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right panel — controls / touch */}
        <div style={PANEL}>
          <FieldLabel>CONTROLS</FieldLabel>
          {(
            [
              ["← →", "移動"],
              ["↑ / Z", "回転"],
              ["↓", "下移動"],
              ["Space", "即落とし"],
            ] as [string, string][]
          ).map(([k, v]) => (
            <div key={k} style={{ marginTop: 14 }}>
              <div style={{ color: "#CC88FF", fontFamily: "monospace", fontWeight: 700, fontSize: 14 }}>
                {k}
              </div>
              <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 11, marginTop: 2 }}>{v}</div>
            </div>
          ))}

          <div style={{ marginTop: 24 }}>
            <FieldLabel>HINT</FieldLabel>
            <button
              onClick={() => setSuggestEnabled((v) => !v)}
              style={{
                marginTop: 10,
                width: "100%",
                padding: "10px 0",
                background: suggestEnabled ? "rgba(255,208,50,0.2)" : "rgba(150,100,255,0.15)",
                border: `1px solid ${suggestEnabled ? "rgba(255,208,50,0.7)" : "rgba(150,100,255,0.3)"}`,
                borderRadius: 10,
                color: suggestEnabled ? "#FFD040" : "#CC88FF",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                letterSpacing: 2,
                transition: "all 0.2s",
              }}
            >
              {suggestEnabled ? "ON" : "OFF"}
            </button>
          </div>

          <div style={{ marginTop: 20 }}>
            <FieldLabel>TOUCH</FieldLabel>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 10 }}>
              {(
                [
                  ["←", () => moveH(-1)],
                  ["→", () => moveH(1)],
                  ["↓", softDrop],
                  ["↺", rotate],
                ] as [string, () => void][]
              ).map(([label, action]) => (
                <TouchBtn key={label} label={label} onAction={action} />
              ))}
            </div>
            <TouchBtn label="DROP" onAction={hardDrop} wide />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PuyoBall({ color, size }: { color: PuyoColor; size: number }) {
  const t = COLOR_THEME[color];
  const s = size - 4;
  return (
    <div
      style={{
        width: s,
        height: s,
        borderRadius: "50%",
        background: `radial-gradient(circle at 33% 28%, ${t.light} 0%, ${t.primary} 55%, rgba(0,0,0,0.75) 100%)`,
        boxShadow: `0 0 ${s / 2}px ${t.glow}, 0 0 ${s}px ${t.glow.replace("0.9", "0.22")}, inset 0 -3px 6px rgba(0,0,0,0.5)`,
        position: "relative",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: "12%",
          left: "18%",
          width: "30%",
          height: "26%",
          borderRadius: "50%",
          background: "rgba(255,255,255,0.65)",
          filter: "blur(2px)",
        }}
      />
    </div>
  );
}

function Stat({ label, value, glow }: { label: string; value: string; glow: string }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <FieldLabel>{label}</FieldLabel>
      <div
        style={{
          fontSize: 24,
          fontWeight: 700,
          fontFamily: "monospace",
          color: "#fff",
          textShadow: `0 0 18px ${glow}`,
          marginTop: 6,
        }}
      >
        {value}
      </div>
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 10, letterSpacing: 3, color: "rgba(255,255,255,0.38)", fontWeight: 600 }}>
      {children}
    </div>
  );
}

function StartButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "13px 46px",
        background: "linear-gradient(135deg, #8020FF 0%, #FF20C0 100%)",
        border: "none",
        borderRadius: 100,
        color: "#fff",
        fontSize: 17,
        fontWeight: 700,
        cursor: "pointer",
        letterSpacing: 3,
        boxShadow: "0 0 40px rgba(180,32,255,0.5)",
        transition: "transform 0.12s, box-shadow 0.12s",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.transform = "scale(1.06)";
        (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 60px rgba(180,32,255,0.75)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)";
        (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 40px rgba(180,32,255,0.5)";
      }}
    >
      {label}
    </button>
  );
}

function TouchBtn({
  label,
  onAction,
  wide,
}: {
  label: string;
  onAction: () => void;
  wide?: boolean;
}) {
  const base: CSSProperties = {
    background: "rgba(150,100,255,0.15)",
    border: "1px solid rgba(150,100,255,0.3)",
    borderRadius: 10,
    color: "#CC88FF",
    fontSize: wide ? 12 : 20,
    fontWeight: 700,
    padding: "10px 0",
    cursor: "pointer",
    userSelect: "none",
    letterSpacing: wide ? 2 : 0,
    width: "100%",
    marginTop: wide ? 6 : 0,
    display: "block",
    textAlign: "center",
  };
  return (
    <button onPointerDown={onAction} style={base}>
      {label}
    </button>
  );
}

const PANEL: CSSProperties = {
  background: "rgba(255,255,255,0.04)",
  backdropFilter: "blur(20px)",
  border: "1px solid rgba(255,255,255,0.07)",
  borderRadius: 20,
  padding: 24,
  minWidth: 140,
  color: "white",
};
