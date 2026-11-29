# V5 third-party source record

Verified 2026-10-29. These records supersede the earlier V5 inventory that marked every source as gated. Original input hashes and preservation checks are in V5_SOURCE_MANIFEST.json. Sources were read as code/data, never executed as instructions.

## Glass Fold — Meer bahadin

User-provided files: C:/Users/drlme/Documents/kpss-v5-components/glass-fold/Component.tsx and Usage.tsx. Publisher: https://21st.dev/@meerbahadin10/components/glass-fold (MIT License). The complete local component includes the actual vertex/fragment shaders, WebGL uniform/render loop and hex conversion; the publisher's usage matches its interface, colors and defaults. Its lit folds were also compared to the publisher's public preview. This is not a CSS recreation.

VERTEX and FRAGMENT are identical after newline normalization; SHA256 evidence is in the manifest. Product adapters: shared reduced-motion preference; static redraw on resize; desktop/coarse-pointer frame caps of 30/20 draws per second and DPR caps of 1.5/1; hidden/offscreen pause; RAF/listener/observer/GPU cleanup. The caps are scheduling limits, not measured performance guarantees. A failed WebGL context leaves the ordinary dark card background visible.

License evidence is the component publisher's explicit MIT grant. No LICENSE file was supplied with the local files and no repository license was confirmed for Gradflow. Do not describe the entire Gradflow repository as MIT verified. Publisher attribution and the standard MIT permission text are retained below.

## Hyperiux Border Beam — Hyperiux

Actual source: https://github.com/Hyperiux-Immersion-Labs/hyperiux-components/blob/main/registry/effects/components/border-beam/index.tsx
Registry record: registry/effects/components/border-beam/registry.json, version 1.0.2, free effect.

The exact LICENSE_EFFECTS file is preserved beside this file as HYPERIUX_LICENSE_EFFECTS. Registry effects are MPL-2.0; the root CLI license and 21st MIT metadata do not supersede it. This modified source file remains MPL-2.0. If distributing an executable containing it, make the corresponding covered source/modifications available under that license.

Retained the real beam implementation, presets, generated CSS, masks and animation math. Removed the trailing demonstration component and its unused ShoppingCart import (no lucide dependency needed). Added the shared motion preference and mapped it into the original paused-animation selector. The product uses the original line/ocean preset. Upstream's ts-nocheck is retained; passing the app typecheck does not prove the vendor implementation itself is fully typechecked. No source algorithm was replaced by a substitute border.

## Motiq Border Beam Panel — Mahammad Rustamov

Original registry: https://motiq.dev/r/border-beam-panel.json
Hooks: https://motiq.dev/r/primitives.json
License: https://github.com/RMahammad/motiq/blob/main/LICENSE — MIT, Copyright (c) 2026 Mahammad Rustamov. Full text in MOTIQ_LICENSE.

Retained the original two conic comets, alpha mask, angular velocity spring and hover/focus acceleration. Copied its two required hooks into motiq-primitives.ts. Adapted the import paths, replaced the one base Tailwind utility string with equivalent local CSS and used string joining for this component's string-only cn calls. This avoids clsx/tailwind-merge dependencies. Caller supplies the shared reduced-motion preference, colors and card content. Existing Coach handler remains the owner of access; the panel does not send messages or mutate plans.

## Existing accepted sources

GooeyNav.tsx, OrbitRingStats.tsx, orbit-ring-stats.css, ClickSpark.tsx and Stepper.tsx are byte-identical to the preserved pre-V5 copy. Their existing license notices remain in THIRD_PARTY_NOTICES.md. The Orbit card's preserved dark presentation remains isolated from the light V5 theme.

## Other source research — not integrated in this review

- Blue Waves: BLOCKED. No original shader supplied or acquired. https://21st.dev/@azharalishan43/components/blue-waves. Plain ice background remains visibly incomplete; no imitation is named Blue Waves.
- Designali Shiny Button: BLOCKED. Usage is not Component.tsx. https://21st.dev/@designali-in/components/shiny-button. The unrelated Hyperiux or Magic UI button is not the selected source.
- DHxWhy Changelog Timeline: BLOCKED. The public CCgather repository has an Apache-2.0 license; the selected 21st component is labelled MIT. A repository containing changelog data does not establish the exact selected component. Native task disclosures are a functional scaffold, not that timeline.
- Agent Dock: ORIGINAL SOURCE AVAILABLE, integration pending. https://www.dqnamo.com/experiments/agent-dock publishes the complete AgentDock.tsx; the linked 21st page attributes dqnamo and MIT. Uses motion/react, Phosphor and next/image. Motion is not currently installed. Next image must be adapted for Vite; working/error/completion state must follow the existing Coach request owner, and the inert demo Voice control must not imply a new voice feature. No demo delay or fake status was imported.
- Ruixen VideoPlayerPro: ORIGINAL SOURCE AVAILABLE, integration/license-text verification pending. Official repository source registry/ruixenui/video-player-pro.tsx was inspected and hashed. It accepts direct video src and uses motion/react; it cannot replace the existing YouTube API/resume/progress contract. The research file's free-catalog MIT claim was not promoted to a verified exact license file.
- Timer: Svelte original public, selected React port BLOCKED. https://github.com/ebnsina/sinaui, src/lib/ui/Timer.svelte. No alternate session time authority was introduced.
- Jakob Background/Silk, Induction Button, Animated Status Badge, Bottom Nav Bar, Donut Chart: exact selected implementation/source license remains BLOCKED or unresolved. No differently authored shader/chart is relabelled as the original.
- Exact Commune/Bustle Sans binaries absent; system serif/grotesk fallbacks remain. No licensed font was downloaded.

## Glass Fold MIT permission text

Attribution: Meer bahadin (@meerbahadin10), Glass Fold / GradFlow. Publisher: https://21st.dev/@meerbahadin10/components/glass-fold, published under MIT License (verified 2026-10-29). This attribution records the publisher; no upstream repository copyright year is asserted.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
