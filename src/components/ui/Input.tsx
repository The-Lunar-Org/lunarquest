import React, { forwardRef } from "react";
import { cn } from "../../lib/cn";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: React.ReactNode;
  trailing?: React.ReactNode;
  wrapperClassName?: string;
  initialFocus?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, wrapperClassName, leadingIcon, trailing, initialFocus, ...props }, ref) => {
    const focusAttribute = initialFocus ? { "data-autofocus": "true" } : {};

    if (!leadingIcon && !trailing) {
      return <input ref={ref} className={cn("ui-input", className)} {...focusAttribute} {...props} />;
    }

    // Enforce the icon gutters inline so the `.ui-input` base `padding` rule can never override
    // them (that was causing the magnifying-glass to sit on top of the placeholder text).
    const iconPadding: React.CSSProperties = {};
    if (leadingIcon) iconPadding.paddingLeft = "2.25rem";
    if (trailing) iconPadding.paddingRight = "2.25rem";

    return (
      <div className={cn("relative flex items-center", wrapperClassName)}>
        {leadingIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 z-10 flex -translate-y-1/2 items-center text-[var(--text-tertiary)]"
          >
            {leadingIcon}
          </span>
        )}
        <input
          ref={ref}
          className={cn("ui-input", className)}
          style={iconPadding}
          {...focusAttribute}
          {...props}
        />
        {trailing && (
          <span className="absolute right-2 top-1/2 z-10 flex -translate-y-1/2 items-center">{trailing}</span>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  wrapperClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref} className={cn("ui-textarea", className)} {...props} />
  )
);

Textarea.displayName = "Textarea";

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn("ui-select", className)} {...props}>
      {children}
    </select>
  )
);

Select.displayName = "Select";

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Field: React.FC<FieldProps> = ({ label, hint, error, required, children, className }) => (
  <div className={cn("space-y-1.5", className)}>
    <div className="flex items-center justify-between gap-3">
      <label className="text-[11px] font-medium text-[var(--text-secondary)]">
        {label}
        {required && <span className="ml-0.5 text-[var(--danger)]">*</span>}
      </label>
      {hint && <span className="text-[10px] text-[var(--text-tertiary)]">{hint}</span>}
    </div>
    {children}
    {error && <p className="text-[10px] text-[var(--danger)]">{error}</p>}
  </div>
);
