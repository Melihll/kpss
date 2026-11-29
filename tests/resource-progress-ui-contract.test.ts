import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("P1-08B Resources page progress UI contract", () => {
  const page = readFileSync(
    new URL("../apps/web/src/pages/ResourcesPage.tsx", import.meta.url),
    "utf8",
  );
  const drawer = readFileSync(
    new URL("../apps/web/src/components/ResourceProgressDrawer.tsx", import.meta.url),
    "utf8",
  );

  it("loads real page progress and keeps time forecasts separate from material progress", () => {
    expect(page).toContain("useResourcePageMarks");
    expect(page).toContain("pageProgressByResource");
    expect(page).toContain("resource.progressPercent");
    expect(page).toContain("resourceProgressPercent(");
    expect(page).toContain("Materyal ilerlemesi bilinmiyor");
    expect(page).not.toContain("resource.completed ? 100");
    expect(page).toContain("Kaldığım yer");
    expect(page).toContain("<ResourceInspectionDrawer");
    expect(page).not.toContain("onPageSaved=");
  });

  it("preserves the existing workspace writer while the library opens read-only inspection", () => {
    expect(drawer).toContain('preparePageCheckpoint(resource.resourceId, progress, expectedUserId)');
    expect(drawer).toContain('savePageCheckpoint(prepared, parsed, pendingCommand.current, expectedUserId)');
    expect(drawer).not.toContain("weekly-plan");
    expect(drawer).not.toContain("recalculate");
    expect(drawer).not.toContain("resource_unit_progress");
    expect(drawer).not.toContain("resources.status");
  });

  it("states that saving page progress does not automatically change the plan", () => {
    expect(drawer).toContain("çalışma planını otomatik olarak değiştirmez");
  });
});
