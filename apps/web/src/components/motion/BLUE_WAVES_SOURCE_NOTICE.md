# Blue Waves / Mesh drift source notice

Attribution: Azhar Alishan (@azharalishan43), 21st.dev Shader Builder, Mesh drift.
Upstream: https://21st.dev/@azharalishan43/components/blue-waves
User provided KPSS_V5_Blue_Waves_Source.zip on 2026-10-31.
Original blue-waves.tsx SHA256: bd65050d815903f879b38fc42e6a0df4ab0f5ed1ec8cfc1f84a9d943dd74290d.

The upstream component page explicitly lists MIT License. The provided archive and public rendered preview contain no complete component-specific copyright/license notice. This file records verified metadata, not an invented author notice or inferred copyright year. Exact full upstream notice must be retained before publication/merge/distribution; that check is OPEN. No publication is authorized or performed in this task.

BlueWaves.tsx preserves original VERT, FRAG, colors and entire UNIFORMS recipe; lifecycle adapted for raster/FPS limits, Glass-priority static frame, reduced motion, low power, visibility, context loss/restore and cleanup. No source for other Stage 7 components is introduced.


## Visual integration refinement — 2026-10-31

VERT, FRAG, UNIFORMS recipe and palette remain byte-equivalent after newline normalization. The runtime display adapter now sends a softer u_grain amplitude: source grain × 0.45 × min(1, rasterWidth/cssWidth, rasterHeight/cssHeight). This is an explicit presentation adaptation, not a claim of unchanged rendered grain. Raster/FPS budgets and single-background/Glass-priority lifecycle stay unchanged. A static CSS daylight field blends the navbar/header; no new WebGL pass, post-process blur or dependency. Exact full upstream license notice remains OPEN as above.
