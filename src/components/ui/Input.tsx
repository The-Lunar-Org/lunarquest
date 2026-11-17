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

    return (
      <div className={cn("relative", wrapperClassName)}>
        {leadingIcon && (
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]">
            {leadingIcon}
          </span>
        )}
        <input
          ref={ref}
          className={cn("ui-input", leadingIcon && "pl-8", trailing && "pr-8", className)}
          {...focusAttribute}
          {...props}
        />
        {trailing && (
          <span className="absolute right-1.5 top-1/2 -translate-y-1/2">{trailing}</span>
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
