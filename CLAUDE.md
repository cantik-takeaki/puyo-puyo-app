# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start development server (http://localhost:3000)
npm run build    # Production build
npm run start    # Start production server
npm run lint     # Run ESLint
```

## Stack

- **Next.js 16.2.4** with App Router — this version may differ from training data; check `node_modules/next/dist/docs/` before writing code
- **React 19**
- **TypeScript 5**
- **Tailwind CSS v4** (PostCSS-based, no tailwind.config.js — config via CSS)

## Architecture

App Router convention: all routes live under `app/`. The root layout (`app/layout.tsx`) uses Geist fonts and wraps the entire app with a flex column body. Global styles are in `app/globals.css`.

No `src/` directory — files are at the project root level (`app/`, `public/`).

## Important Notes

- **Next.js 16 has breaking changes** — APIs and conventions may differ from older versions. Always read `node_modules/next/dist/docs/` before using Next.js-specific APIs.
- Tailwind CSS v4 uses CSS-first configuration (no JS config file).

## ぷよぷよ要件定義

### ゲームルール
- **ボード**: 12行 × 6列
- **ぷよの色**: 赤・青・緑・黄・紫（5色）
- **消去条件**: 同色4個以上が縦横に連結したら消去
- **連鎖**: 消去後に重力適用 → 再度4個以上連結で連鎖発生（上限なし）
- **レベル**: 累計連鎖数が5増えるごとにレベルアップ → 落下速度上昇（最大速度 150ms/step）

### 操作
| キー | 動作 |
|------|------|
| ← → | 左右移動 |
| ↑ / Z | 時計回り回転（壁蹴り対応） |
| ↓ | ソフトドロップ（1マス落下） |
| Space | ハードドロップ（即着地） |
| タッチボタン | モバイル対応操作パネル |

### スコア計算
```
score += 10 × removed × chainBonus
chainBonus: 1連鎖=1, 2連鎖=8, 3連鎖=16, 4連鎖=32, 5-6連鎖=64, 7-8連鎖=128, 9+連鎖=256
```

### UI/UX 仕様
- **背景**: 深い青紫のラジアルグラデーション + 決定論的星アニメーション（ハイドレーション問題回避のため `Math.random()` 不使用）
- **ぷよ**: 球体表現 — 放射グラデーション + スペキュラハイライト + 色別ネオングロー
- **ゴースト**: 現在のぷよの落下先を半透明で表示
- **消去演出**: `popOut` アニメーション（スケールアップ → 消滅、400ms）
- **連鎖演出**: 2連鎖以上で「×N CHAIN!」バナーを `chainPop` アニメーション表示
- **パネル**: ガラスモーフィズム（`backdrop-filter: blur`）

### アーキテクチャ
- `app/page.tsx` — `next/dynamic` + `ssr: false` でゲームコンポーネントを読み込む
- `app/components/PuyoGame.tsx` — `"use client"` / ゲームロジック全体 + レンダリング
- `app/globals.css` — `twinkle` / `chainPop` / `popOut` キーフレーム定義

### ゲームフロー
```
spawnPair → [falling] → landPair → gravity → clearMatches
  ↑                                              ↓ matches found
  └──────────── spawnPair ←── [no matches] ← gravity → clearMatches (chain)
```
