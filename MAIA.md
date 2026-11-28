# M8 (stretch): Maia in the browser — feasibility study

**Verdict: feasible with Maia-3 5M, but not yet integrated.** Converting the model means running the Maia-3 project's own Python code locally. In this session that step needs explicit permission, because it executes third-party code from a cloned repository. Everything below is what I could verify without running it.

## What exists (checked November 2026)

| Model | Params | Checkpoint | Notes |
|---|---|---|---|
| Maia-1 (`maia-1100` … `maia-1900`) | ~1–2M each | lc0 `.pb.gz`, one net per rating band | Older. Nine separate nets. Needs an lc0-weights → ONNX converter. |
| **Maia3-5M** (`UofTCSSLab/Maia3-5M`) | ~5M | 21 MB PyTorch `.pt` | **One model conditioned on both players' Elo.** Trained on Lichess games Jan 2023 – Jul 2025. |
| Maia3-23M / 79M | 23M / 79M | 92 MB / 316 MB | Too heavy to download and cache offline on a Chromebook or phone. |

- **Licence:** Maia-3 is AGPL-3.0, which is compatible with this GPL-3.0 project (Stockfish). Fine for personal use; any public deployment must offer the source.
- **Reported accuracy:** the Maia-3 family matches 57% of human moves (paper, ICLR 2026). The per-size breakdown for 5M is in the paper.

## Inference path (read from the official code, `CSSLab/maia3`)

- **Input:** tokens of shape `(1, 64, 97)`:
  - 64 squares × 12 piece planes × 8 history positions;
  - one "ponder" scalar (0 at inference);
  - the board is mirrored when Black is to move.
- **Plus** two integer Elo inputs (self, opponent), interpolated inside the model between two learned embeddings.
- **Output:** 4352 move logits (64×64 from-to pairs + 256 promotions), masked to legal moves, then softmax.
- **Operators:** standard transformer pieces (linear, multi-head attention with an additive bias, RMSNorm, GELU, einsum, embedding). All have ONNX equivalents (opset ≥ 17), so `torch.onnx.export` should work.
- **Encoding:** simple enough to port to TypeScript (~100 lines, using chess.js).

## Cost estimate in the browser

- **Compute:** ~2 × 5M params × 64 tokens ≈ 0.6 GFLOP per position. onnxruntime-web (WASM + SIMD) on a mid-range laptop should take roughly 60–150 ms. Expect 2–3× that on a Chromebook. That's fine: a bot needs one inference per move.
- **Download:**
  - model ≈ 21 MB fp32, or ≈ 5–6 MB with int8 dynamic quantisation;
  - plus the onnxruntime-web WASM runtime (~10 MB).
  - Total extra offline cache ≈ 16 MB. Acceptable, but it should be **opt-in** ("Human-like mode" in Settings), downloaded on demand.

## How it would plug in (design ready, code not written)

1. **Bots (rungs ~1100–1900 Lichess):** replace the hand-built "human appeal" and error model with Maia's move distribution at the bot's Elo:
   `weight_i ∝ p_maia(i)^α · exp(−loss_i / T)`.
   Keep the Stockfish guards (no missed mate-in-1 at 1800+). Then re-run `npm run calibrate`, since the strength would change.
2. **"Creative" tag (PLAN R7):** replace the heuristic "unusual feature" rule with the real definition: *sound and Maia gives it < 10% probability at your rating*.
3. **Profile:** a "how human-typical are your moves" stat (average Maia probability of your moves at your estimated rating).

## To continue

Allow running the Maia-3 Python package locally (in an isolated venv in the scratchpad). Then the next steps are:

1. export `maia3-5m.onnx` and verify its outputs match PyTorch on test positions;
2. quantise to int8 and check the top-move agreement is preserved;
3. measure onnxruntime-web speed in headless Chromium;
4. port the tokenizer to TypeScript;
5. wire it into the bot layer and the Creative classifier behind a setting;
6. recalibrate.
