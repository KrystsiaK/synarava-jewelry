import { describe, expect, it } from "vitest";

import {
  mergeReviewPhotoSelection,
  removeReviewPhotoAt,
} from "@/lib/reviews/photo-selection";

function fakeFile(name: string, size = 100): File {
  const bytes = new Uint8Array(size);
  return new File([bytes], name, { type: "image/jpeg" });
}

describe("mergeReviewPhotoSelection", () => {
  it("keeps counter, list and payload in sync after add/remove/add", () => {
    const a = fakeFile("a.jpg");
    const b = fakeFile("b.jpg");
    const c = fakeFile("c.jpg");
    const d = fakeFile("d.jpg");

    let files = mergeReviewPhotoSelection([], [a, b]).files;
    expect(files).toHaveLength(2);

    files = mergeReviewPhotoSelection(files, [c]).files;
    expect(files.map((f) => f.name)).toEqual(["a.jpg", "b.jpg", "c.jpg"]);

    files = removeReviewPhotoAt(files, 1); // remove middle (b)
    expect(files.map((f) => f.name)).toEqual(["a.jpg", "c.jpg"]);

    files = mergeReviewPhotoSelection(files, [d]).files;
    expect(files.map((f) => f.name)).toEqual(["a.jpg", "c.jpg", "d.jpg"]);
    expect(files).toHaveLength(3);
  });

  it("rejects a 4th file without mutating the list", () => {
    const files = [fakeFile("a.jpg"), fakeFile("b.jpg"), fakeFile("c.jpg")];
    const result = mergeReviewPhotoSelection(files, [fakeFile("d.jpg")]);
    expect(result.error).toBe("tooMany");
    expect(result.files).toHaveLength(3);
    expect(result.files.map((f) => f.name)).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
  });
});
