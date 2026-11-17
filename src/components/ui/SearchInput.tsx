import React from "react";
import { Search, X } from "lucide-react";
import { cn } from "../../lib/cn";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  wrapperClassName?: string;
  inputClassName?: string;
  autoFocus?: boolean;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder,
  ariaLabel,
  wrapperClassName,
  inputClassName,
  autoFocus,
}) => (
  <div className={cn("search-input", wrapperClassName)}>
    <Search className="search-input-icon" aria-hidden="true" />
    <input
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel}
      spellCheck={false}
      autoFocus={autoFocus}
      className={cn("search-input-field", inputClassName)}
    />
    {value.length > 0 && (
      <button
        type="button"
        onClick={() => onChange("")}
        className="search-clear"
        aria-label="Clear search"
      >
        <X className="h-3 w-3" />
      </button>
    )}
  </div>
);
