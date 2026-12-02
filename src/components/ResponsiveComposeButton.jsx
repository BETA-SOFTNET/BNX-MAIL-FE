import React from "react";
import { Pencil } from "lucide-react";
import { useTranslation } from "../context/LanguageContext";

const ResponsiveComposeButton = ({ onClick, bottomClass = "bottom-4" }) => {
  const { t } = useTranslation();

  return (
    <div className={`absolute right-4 sm:right-6 ${bottomClass} lg:hidden z-30 pointer-events-auto`}>
      <button
        type="button"
        onClick={onClick}
        className="flex items-center justify-center gap-2 h-10 px-4 sm:px-5 bg-white text-gray-900 rounded-full font-semibold shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] border border-gray-100/90 dark:border-gray-700/60 transition-all cursor-pointer select-none"
        title={t("navbar.compose", t("common.compose", "Compose"))}
      >
        <Pencil size={16} className="text-[#195bac] shrink-0" />
        <span className="text-xs sm:text-sm font-semibold text-gray-900 leading-none whitespace-nowrap">
          {t("navbar.compose", t("common.compose", "Compose"))}
        </span>
      </button>
    </div>
  );
};

export default ResponsiveComposeButton;
