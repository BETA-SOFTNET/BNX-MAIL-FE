import assert from "node:assert/strict";
import { computeMoreOptionsPosition } from "./moreOptionsPosition.js";

// 1. Standard desktop placement below trigger (independent of email card height via portal)
{
  const pos = computeMoreOptionsPosition({
    triggerRect: { top: 220, bottom: 250, left: 960, right: 990 },
    viewport: { width: 1280, height: 800 },
    measuredHeight: 228,
  });

  assert.equal(pos.placement, "bottom");
  assert.equal(pos.top, 254); // bottom (250) + gap (4)
  assert.equal(pos.bottom, null);
  assert.equal(pos.width, 192);
  assert.equal(pos.left, 798); // 990 - 192
  assert.ok(pos.maxHeight >= 228, `Expected maxHeight >= 228, got ${pos.maxHeight}`);
}

// 2. Near bottom of viewport -> automatically flips upward
{
  const pos = computeMoreOptionsPosition({
    triggerRect: { top: 690, bottom: 720, left: 960, right: 990 },
    viewport: { width: 1280, height: 800 },
    measuredHeight: 228,
  });

  assert.equal(pos.placement, "top");
  assert.equal(pos.top, null);
  assert.equal(pos.bottom, 800 - (690 - 4)); // 114
  assert.ok(pos.maxHeight >= 228, `Expected upward maxHeight >= 228, got ${pos.maxHeight}`);
}

// 3. Near top of viewport -> keeps downward placement
{
  const pos = computeMoreOptionsPosition({
    triggerRect: { top: 40, bottom: 70, left: 960, right: 990 },
    viewport: { width: 1280, height: 800 },
    measuredHeight: 228,
  });

  assert.equal(pos.placement, "bottom");
  assert.equal(pos.top, 74);
  assert.equal(pos.bottom, null);
  assert.ok(pos.maxHeight >= 228);
}

// 4. Constrained short viewport (mobile landscape) -> constrains maxHeight for internal overflow-y scrolling
{
  const pos = computeMoreOptionsPosition({
    triggerRect: { top: 140, bottom: 170, left: 400, right: 430 },
    viewport: { width: 640, height: 320 },
    measuredHeight: 228,
  });

  // spaceAbove = 140 - 4 - 8 = 128; spaceBelow = 320 - 170 - 4 - 8 = 138
  assert.equal(pos.placement, "bottom");
  assert.equal(pos.top, 174);
  assert.equal(pos.maxHeight, 138);
  assert.ok(pos.top + pos.maxHeight <= 320 - 8);
}

// 5. Constrained viewport where above has more room than below -> flips upward & caps maxHeight
{
  const pos = computeMoreOptionsPosition({
    triggerRect: { top: 210, bottom: 240, left: 400, right: 430 },
    viewport: { width: 640, height: 320 },
    measuredHeight: 228,
  });

  assert.equal(pos.placement, "top");
  assert.equal(pos.bottom, 320 - (210 - 4)); // 114
  assert.equal(pos.maxHeight, 198); // 320 - 114 - 8
  assert.ok(pos.maxHeight < 228);
}

// 6. Very narrow mobile screen (320px) with left-aligned action icons -> clamps horizontal left >= margin
{
  const pos = computeMoreOptionsPosition({
    triggerRect: { top: 200, bottom: 230, left: 100, right: 130 },
    viewport: { width: 320, height: 640 },
    measuredHeight: 228,
  });

  assert.equal(pos.left, 8);
  assert.ok(pos.left + pos.width <= 320 - 8);
}

// 7. Tablet screen near right edge -> clamps horizontal right edge cleanly
{
  const pos = computeMoreOptionsPosition({
    triggerRect: { top: 200, bottom: 230, left: 740, right: 772 },
    viewport: { width: 768, height: 1024 },
    measuredHeight: 228,
  });

  assert.ok(pos.left + pos.width <= 768 - 8);
  assert.equal(pos.left, 568); // 768 - 192 - 8
}

console.log("moreOptionsPosition tests passed!");
