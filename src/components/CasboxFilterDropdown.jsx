import React from "react";
import toast from "react-hot-toast";
import { CASBOX_DATE_PRESETS, DEFAULT_CASBOX_FILTERS } from "../utils/casboxSearchUtils";

const getTodayDateInputValue = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const CasboxFilterDropdown = ({
  draftFilters = DEFAULT_CASBOX_FILTERS,
  setDraftFilters,
  onApply,
  onClear,
  onClose,
  mobile = false,
}) => {
  const todayStr = getTodayDateInputValue();

  const updateField = (field, value) => {
    setDraftFilters((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      onApply();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (onClose) onClose();
    }
  };

  return (
    <div
      className={`absolute right-0 top-full mt-2 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 p-3 z-50 text-[11px] text-gray-700 dark:text-gray-200 animate-fade-in max-h-[75vh] overflow-y-auto ${
        mobile ? "w-[min(340px,calc(100vw-1.5rem))]" : "w-[330px] sm:w-[360px] max-w-[92vw]"
      }`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-label="Casbox search filters"
    >
      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-gray-100 dark:border-gray-700">
        <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
          Casbox Filters
        </span>
        <button
          type="button"
          onClick={onClear}
          className="text-[11px] font-semibold text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 cursor-pointer bg-transparent border-0 p-0"
        >
          Clear Filters
        </button>
      </div>

      <div className="flex flex-col gap-2.5">
        {/* From */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor={mobile ? "casbox-filter-from-mobile" : "casbox-filter-from"}
            className="text-[10px] font-semibold text-gray-500 dark:text-gray-400"
          >
            From
          </label>
          <input
            id={mobile ? "casbox-filter-from-mobile" : "casbox-filter-from"}
            type="text"
            value={draftFilters.from}
            onChange={(e) => updateField("from", e.target.value)}
            placeholder="Sender name or email..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs text-gray-800 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* To */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor={mobile ? "casbox-filter-to-mobile" : "casbox-filter-to"}
            className="text-[10px] font-semibold text-gray-500 dark:text-gray-400"
          >
            To
          </label>
          <input
            id={mobile ? "casbox-filter-to-mobile" : "casbox-filter-to"}
            type="text"
            value={draftFilters.to}
            onChange={(e) => updateField("to", e.target.value)}
            placeholder="Recipient name or email..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs text-gray-800 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* Subject */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor={mobile ? "casbox-filter-subject-mobile" : "casbox-filter-subject"}
            className="text-[10px] font-semibold text-gray-500 dark:text-gray-400"
          >
            Subject
          </label>
          <input
            id={mobile ? "casbox-filter-subject-mobile" : "casbox-filter-subject"}
            type="text"
            value={draftFilters.subject}
            onChange={(e) => updateField("subject", e.target.value)}
            placeholder="Message subject..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs text-gray-800 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* Keywords */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor={mobile ? "casbox-filter-keywords-mobile" : "casbox-filter-keywords"}
            className="text-[10px] font-semibold text-gray-500 dark:text-gray-400"
          >
            Keywords
          </label>
          <input
            id={mobile ? "casbox-filter-keywords-mobile" : "casbox-filter-keywords"}
            type="text"
            value={draftFilters.keywords}
            onChange={(e) => updateField("keywords", e.target.value)}
            placeholder="Search message content..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs text-gray-800 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* Date */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={mobile ? "casbox-filter-date-mobile" : "casbox-filter-date"}
            className="text-[10px] font-semibold text-gray-500 dark:text-gray-400"
          >
            Date
          </label>
          <select
            id={mobile ? "casbox-filter-date-mobile" : "casbox-filter-date"}
            value={draftFilters.datePreset || "ALL"}
            onChange={(e) => {
              const val = e.target.value;
              setDraftFilters((prev) => ({
                ...prev,
                datePreset: val,
                startDate: val === "CUSTOM" ? prev.startDate : "",
                endDate: val === "CUSTOM" ? prev.endDate : "",
              }));
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
          >
            {CASBOX_DATE_PRESETS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {draftFilters.datePreset === "CUSTOM" && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] text-gray-400 dark:text-gray-500">From date</span>
                <input
                  type="date"
                  value={draftFilters.startDate || ""}
                  max={todayStr}
                  aria-label="From date"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val && val > todayStr) {
                      toast.error("Future dates are not allowed");
                      return;
                    }
                    updateField("startDate", val);
                  }}
                  className="w-full px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-[11px] text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] text-gray-400 dark:text-gray-500">To date</span>
                <input
                  type="date"
                  value={draftFilters.endDate || ""}
                  max={todayStr}
                  aria-label="To date"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val && val > todayStr) {
                      toast.error("Future dates are not allowed");
                      return;
                    }
                    updateField("endDate", val);
                  }}
                  className="w-full px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-[11px] text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* Toggle Checkboxes: Has attachments, Sent/Received, Read/Unread */}
        <div className="pt-1.5 border-t border-gray-100 dark:border-gray-700 flex flex-col gap-2">
          <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-700 dark:text-gray-200">
            <input
              type="checkbox"
              checked={Boolean(draftFilters.hasAttachments)}
              onChange={(e) => updateField("hasAttachments", e.target.checked)}
              className="w-3.5 h-3.5 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <span>Has attachments</span>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-700 dark:text-gray-200">
              <input
                type="checkbox"
                checked={Boolean(draftFilters.sent)}
                onChange={(e) => updateField("sent", e.target.checked)}
                className="w-3.5 h-3.5 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span>Sent</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-700 dark:text-gray-200">
              <input
                type="checkbox"
                checked={Boolean(draftFilters.received)}
                onChange={(e) => updateField("received", e.target.checked)}
                className="w-3.5 h-3.5 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span>Received</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-700 dark:text-gray-200">
              <input
                type="checkbox"
                checked={Boolean(draftFilters.read)}
                onChange={(e) => updateField("read", e.target.checked)}
                className="w-3.5 h-3.5 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span>Read</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-gray-700 dark:text-gray-200">
              <input
                type="checkbox"
                checked={Boolean(draftFilters.unread)}
                onChange={(e) => updateField("unread", e.target.checked)}
                className="w-3.5 h-3.5 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span>Unread</span>
            </label>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
          <button
            type="button"
            onClick={onClear}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer"
          >
            Clear Filters
          </button>
          <button
            type="button"
            onClick={onApply}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#195bac] hover:bg-[#154c92] text-white shadow-xs transition-colors cursor-pointer"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};

export default CasboxFilterDropdown;
