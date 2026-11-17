import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search } from "lucide-react";
import type { AppCommand } from "../../app/commands";
import { usePlatform } from "../../platform/PlatformProvider";
import { Kbd } from "../ui/Kbd";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  commands: AppCommand[];
}

function scoreCommand(command: AppCommand, query: string): number {
  if (!query) return 1;
  const needle = query.toLowerCase();
  const haystacks = [command.title, command.detail ?? "", command.group, ...(command.keywords ?? [])]
    .join(" ")
    .toLowerCase();

  const direct = haystacks.indexOf(needle);
  if (direct >= 0) return 200 - direct;

  let cursor = 0;
  let gap = 0;
  for (const character of needle) {
    const found = haystacks.indexOf(character, cursor);
    if (found < 0) return 0;
    gap += found - cursor;
    cursor = found + 1;
  }
  return 80 - Math.min(60, gap);
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, commands }) => {
  const { os } = usePlatform();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => {
    return commands
      .map((command) => ({ command, score: scoreCommand(command, query) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.command);
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    if (trigger instanceof HTMLElement && !dialog?.contains(trigger)) {
      restoreRef.current = trigger;
    }
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
      const target = restoreRef.current;
      restoreRef.current = null;
      if (target?.isConnected) window.requestAnimationFrame(() => target.focus());
    };
  }, [open]);

  useEffect(() => {
    itemRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!open) return null;

  const runCommand = (command: AppCommand) => {
    onClose();
    command.run();
  };

  let lastGroup = "";

  return createPortal(
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      className="cmd-dialog"
      aria-label="Command palette"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="cmd-palette">
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={filtered.length > 0 ? `command-option-${activeIndex}` : undefined}
            aria-autocomplete="list"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((index) => (filtered.length ? (index + 1) % filtered.length : 0));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((index) =>
                  filtered.length ? (index - 1 + filtered.length) % filtered.length : 0
                );
              } else if (event.key === "Enter") {
                event.preventDefault();
                const command = filtered[activeIndex];
                if (command) runCommand(command);
              } else if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              }
            }}
            placeholder="Search commands, views, and actions..."
            className="h-12 min-w-0 flex-1 border-0 bg-transparent text-[14px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-tertiary)]"
          />
          <Kbd keys={["esc"]} />
        </div>

        <div id="command-results" role="listbox" aria-label="Commands" className="cmd-results">
          {filtered.map((command, index) => {
            const showGroup = command.group !== lastGroup;
            lastGroup = command.group;
            return (
              <React.Fragment key={command.id}>
                {showGroup && <div className="cmd-group-label">{command.group}</div>}
                <button
                  ref={(element) => {
                    itemRefs.current[index] = element;
                  }}
                  type="button"
                  id={`command-option-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  data-active={index === activeIndex}
                  className="cmd-item w-full text-left"
                  onMouseMove={() => setActiveIndex(index)}
                  onClick={() => runCommand(command)}
                >
                  <command.icon className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{command.title}</span>
                  {command.detail && (
                    <span className="hidden max-w-[45%] truncate text-[10px] text-[var(--text-tertiary)] sm:block">
                      {command.detail}
                    </span>
                  )}
                  {command.shortcut && <Kbd shortcut={command.shortcut} className="ml-1" />}
                </button>
              </React.Fragment>
            );
          })}

          {filtered.length === 0 && (
            <div className="py-12 text-center">
              <div className="text-[12px] text-[var(--text-secondary)]">No matching commands</div>
              <div className="mt-1 text-[10px] text-[var(--text-tertiary)]">
                Try a view name, action, or tool.
              </div>
            </div>
          )}
        </div>

        <div className="flex h-8 items-center justify-between border-t border-[var(--border-subtle)] px-3 font-mono text-[9px] text-[var(--text-tertiary)]">
          <span className="flex items-center gap-2">
            <Kbd keys={["↑", "↓"]} /> navigate
            <Kbd keys={["↵"]} /> run
            <Kbd keys={["esc"]} /> close
          </span>
          <span>{os === "macos" ? "⌘K" : "Ctrl+K"}</span>
        </div>
      </div>
    </dialog>,
    document.body
  );
};
