/**
 * Computes fixed viewport coordinates and constraints for the portalized
 * recipient details dropdown so it always anchors to its trigger/arrow,
 * adapts to available viewport space, and never clips horizontally or vertically.
 */

export const computeRecipientDetailsPosition = ({
  triggerRect,
  arrowRect = null,
  viewport = { width: 1024, height: 768 },
  preferredWidth = 420,
  estimatedHeight = 260,
  margin = 12,
  gap = 6,
}) => {
  const vw = Math.max(240, Number(viewport?.width) || 1024);
  const vh = Math.max(240, Number(viewport?.height) || 768);

  const safeTrigger = {
    top: Number(triggerRect?.top) || 0,
    bottom: Number(triggerRect?.bottom) || 0,
    left: Number(triggerRect?.left) || 0,
    right: Number(triggerRect?.right) || 0,
  };

  const safeArrow = arrowRect
    ? {
        left: Number(arrowRect.left) || safeTrigger.left,
        right: Number(arrowRect.right) || safeTrigger.right,
      }
    : {
        left: safeTrigger.left,
        right: safeTrigger.right,
      };

  const maxAvailableWidth = Math.max(200, vw - margin * 2);
  const width = Math.min(preferredWidth, maxAvailableWidth);

  // Align left edge with the recipient button unless the button is wider than
  // the dropdown, in which case shift right so the dropdown stays under the arrow.
  let rawLeft = safeTrigger.left;
  if (safeArrow.right > safeTrigger.left + width) {
    rawLeft = Math.max(safeTrigger.left, safeArrow.right - width);
  }

  const maxLeft = Math.max(margin, vw - width - margin);
  const left = Math.round(Math.min(Math.max(rawLeft, margin), maxLeft));

  const spaceBelow = Math.max(0, vh - safeTrigger.bottom - gap - margin);
  const spaceAbove = Math.max(0, safeTrigger.top - gap - margin);
  const minComfortHeight = Math.min(estimatedHeight, 220);

  const shouldFlipUp = spaceBelow < minComfortHeight && spaceAbove > spaceBelow;

  if (shouldFlipUp) {
    const bottom = Math.round(Math.max(margin, vh - (safeTrigger.top - gap)));
    const maxHeight = Math.round(Math.max(120, Math.min(480, spaceAbove)));
    return {
      placement: "top",
      left,
      top: null,
      bottom,
      width: Math.round(width),
      maxHeight,
    };
  }

  const top = Math.round(Math.max(margin, safeTrigger.bottom + gap));
  const availableFromTop = Math.max(0, vh - top - margin);
  const maxHeight = Math.round(Math.max(120, Math.min(480, availableFromTop)));

  return {
    placement: "bottom",
    left,
    top,
    bottom: null,
    width: Math.round(width),
    maxHeight,
  };
};
