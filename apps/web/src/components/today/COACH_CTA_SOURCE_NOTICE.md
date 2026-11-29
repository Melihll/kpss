# Koça Sor CTA — ADAPTED Rainbow Borders Button

Reference: https://21st.dev/@muhammad-binsalman/components/rainbow-borders-button, Muhammad bin Salman. The user supplied the React/CSS source directly in this chat for this integration. No account, purchase, CLI or new code entitlement was used.

Preserved source mechanism: both `::before` and `::after`, 45-degree repeated linear gradient, background-size 400%, -2px inset / +4px dimensions, negative stacking and a 20-second linear infinite cycle with positions 0 → 400% → 0. Namespaced to `coach-rainbow-cta` / `coach-rainbow`. Original source is retained, whitespace-formatted, in the local review evidence folder recorded by `V5_COACH_RAINBOW_CTA.md`.

Adaptations: normal project CSS replaces style-jsx; no min-h-screen or sample page layout. Latest user revision restores the source's exact pink/blue/green/yellow/red gradient, black face, weight 900 and full 50px glow. Geist and the existing 48px accessible target/layout are retained. The user-supplied mascot PNG replaces Sparkle, copied byte-for-byte at `/brand/coach-mascot.png`; CSS crops empty margins without modifying the image. Native button and actual AppShell Coach handler remain. Page/offscreen pause, shared reduced-motion and OS media query, observer/listener cleanup remain. No new dependency or WebGL. This supersedes the earlier navy/sage/7px local adaptation.

The supplied source contains no complete license/copyright notice. No MIT grant for this specific component is inferred from unrelated components. Local adaptation is explicitly user requested; exact upstream redistribution notice remains OPEN before any future publication. No publication/deployment is authorized or performed here. Existing Trophy/Phosphor notices remain intact.
