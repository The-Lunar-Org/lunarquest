import React from "react";
import { cn } from "../../lib/cn";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onCheckedChange,
  label,
  disabled = false,
  className,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    data-checked={checked}
    disabled={disabled}
    onClick={() => onCheckedChange(!checked)}
    className={cn("ui-switch shrink-0 disabled:opacity-40", className)}
  />
);
