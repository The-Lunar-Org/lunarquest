import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Modal, ToastStack, type ConfirmSpec, type ToastItem, type Tone } from "@/components/ui";

interface AppContextShape {
  toast: (message: string, tone?: Tone) => void;
  confirm: (spec: ConfirmSpec) => void;
}

const AppContext = createContext<AppContextShape | null>(null);

export function useApp(): AppContextShape {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmSpec, setConfirmSpec] = useState<ConfirmSpec | null>(null);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);

  const toast = useCallback((message: string, tone: Tone = "info") => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(-3), { id, message, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 3400);
  }, []);

  const confirm = useCallback((spec: ConfirmSpec) => setConfirmSpec(spec), []);

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  return (
    <AppContext.Provider value={value}>
      {children}
      <ToastStack toasts={toasts} />
      <Modal open={Boolean(confirmSpec)} onClose={() => !busy && setConfirmSpec(null)} title={confirmSpec?.title ?? ""} width="max-w-md">
        {confirmSpec && (
          <>
            <p className="text-[13.5px] leading-relaxed text-ink-2">{confirmSpec.body}</p>
            <p className="mt-3 rounded-lg border border-warn/20 bg-warn/5 px-3 py-2 text-[11.5px] text-warn/90">
              This action is written to the production D1 immutable audit ledger.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                data-autofocus
                onClick={() => setConfirmSpec(null)}
                className="rounded-lg border border-line-2 bg-white/[0.04] px-3.5 py-1.5 text-[13px] text-ink-2 transition-colors hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await confirmSpec.run();
                    setConfirmSpec(null);
                  } finally {
                    setBusy(false);
                  }
                }}
                className={`rounded-lg border px-3.5 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-50 ${
                  confirmSpec.danger ? "border-danger/40 bg-danger/15 text-danger hover:bg-danger/25" : "border-ion-2/40 bg-ion-2 text-white hover:bg-ion"
                }`}
              >
                {busy ? "Working…" : confirmSpec.actionLabel}
              </button>
            </div>
          </>
        )}
      </Modal>
    </AppContext.Provider>
  );
}
