import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { useAuth } from "./AuthContext";

const CasboxSearchContext = createContext(null);

export const CasboxSearchProvider = ({ children }) => {
  const { user } = useAuth();
  const [casboxSearchQuery, setCasboxSearchQuery] = useState("");
  const [casboxDateFilter, setCasboxDateFilterState] = useState("ALL");
  const [casboxCustomDateRange, setCasboxCustomDateRange] = useState(null);
  const [casboxSearchCommitTick, setCasboxSearchCommitTick] = useState(0);

  // Reset Casbox search and date filter when switching accounts or signing out
  useEffect(() => {
    setCasboxSearchQuery("");
    setCasboxDateFilterState("ALL");
    setCasboxCustomDateRange(null);
    setCasboxSearchCommitTick(0);
  }, [user?.email]);

  const setCasboxDateFilter = useCallback((nextFilter) => {
    setCasboxDateFilterState(nextFilter || "ALL");
    if (nextFilter !== "CUSTOM") {
      setCasboxCustomDateRange(null);
    }
    setCasboxSearchCommitTick((t) => t + 1);
  }, []);

  const applyCasboxCustomRange = useCallback((range) => {
    setCasboxCustomDateRange(range || null);
    setCasboxDateFilterState("CUSTOM");
    setCasboxSearchCommitTick((t) => t + 1);
  }, []);

  const triggerCasboxSearchCommit = useCallback(() => {
    setCasboxSearchCommitTick((t) => t + 1);
  }, []);

  const isCasboxFiltering = Boolean(
    casboxSearchQuery.trim() || (casboxDateFilter && casboxDateFilter !== "ALL")
  );

  return (
    <CasboxSearchContext.Provider
      value={{
        casboxSearchQuery,
        setCasboxSearchQuery,
        casboxDateFilter,
        setCasboxDateFilter,
        casboxCustomDateRange,
        setCasboxCustomDateRange,
        applyCasboxCustomRange,
        casboxSearchCommitTick,
        triggerCasboxSearchCommit,
        isCasboxFiltering,
      }}
    >
      {children}
    </CasboxSearchContext.Provider>
  );
};

export const useCasboxSearch = () => {
  const ctx = useContext(CasboxSearchContext);
  if (!ctx) {
    return {
      casboxSearchQuery: "",
      setCasboxSearchQuery: () => {},
      casboxDateFilter: "ALL",
      setCasboxDateFilter: () => {},
      casboxCustomDateRange: null,
      setCasboxCustomDateRange: () => {},
      applyCasboxCustomRange: () => {},
      casboxSearchCommitTick: 0,
      triggerCasboxSearchCommit: () => {},
      isCasboxFiltering: false,
    };
  }
  return ctx;
};
