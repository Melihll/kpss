# Trophy Streak Card / Streak Badge — ADAPTED

Upstream: https://github.com/trophyso/ui, pinned commit `040f56d1773568a84cb8ebf50d53807ef36d791d`.

- [Streak Card](https://github.com/trophyso/ui/blob/040f56d1773568a84cb8ebf50d53807ef36d791d/apps/www/registry/trophy/ui/streak-card.tsx)
- [Streak Badge](https://github.com/trophyso/ui/blob/040f56d1773568a84cb8ebf50d53807ef36d791d/apps/www/registry/trophy/ui/streak-badge.tsx)
- [Internal week-calendar source](https://github.com/trophyso/ui/blob/040f56d1773568a84cb8ebf50d53807ef36d791d/apps/www/registry/trophy/ui/streak-calendar.tsx)
- [MIT license](https://github.com/trophyso/ui/blob/040f56d1773568a84cb8ebf50d53807ef36d791d/LICENSE.md), **Copyright (c) 2026 Trophy**. Full unmodified notice ships at `/licenses/TROPHY_UI_MIT.txt` (`apps/web/public/licenses/TROPHY_UI_MIT.txt`).

The official `https://ui.trophy.so/r/streak-card.json` and `streak-badge.json` TSX contents matched this pinned source after newline normalization. Original files, registry responses, license and SHA256 manifest are retained in the local review evidence folder recorded in `docs/product/V5_TROPHY_STUDY_STREAK.md`.

Only StreakCard and StreakBadge are adapted. Badge retains the icon/value/unit/subtitle hierarchy and forwardRef; the compact daily Turkish variant is now a native disclosure button instead of a passive status. Card retains its header/action, current value, Monday-first seven-cell week, optional statistics and how-it-works disclosure. Its internal week is specialized to read-only verified daily states; no separately exported Trophy calendar component, month/year views, freezes or no-op day buttons are included.

Warm Frost/Geist CSS replaces Tailwind/cva, and existing Phosphor icons replace lucide. No Trophy package/SDK, Radix tooltip, date dependency, Tailwind v4 or UI framework was installed. The accessible wrapper adds a non-modal dialog, Escape/outside/focus-leave closure, focus return, inert closing state, finite entry/check transitions and reduced-motion support. This is an adaptation, not a byte-identical upstream copy.

Trophy documentation's example data and SDK calls are not product data contracts. No Trophy service is contacted. Current integration is explicitly DEMO in the synthetic LOCAL preview; real-history qualification remains BLOCKED.
