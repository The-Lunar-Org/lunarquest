import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Bug,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  Gamepad2,
  Heart,
  ImagePlus,
  Inbox,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { toErrorMessage } from "../lib/errors";
import {
  MAX_SCREENSHOTS,
  MAX_SCREENSHOT_BYTES,
  formatScreenshotBytes,
  prepareScreenshot,
  revokeScreenshot,
  type PreparedScreenshot,
} from "../lib/screenshots";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { Field, Input, Textarea } from "./ui/Input";
import { SegmentedControl } from "./ui/SegmentedControl";
import { Switch } from "./ui/Switch";

interface SupportReceipt {
  ticketId: string;
  delivered: boolean;
  attachmentsStored?: number;
}

interface DiscordSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCustomGame?: () => void;
  /** Initial report category to display (defaults to game_request) */
  initialType?: "game_request" | "bug_report" | "appeal";
  /** Sanitized, zero-PII diagnostics built by the shell. Never sent unless toggled on. */
  diagnostics?: Record<string, unknown> | null;
}

const MAX_TOTAL_SCREENSHOT_BYTES = 4_500_000;

export const DiscordSupportModal: React.FC<DiscordSupportModalProps> = ({
  isOpen,
  onClose,
  onAddCustomGame,
  initialType = "game_request",
  diagnostics,
}) => {
  const [reportType, setReportType] = useState<"game_request" | "bug_report" | "appeal">(initialType);

  useEffect(() => {
    if (isOpen && initialType) {
      setReportType(initialType);
    }
  }, [isOpen, initialType]);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<SupportReceipt | null>(null);
  const [attachments, setAttachments] = useState<PreparedScreenshot[]>([]);
  const [attachmentError, setAttachmentError] = useState("");
  const [isPreparing, setIsPreparing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [attachDiagnostics, setAttachDiagnostics] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentsRef = useRef<PreparedScreenshot[]>([]);

  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  // Object URLs live outside React; revoke them on unmount so a closed modal never leaks.
  useEffect(
    () => () => {
      for (const attachment of attachmentsRef.current) revokeScreenshot(attachment.previewUrl);
    },
    []
  );
  const [copiedTicket, setCopiedTicket] = useState(false);
  const [offline, setOffline] = useState(false);
  const [offlineReason, setOfflineReason] = useState("");
  const [diagnosticsState, setDiagnosticsState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [diagnosticsMessage, setDiagnosticsMessage] = useState("");

  const serverId = "1571178119367491625";
  const botId = "1571213717633237003";
  const serverUrl = `https://discord.com/channels/${serverId}/1571213720514990246`;
  const botUserUrl = `https://discord.com/users/${botId}`;

  const openLink = async (url: string) => {
    try {
      await openUrl(url);
    } catch {
      // The Tauri opener scope rejects anything outside the approved hosts.
    }
  };

  const addFiles = async (incoming: FileList | File[] | null) => {
    if (!incoming) return;
    const files = Array.from(incoming).filter((file) =>
      ["image/png", "image/jpeg", "image/webp"].includes(file.type)
    );
    if (files.length === 0) {
      setAttachmentError("Only PNG, JPEG, or WebP screenshots are supported.");
      return;
    }
    const capacity = Math.max(0, MAX_SCREENSHOTS - attachments.length);
    if (capacity === 0) {
      setAttachmentError(`Up to ${MAX_SCREENSHOTS} screenshots per report.`);
      return;
    }

    setAttachmentError("");
    setIsPreparing(true);
    const prepared: PreparedScreenshot[] = [];
    let rejected = "";
    for (const file of files.slice(0, capacity)) {
      try {
        prepared.push(await prepareScreenshot(file));
      } catch (error) {
        rejected = toErrorMessage(error);
      }
    }

    const totalBytes =
      attachments.reduce((sum, item) => sum + item.bytes, 0) +
      prepared.reduce((sum, item) => sum + item.bytes, 0);
    if (totalBytes > MAX_TOTAL_SCREENSHOT_BYTES) {
      for (const item of prepared) revokeScreenshot(item.previewUrl);
      setAttachmentError("Screenshots exceed the 4.5 MB total limit.");
    } else if (prepared.length > 0) {
      setAttachments((current) => [...current, ...prepared]);
    }
    if (rejected) setAttachmentError(rejected);
    setIsPreparing(false);
  };

  const removeAttachment = (index: number) => {
    const target = attachments[index];
    if (target) revokeScreenshot(target.previewUrl);
    setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setAttachmentError("");
  };

  const handlePaste = (event: React.ClipboardEvent) => {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length === 0) return;
    event.preventDefault();
    void addFiles(files);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !details.trim()) return;

    setIsSubmitting(true);
    setOffline(false);
    try {
      const includeDiagnostics = (reportType === "bug_report" || reportType === "appeal") && attachDiagnostics && Boolean(diagnostics);
      const receipt = await invoke<SupportReceipt>("submit_in_app_report", {
        reportType,
        title: title.trim(),
        description: details.trim(),
        contact: contact.trim() || null,
        attachments: attachments.map(({ name, mime, data, width, height }) => ({
          name,
          mime,
          data,
          width,
          height,
        })),
        diagnostics: includeDiagnostics ? diagnostics : null,
        // Channel is always recorded (it drives beta triage metrics); diagnostics are opt-in.
        releaseChannel: diagnostics?.channel === "beta" ? "beta" : "stable",
      });
      setSubmittedTicket(receipt);
    } catch (error) {
      // Never invent a ticket: if the desk is retired, the report is already stored locally and
      // the user gets a real self-service path instead.
      setOffline(true);
      setOfflineReason(toErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const exportDiagnostics = async () => {
    setDiagnosticsState("working");
    setDiagnosticsMessage("");
    try {
      const path = await invoke<string>("export_diagnostics_bundle");
      setDiagnosticsMessage(path);
      setDiagnosticsState("done");
    } catch (error) {
      setDiagnosticsMessage(toErrorMessage(error));
      setDiagnosticsState("error");
    }
  };

  const copyTicket = async () => {
    if (!submittedTicket) return;
    try {
      await navigator.clipboard.writeText(submittedTicket.ticketId);
      setCopiedTicket(true);
      window.setTimeout(() => setCopiedTicket(false), 1800);
    } catch {
      // Clipboard access can be denied by the webview.
    }
  };

  const resetForm = () => {
    setSubmittedTicket(null);
    setOffline(false);
    setOfflineReason("");
    setDiagnosticsState("idle");
    setDiagnosticsMessage("");
    for (const attachment of attachments) revokeScreenshot(attachment.previewUrl);
    setAttachments([]);
    setAttachmentError("");
    setAttachDiagnostics(true);
    setTitle("");
    setDetails("");
    setContact("");
  };

  const canSubmit = Boolean(title.trim() && details.trim());

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        reportType === "appeal"
          ? "Sanction appeal"
          : reportType === "bug_report"
          ? "Report an issue"
          : "Report & game request"
      }
      description={
        reportType === "appeal"
          ? "Submit an administrative review or ban appeal directly to the moderation team."
          : "Dispatch a report directly to the Lunar support desk."
      }
      icon={
        reportType === "appeal" ? (
          <ShieldAlert className="h-4 w-4 text-red-400" />
        ) : (
          <MessageSquare className="h-4 w-4" />
        )
      }
      size="md"
      footer={
        submittedTicket ? (
          <DialogActions
            secondary={<Button onClick={resetForm}>Submit another</Button>}
            primary={<Button variant="primary" onClick={onClose}>Done</Button>}
          />
        ) : offline ? (
          <DialogActions
            secondary={<Button variant="ghost" onClick={() => setOffline(false)}>Back</Button>}
            primary={
              <Button
                variant="primary"
                icon={<Plus className="h-3.5 w-3.5" />}
                disabled={!onAddCustomGame}
                onClick={onAddCustomGame}
              >
                Add custom game
              </Button>
            }
          />
        ) : (
          <DialogActions
            leading={
              <div className="flex items-center gap-3 text-[9.5px] text-[var(--text-tertiary)]">
                <button
                  type="button"
                  onClick={() => void openLink("https://ko-fi.com/1tslunar")}
                  className="flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]"
                >
                  <Heart className="h-3 w-3" />
                  Ko-fi
                </button>
                <button
                  type="button"
                  onClick={() => void openLink(serverUrl)}
                  className="flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]"
                >
                  Discord
                  <ExternalLink className="h-2.5 w-2.5" />
                </button>
              </div>
            }
            secondary={<Button variant="ghost" onClick={onClose}>Cancel</Button>}
            primary={
              <Button
                variant="primary"
                type="submit"
                form="support-form"
                icon={<Send className="h-3.5 w-3.5" />}
                loading={isSubmitting}
                disabled={!canSubmit}
              >
                {reportType === "appeal" ? "Submit appeal" : "Submit report"}
              </Button>
            }
          />
        )
      }
    >
      {submittedTicket ? (
        <div className="space-y-3 py-1 text-center">
          <div
            className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-sunken)] ${
              submittedTicket.delivered ? "text-[var(--success)]" : "text-[var(--warning)]"
            }`}
          >
            {submittedTicket.delivered ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <Inbox className="h-5 w-5" />
            )}
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
              {submittedTicket.delivered ? "Report dispatched" : "Report queued"}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-[10.5px] leading-5 text-[var(--text-secondary)]">
              {submittedTicket.delivered
                ? "The ticket is open in the Lunar support desk and mirrored to the Discord support channel."
                : "The ticket is saved in the support queue, but Discord delivery is not configured yet. The team can still see it in Mission Control."}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 font-mono text-[10px]">
            <span className="text-[var(--text-tertiary)]">REF</span>
            <span className="text-[var(--text-primary)]">{submittedTicket.ticketId}</span>
            <button
              type="button"
              aria-label="Copy reference"
              onClick={() => void copyTicket()}
              className="text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            >
              {copiedTicket ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
          {(submittedTicket.attachmentsStored ?? 0) > 0 && (
            <p className="font-mono text-[9px] tabular-nums text-[var(--text-tertiary)]">
              {submittedTicket.attachmentsStored} screenshot
              {submittedTicket.attachmentsStored === 1 ? "" : "s"} attached
            </p>
          )}
          {!submittedTicket.delivered && (
            <button
              type="button"
              onClick={() => void openLink(serverUrl)}
              className="mx-auto flex items-center gap-1 text-[9.5px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Open #support-tickets
              <ExternalLink className="h-2.5 w-2.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void openLink(botUserUrl)}
            className="mx-auto flex items-center gap-1 text-[9.5px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
          >
            Message the Lunar bot directly
            <ExternalLink className="h-2.5 w-2.5" />
          </button>
        </div>
      ) : offline ? (
        <div className="space-y-4 py-2">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] text-[var(--warning)]">
              <CloudOff className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">Support desk unreachable</h3>
              <p className="mt-1 text-[10.5px] leading-5 text-[var(--text-secondary)]">
                Your report is saved locally in this app's data folder. The remote desk may be offline or retired —
                you can keep working without it.
              </p>
              {offlineReason && (
                <p className="mt-1 break-words font-mono text-[9px] text-[var(--text-tertiary)]">{offlineReason}</p>
              )}
            </div>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-2">
            <Button
              variant="primary"
              icon={<Plus className="h-3.5 w-3.5" />}
              disabled={!onAddCustomGame}
              onClick={onAddCustomGame}
            >
              Add directly as custom game
            </Button>
            <Button
              icon={<Download className="h-3.5 w-3.5" />}
              loading={diagnosticsState === "working"}
              onClick={() => void exportDiagnostics()}
            >
              Export local diagnostics
            </Button>
          </div>

          {diagnosticsMessage && (
            <p
              className={`break-words font-mono text-[9px] leading-4 ${
                diagnosticsState === "error" ? "text-[var(--warning)]" : "text-[var(--success)]"
              }`}
            >
              {diagnosticsState === "done" ? `Saved to ${diagnosticsMessage}` : diagnosticsMessage}
            </p>
          )}

          <p className="text-[9.5px] leading-5 text-[var(--text-tertiary)]">
            Local self-service never needs a server: add the game yourself, export diagnostics, or copy the details
            into Discord when it is available again.
          </p>
        </div>
      ) : (
        <form id="support-form" onSubmit={handleSubmit} onPaste={handlePaste} className="space-y-4">
          <SegmentedControl
            ariaLabel="Report type"
            value={reportType}
            onChange={setReportType}
            className="w-full"
            options={[
              { value: "game_request", label: "Request game", icon: <Gamepad2 className="h-3.5 w-3.5" /> },
              { value: "bug_report", label: "Report bug", icon: <Bug className="h-3.5 w-3.5" /> },
              { value: "appeal", label: "Appeal", icon: <ShieldAlert className="h-3.5 w-3.5" /> },
            ]}
          />

          <Field
            label={
              reportType === "game_request"
                ? "Game title and executable"
                : reportType === "appeal"
                ? "Handle or Ban Reference"
                : "Issue summary"
            }
            required
          >
            <Input
              required
              initialFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={
                reportType === "game_request"
                  ? "Apex Legends (r5apex.exe)"
                  : reportType === "appeal"
                  ? "e.g. 1tslunar / HWID Ban Appeal"
                  : "Quest timer paused unexpectedly"
              }
              className="font-mono"
            />
          </Field>

          <Field
            label={
              reportType === "game_request"
                ? "Details and platform"
                : reportType === "appeal"
                ? "Appeal explanation & circumstances"
                : "Steps to reproduce"
            }
            required
          >
            <Textarea
              required
              rows={4}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              placeholder={
                reportType === "game_request"
                  ? "Include the Discord application ID or download launcher if known."
                  : reportType === "appeal"
                  ? "Explain why the sanction should be lifted, any actions taken, and relevant context."
                  : "Describe the expected and actual behavior, including any error text."
              }
              className="font-mono"
            />
          </Field>

          <div className="space-y-2">
            <div
              role="button"
              tabIndex={0}
              aria-label="Add screenshots"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragActive(false);
                void addFiles(event.dataTransfer.files);
              }}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-[var(--control-radius)] border border-dashed px-3 py-3 transition-colors ${
                dragActive
                  ? "border-[var(--border-strong)] bg-[var(--surface-active)]"
                  : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] hover:border-[var(--border-strong)]"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2 text-[10px] text-[var(--text-secondary)]">
                <ImagePlus className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                <span className="truncate">
                  {isPreparing ? "Preparing screenshots…" : "Drop, paste, or browse screenshots"}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[9px] tabular-nums text-[var(--text-tertiary)]">
                {attachments.length}/{MAX_SCREENSHOTS} · 4.5 MB
              </span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={(event) => {
                void addFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <p className="text-[9px] leading-4 text-[var(--text-tertiary)]">
              Re-encoded to WebP at 1920 px; each image is capped at{" "}
              {(MAX_SCREENSHOT_BYTES / 1_000_000).toFixed(1)} MB. EXIF/GPS metadata is stripped before
              upload.
            </p>
            {attachments.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {attachments.map((attachment, index) => (
                  <figure
                    key={attachment.previewUrl}
                    className="group relative overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)]"
                  >
                    <img
                      src={attachment.previewUrl}
                      alt={attachment.name}
                      className="aspect-video w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${attachment.name}`}
                      onClick={() => removeAttachment(index)}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    <figcaption className="space-y-0.5 px-1.5 py-1">
                      <div className="truncate text-[8.5px] text-[var(--text-secondary)]">
                        {attachment.name}
                      </div>
                      <div className="font-mono text-[8px] tabular-nums text-[var(--text-tertiary)]">
                        {attachment.width}×{attachment.height} ·{" "}
                        {formatScreenshotBytes(attachment.bytes)}
                      </div>
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
            {attachmentError && (
              <p role="alert" className="font-mono text-[9px] leading-4 text-[var(--warning)]">
                {attachmentError}
              </p>
            )}
          </div>

          {(reportType === "bug_report" || reportType === "appeal") && (
            <div className="flex items-start justify-between gap-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2.5">
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-[var(--text-primary)]">
                  Attach sanitized diagnostics
                </div>
                <p className="mt-0.5 text-[9.5px] leading-4 text-[var(--text-tertiary)]">
                  OS, version, channel, IPC socket state, runner integrity, and the last 20 scrubbed
                  errors. No device id, handle, or address.
                </p>
              </div>
              <Switch
                checked={attachDiagnostics}
                onCheckedChange={setAttachDiagnostics}
                label="Attach sanitized diagnostics"
              />
            </div>
          )}

          <Field label="Contact" hint="Optional">
            <Input
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              placeholder="@discord or email"
              className="font-mono"
            />
          </Field>
        </form>
      )}
    </Dialog>
  );
};
