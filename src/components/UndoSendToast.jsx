import React, { useState, useEffect, useRef } from "react";
import { MdCheck, MdClose } from "react-icons/md";

const resolveDurationMs = (item) => {
  if (typeof item?.clientDeadlineMs === "number" && Number.isFinite(item.clientDeadlineMs)) {
    return Math.max(0, item.clientDeadlineMs - Date.now());
  }
  const delaySec = Number(item?.delaySeconds) > 0 ? Number(item.delaySeconds) : 5;
  const maxWindowMs = delaySec * 1000;
  if (typeof item?.expiresAt === "number" && Number.isFinite(item.expiresAt)) {
    const rawRemaining = Math.max(0, item.expiresAt - Date.now());
    return Math.min(rawRemaining, maxWindowMs);
  }
  return maxWindowMs;
};

/**
 * UndoSendItem:
 * Individual bottom-left toast item for a pending email send.
 * Stays visible for the 5-second cancellation window unless dismissed or undone.
 */
const UndoSendItem = React.memo(({ item, onUndo, onViewMessage, onDismiss }) => {
  const [isUndoing, setIsUndoing] = useState(false);

  const deadlineMsRef = useRef(Date.now() + resolveDurationMs(item));
  useEffect(() => {
    if (typeof item?.clientDeadlineMs === "number" && Number.isFinite(item.clientDeadlineMs)) {
      deadlineMsRef.current = item.clientDeadlineMs;
    } else {
      deadlineMsRef.current = Date.now() + resolveDurationMs(item);
    }
  }, [item?.sendId, item?.clientDeadlineMs, item?.expiresAt, item?.delaySeconds]);

  const [countdown, setCountdown] = useState(() => {
    return Math.max(0, Math.ceil((deadlineMsRef.current - Date.now()) / 1000));
  });

  useEffect(() => {
    let dismissed = false;
    const initialRemainingMs = Math.max(0, deadlineMsRef.current - Date.now());

    const updateCountdown = () => {
      const remainingMs = Math.max(0, deadlineMsRef.current - Date.now());
      const nextSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
      setCountdown(nextSeconds);
      if (remainingMs <= 0 && !dismissed) {
        dismissed = true;
        onDismiss?.(item.sendId);
      }
    };

    updateCountdown();
    const intervalId = setInterval(updateCountdown, 200);
    const timeoutId = setTimeout(() => {
      if (!dismissed) {
        dismissed = true;
        onDismiss?.(item.sendId);
      }
    }, initialRemainingMs + 40);

    return () => {
      dismissed = true;
      clearInterval(intervalId);
      clearTimeout(timeoutId);
    };
  }, [item.sendId, onDismiss]);

  const handleUndoClick = async () => {
    if (isUndoing || countdown <= 0) return;
    setIsUndoing(true);
    try {
      await onUndo?.(item.sendId);
    } finally {
      setIsUndoing(false);
    }
  };

  const handleViewClick = () => {
    onViewMessage?.(item);
  };

  return (
    <div
      role="alert"
      aria-live="polite"
      className="w-full pointer-events-auto select-none animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <div className="flex items-center gap-3 sm:gap-4 bg-[#202124] text-white px-4 py-3 rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.35)] border border-gray-700/60">
        {/* Green Check Icon */}
        <div className="flex items-center justify-center w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 shrink-0">
          <MdCheck size={16} className="stroke-[2]" />
        </div>

        {/* Status Text */}
        <span className="text-sm font-medium text-gray-100 tracking-tight whitespace-nowrap">
          Message sent
        </span>

        {/* Actions: Undo & View message */}
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <button
            type="button"
            disabled={isUndoing || countdown <= 0}
            onClick={handleUndoClick}
            className={`px-2.5 py-1 text-sm font-semibold text-[#8ab4f8] hover:text-[#aecbfa] hover:bg-white/10 active:scale-95 rounded transition-all duration-150 flex items-center gap-1.5 cursor-pointer ${
              isUndoing || countdown <= 0 ? "opacity-50 cursor-not-allowed" : ""
            }`}
            title="Undo email delivery"
          >
            <span>{isUndoing ? "Undoing..." : "Undo"}</span>
          </button>

          <button
            type="button"
            onClick={handleViewClick}
            className="px-2.5 py-1 text-sm font-medium text-[#8ab4f8] hover:text-[#aecbfa] hover:bg-white/10 active:scale-95 rounded transition-all duration-150 cursor-pointer whitespace-nowrap"
            title="View message"
          >
            View message
          </button>
        </div>

        {/* Dismiss Close Icon */}
        <button
          type="button"
          onClick={() => onDismiss?.(item.sendId)}
          title="Dismiss notification"
          aria-label="Close notification"
          className="text-gray-400 hover:text-gray-200 hover:bg-white/10 p-1 rounded-md transition-colors cursor-pointer shrink-0 ml-1"
        >
          <MdClose size={16} />
        </button>
      </div>
    </div>
  );
});

/**
 * UndoSendToast:
 * Gmail-style bottom-left Undo Send notification container.
 * Supports single pending email or multiple pending emails stacked independently.
 */
const UndoSendToast = ({ pending, items, onUndo, onViewMessage, onDismiss }) => {
  const rawList = Array.isArray(items)
    ? items
    : Array.isArray(pending)
      ? pending
      : pending
        ? [pending]
        : [];
  const pendingList = rawList.filter((item) => item && item.sendId);

  if (pendingList.length === 0) return null;

  return (
    <div className="fixed bottom-6 sm:bottom-8 left-6 sm:left-8 z-[9999] flex flex-col-reverse gap-2.5 max-w-[95%] sm:max-w-md pointer-events-none">
      {pendingList.map((item) => (
        <UndoSendItem
          key={item.sendId}
          item={item}
          onUndo={onUndo}
          onViewMessage={onViewMessage}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
};

export default React.memo(UndoSendToast);
