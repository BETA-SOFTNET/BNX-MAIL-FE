import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { useAuth } from "./AuthContext";
import {
  DEFAULT_CASBOX_FILTERS,
  normalizeCasboxFilters,
  hasActiveCasboxFilters,
  isCasboxSearchActive,
} from "../utils/casboxSearchUtils";

const CasboxSearchContext = createContext(null);

export const CasboxSearchProvider = ({ children }) => {
  const { user } = useAuth();
  const [casboxSearchQuery, setCasboxSearchQuery] = useState("");
  const [casboxAppliedFilters, setCasboxAppliedFilters] = useState(DEFAULT_CASBOX_FILTERS);
  const [casboxSearchCommitTick, setCasboxSearchCommitTick] = useState(0);

  // Reset Casbox search state when active user account changes or logs out
  useEffect(() => {
    setCasboxSearchQuery("");
    setCasboxAppliedFilters(DEFAULT_CASBOX_FILTERS);
    setCasboxSearchCommitTick(0);
  }, [user?.email]);

  const applyCasboxFilters = useCallback((nextFilters, nextQuery) => {
    setCasboxAppliedFilters(normalizeCasboxFilters(nextFilters));
    if (typeof nextQuery === "string") {
      setCasboxSearchQuery(nextQuery);
    }
    setCasboxSearchCommitTick((t) => t + 1);
  }, []);

  const clearCasboxFilters = useCallback((clearQuery = false) => {
    setCasboxAppliedFilters(DEFAULT_CASBOX_FILTERS);
    if (clearQuery) {
      setCasboxSearchQuery("");
    }
    setCasboxSearchCommitTick((t) => t + 1);
  }, []);

  const triggerCasboxSearchCommit = useCallback(() => {
    setCasboxSearchCommitTick((t) => t + 1);
  }, []);

  const hasCasboxActiveFilters = hasActiveCasboxFilters(casboxAppliedFilters);
  const isCasboxFiltering = isCasboxSearchActive(casboxSearchQuery, casboxAppliedFilters);

  return (
    <CasboxSearchContext.Provider
      value={{
        casboxSearchQuery,
        setCasboxSearchQuery,
        casboxAppliedFilters,
        hasCasboxActiveFilters,
        isCasboxFiltering,
        casboxSearchCommitTick,
        applyCasboxFilters,
        clearCasboxFilters,
        triggerCasboxSearchCommit,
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
      casboxAppliedFilters: DEFAULT_CASBOX_FILTERS,
      hasCasboxActiveFilters: false,
      isCasboxFiltering: false,
      casboxSearchCommitTick: 0,
      applyCasboxFilters: () => {},
      clearCasboxFilters: () => {},
      triggerCasboxSearchCommit: () => {},
    };
  }
  return ctx;
};
