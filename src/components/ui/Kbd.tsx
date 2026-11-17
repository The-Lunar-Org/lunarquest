import React from "react";
import { getShortcutKeys, type ShortcutId } from "../../platform/shortcuts";
import { usePlatform } from "../../platform/PlatformProvider";
import { cn } from "../../lib/cn";

interface KbdProps {
  shortcut?: ShortcutId;
  keys?: string[];
  className?: string;
}

export const Kbd: React.FC<KbdProps> = ({ shortcut, keys, className }) => {
  const { os } = usePlatform();
  const resolvedKeys = keys ?? (shortcut ? getShortcutKeys(shortcut, os) : []);
  if (resolvedKeys.length === 0) return null;

  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      aria-label={resolvedKeys.join(" plus ")}
    >
      {resolvedKeys.map((key, index) => (
        <kbd key={`${key}-${index}`} className="kbd">
          {key}
        </kbd>
      ))}
    </span>
  );
};
