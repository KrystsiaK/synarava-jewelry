export type FrameSample = {
  clipHeight: number;
  gap: number;
  inlineHeight: string;
};

export function assertHeightAnimation(
  samples: FrameSample[],
  direction: "expand" | "collapse",
): void {
  if (samples.length < 5) {
    throw new Error(`expected >= 5 frames, got ${samples.length}`);
  }

  const heights = samples.map((s) => s.clipHeight);
  const roundedUnique = new Set(heights.map((h) => Math.round(h * 10) / 10));
  if (roundedUnique.size < 5) {
    throw new Error(
      `expected >= 5 distinct clip heights, got ${roundedUnique.size} (${[...roundedUnique].join(", ")})`,
    );
  }

  const start = heights[0]!;
  const end = heights[heights.length - 1]!;
  if (Math.abs(end - start) <= 8) {
    throw new Error(`height delta too small: ${start} → ${end}`);
  }

  const growing = end > start;
  for (let i = 1; i < heights.length; i++) {
    const prev = heights[i - 1]!;
    const curr = heights[i]!;
    if (growing && curr < prev - 1) {
      throw new Error(`non-monotonic expand at frame ${i}: ${prev} → ${curr}`);
    }
    if (!growing && curr > prev + 1) {
      throw new Error(`non-monotonic collapse at frame ${i}: ${prev} → ${curr}`);
    }
  }

  if (direction === "expand" && end <= start) {
    throw new Error(`expand direction but end ${end} <= start ${start}`);
  }
  if (direction === "collapse" && end >= start) {
    throw new Error(`collapse direction but end ${end} >= start ${start}`);
  }

  const gaps = samples.map((s) => s.gap);
  const baseGap = gaps[0]!;
  for (const gap of gaps) {
    if (Math.abs(gap - baseGap) > 1) {
      throw new Error(`gap drift: ${baseGap} vs ${gap}`);
    }
  }
}