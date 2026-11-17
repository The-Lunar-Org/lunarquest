import React, { useRef } from "react";
import { cn } from "../../lib/cn";
import { useSlidingIndicator } from "../../lib/useSlidingIndicator";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const indicator = useSlidingIndicator(containerRef, value);

  const moveFocus = (index: number, direction: 1 | -1) => {
    let next = index;
    for (let attempt = 0; attempt < options.length; attempt += 1) {
      next = (next + direction + options.length) % options.length;
      if (!options[next].disabled) break;
    }
    refs.current[next]?.focus();
    onChange(options[next].value);
  };

  return (
    <div ref={containerRef} role="group" aria-label={ariaLabel} className={cn("segmented", className)}>
      {indicator && (
        <span
          aria-hidden="true"
          className="segmented-slider"
          style={{
            width: indicator.width,
            transform: `translateX(${indicator.left - 2}px)`,
          }}
        />
      )}
      {options.map((option, index) => (
        <button
          key={option.value}
          ref={(element) => {
            refs.current[index] = element;
          }}
          type="button"
          aria-pressed={option.value === value}
          data-active={option.value === value}
          disabled={option.disabled}
          className="segmented-item"
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight" || event.key === "ArrowDown") {
              event.preventDefault();
              moveFocus(index, 1);
            }
            if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
              event.preventDefault();
              moveFocus(index, -1);
            }
            if (event.key === "Home") {
              event.preventDefault();
              moveFocus(-1, 1);
            }
            if (event.key === "End") {
              event.preventDefault();
              moveFocus(options.length, -1);
            }
          }}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}
