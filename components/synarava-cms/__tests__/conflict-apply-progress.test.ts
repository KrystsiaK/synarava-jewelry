import { describe, expect, it } from "vitest";

import {
  countConflictApplySteps,
  formatPublicationsDisplay,
} from "@/components/synarava-cms/conflict-resolver-shared";

describe("countConflictApplySteps", () => {
  it("counts one step for a field-level batch", () => {
    expect(countConflictApplySteps([
      { wholeRecord: false },
      { wholeRecord: false },
    ])).toBe(1);
  });

  it("counts one step per whole-record entry", () => {
    expect(countConflictApplySteps([
      { wholeRecord: true },
      { wholeRecord: true },
      { wholeRecord: true },
    ])).toBe(3);
  });

  it("adds field batch + whole-record steps", () => {
    expect(countConflictApplySteps([
      { wholeRecord: false },
      { wholeRecord: false },
      { wholeRecord: true },
      { wholeRecord: true },
    ])).toBe(3);
  });

  it("returns 0 for an empty preview", () => {
    expect(countConflictApplySteps([])).toBe(0);
  });
});

describe("formatPublicationsDisplay", () => {
  it("joins channel names with a middle dot", () => {
    const raw = JSON.stringify([
      { isPublished: true, publication: { id: "1", name: "GraphiQL App" } },
      { isPublished: true, publication: { id: "2", name: "Facebook & Instagram" } },
    ]);
    expect(formatPublicationsDisplay(raw)).toBe("GraphiQL App · Facebook & Instagram");
  });

  it("leaves non-JSON values unchanged", () => {
    expect(formatPublicationsDisplay("Online Store")).toBe("Online Store");
  });
});
