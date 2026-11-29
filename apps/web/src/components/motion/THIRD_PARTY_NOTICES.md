# V4.3 motion sources

Retrieved 2026-10-28 from the official repositories. The accompanying license files are preserved verbatim.

## React Bits — David Haz

License: MIT with Commons Clause. See [REACT_BITS_LICENSE.md](./REACT_BITS_LICENSE.md). Embedding these components in this application is permitted; selling or redistributing the component collection itself is restricted.

Upstream TypeScript sources:

- [Gradient ASCII](https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Backgrounds/GradientASCII)
- [Gooey Nav](https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Components/GooeyNav)
- [Electric Border](https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Animations/ElectricBorder)
- [Click Spark](https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Animations/ClickSpark)
- [Stepper](https://github.com/DavidHDev/react-bits/tree/main/src/ts-default/Components/Stepper)

The actual shader/particle/spring implementations are retained. Adaptations: strict TypeScript indexing; Router links; one shared reduced-motion owner; animation frame limits; visibility and resource cleanup; one document capture event layer and noninteractive top-layer spark portal; existing icon component in place of HugeIcons; caller-owned step permissions and completion markers. GPU cleanup preserves the reusable canvas context for React StrictMode.

## Orbit Ring Stats — Hamza Al-Bulushi / Vitrine

[Original source](https://github.com/ham7a311/Vitrine/tree/main/src/registry/stats/orbit-ring-stats), MIT. See [ORBIT_LICENSE.md](./ORBIT_LICENSE.md). Source conic arcs, rolling numerals, orbiting labels and hover flood are retained. Adaptations cover actual/planned values, zero goals, overrun semantics, keyboard focus, reduced motion and offscreen cleanup.

## Donut interaction reference

[Donut Chart by Ravi Katiyar](https://21st.dev/@ravikatiyar162/components/donut-chart) was inspected as an interaction reference. Full source retrieval was account gated (HTTP 403); its source license could not be verified. No source from it was copied. WeeklyDonut is an independently authored accessible SVG implementation. This limitation is explicit in the delivery report.

No new package dependency was added. Commune, Bustle Sans and Helvena font binaries are not bundled; licensed exact fonts remain a visual integration gap.


## CountUp — React Bits (Stage 6, ADAPTED)

Source: https://github.com/DavidHDev/react-bits/blob/14330e6963f6c5ddd773ee2af844d0630c22b958/src/ts-default/TextAnimations/CountUp/CountUp.tsx
License: MIT + Commons Clause, copyright 2026 David Haz. Full notice in COUNT_UP_LICENSE.md. Count-only expo easing, formatting and initial in-view behavior adapted to native IntersectionObserver/requestAnimationFrame. No motion/react dependency, rolling mode or hover replay. Stable accessible final value, shared once-key store and reduced-motion cleanup added.

## Today typography — Fraunces / Sora

Original unmodified Google Fonts WOFF2 binaries, SIL Open Font License 1.1. See public/fonts/v5/{Fraunces,Sora}-OFL.txt and SOURCES.md. CSS family aliases KPSS Fraunces / KPSS Sora isolate Today typography from the preserved navbar, Orbit and Focus. No licensed Commune/Bustle/Helvena binaries were obtained or bundled.


## Blue Waves / Mesh drift — Azhar Alishan, 21st.dev (Stage 7 partial scope)

Upstream: https://21st.dev/@azharalishan43/components/blue-waves
User-supplied source, SHA256 bd65050d815903f879b38fc42e6a0df4ab0f5ed1ec8cfc1f84a9d943dd74290d. VERT, FRAG and UNIFORMS recipe retained verbatim (newline normalization only); product rendering lifecycle ADAPTED. Upstream page lists MIT. Package and public preview have no component-specific complete copyright/license notice: see BLUE_WAVES_SOURCE_NOTICE.md; public redistribution clearance remains pending exact notice. No other Stage 7 components were changed.


## Stage 7 final integration (2026-11-01)

Current per-component provenance, ORIGINAL/ADAPTED/RECREATED/BLOCKED/NOT APPLICABLE status and unresolved redistribution notices are in [STAGE7_SOURCE_NOTICES.md](./STAGE7_SOURCE_NOTICES.md). Complete additional Timer MIT notice: SINAUI_LICENSE. Historical partial-scope statements above are retained as history. No Next.js, styled-jsx, motion, font or other runtime dependency was added by this integration.
