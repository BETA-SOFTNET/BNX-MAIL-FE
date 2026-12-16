/**
 * Computes fixed viewport coordinates and size constraints for the portalized
 * Three-Dot More Options dropdown in EmailDetails so it is never clipped by
 * parent overflow-hidden containers (e.g., short emails), flips upward when
 * space below is insufficient, stays inside narrow mobile viewports, and caps
 * maxHeight with internal scrolling when viewport height is constrained.
 */

export const computeMoreOptionsPosition = ({
  triggerRect,
  viewport = { width: 1024, height: 768 },
  preferredWidth = 192,
  measuredWidth = null,
  measuredHeight = null,
  estimatedHeight = 240,
  maxMenuHeight = 420,
  margin = 8,
  gap = 4,
}) => {
  const vw = Math.max(200, Number(viewport?.width) || 1024);
  const vh = Math.max(160, Number(viewport?.height) || 768);

  const safeTrigger = {
    top: Number(triggerRect?.top) || 0,
    bottom: Number(triggerRect?.bottom) || 0,
    left: Number(triggerRect?.left) || 0,
    right: Number(triggerRect?.right) || 0,
  };

  const maxAvailableWidth = Math.max(160, vw - margin * 2);
  const targetWidth =
    typeof measuredWidth === "number" && measuredWidth > 0
      ? Math.max(preferredWidth, measuredWidth)
      : preferredWidth;
  const width = Math.round(Math.min(targetWidth, maxAvailableWidth));

  // Right-align to the trigger button (matching original right-0 behavior)
  // while clamping cleanly within the horizontal viewport bounds.
  const rawLeft = safeTrigger.right - width;
  const maxLeft = Math.max(margin, vw - width - margin);
  const left = Math.round(Math.min(Math.max(rawLeft, margin), maxLeft));

  const contentHeight =
    typeof measuredHeight === "number" && measuredHeight > 0
      ? measuredHeight
      : estimatedHeight;

  const spaceBelow = Math.max(0, vh - safeTrigger.bottom - gap - margin);
  const spaceAbove = Math.max(0, safeTrigger.top - gap - margin);

  // Open upward whenever all options cannot fit below AND there is more space above.
  const shouldFlipUp = spaceBelow < contentHeight && spaceAbove > spaceBelow;

  if (shouldFlipUp) {
    const rawBottom = vh - (safeTrigger.top - gap);
    const maxBottom = Math.max(margin, vh - margin - 80);
    const bottom = Math.round(Math.min(Math.max(margin, rawBottom), maxBottom));
    const availableAbove = Math.max(0, vh - bottom - margin);
    const maxHeight = Math.round(Math.max(80, Math.min(maxMenuHeight, availableAbove)));

    return {
      placement: "top",
      left,
      top: null,
      bottom,
      width,
      maxHeight,
    };
  }

  const maxTop = Math.max(margin, vh - margin - 80);
  const top = Math.round(Math.min(Math.max(margin, safeTrigger.bottom + gap), maxTop));
  const availableBelow = Math.max(0, vh - top - margin);
  const maxHeight = Math.round(Math.max(80, Math.min(maxMenuHeight, availableBelow)));

  return {
    placement: "bottom",
    left,
    top,
    bottom: null,
    width,
    maxHeight,
  };
};
