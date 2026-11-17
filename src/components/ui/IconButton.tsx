import React, { forwardRef } from "react";
import { cn } from "../../lib/cn";
import { Tooltip } from "./Tooltip";

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  tooltip?: string;
  size?: number;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, tooltip, className, children, type = "button", size, ...props }, ref) => {
    const button = (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        className={cn("ui-icon-button", className)}
        style={size ? { width: size, height: size } : undefined}
        {...props}
      >
        {children}
      </button>
    );

    if (!tooltip) return button;
    return <Tooltip label={tooltip}>{button}</Tooltip>;
  }
);

IconButton.displayName = "IconButton";
