import React, { useState } from "react";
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
  Inbox,
  MessageSquare,
  Plus,
  Send,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { toErrorMessage } from "../lib/errors";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { Field, Input, Textarea } from "./ui/Input";
import { SegmentedControl } from "./ui/SegmentedControl";

interface DiscordSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCustomGame?: () => void;
}

export const DiscordSupportModal: React.FC<DiscordSupportModalProps> = ({
  isOpen,
  onClose,
  onAddCustomGame,
}) => {
  const [reportType, setReportType] = useState<"game_request" | "bug_report">("game_request");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<
    { ticketId: string; delivered: boolean } | null
  >(null);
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
      window.open(url, "_blank");
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !details.trim()) return;

    setIsSubmitting(true);
    setOffline(false);
    try {
      const receipt = await invoke<{ ticketId: string; delivered: boolean }>(
        "submit_in_app_report",
        {
          reportType,
          title: title.trim(),
          description: details.trim(),
          contact: contact.trim() || null,
        }
      );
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
      title="Report & game request"
      description="Dispatch a report directly to the Lunar support desk."
      icon={<MessageSquare className="h-4 w-4" />}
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
                Submit report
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
        <form id="support-form" onSubmit={handleSubmit} className="space-y-4">
          <SegmentedControl
            ariaLabel="Report type"
            value={reportType}
            onChange={setReportType}
            className="w-full"
            options={[
              { value: "game_request", label: "Request game", icon: <Gamepad2 className="h-3.5 w-3.5" /> },
              { value: "bug_report", label: "Report bug", icon: <Bug className="h-3.5 w-3.5" /> },
            ]}
          />

          <Field
            label={reportType === "game_request" ? "Game title and executable" : "Issue summary"}
            required
          >
            <Input
              required
              initialFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={
                reportType === "game_request" ? "Apex Legends (r5apex.exe)" : "Quest timer paused unexpectedly"
              }
              className="font-mono"
            />
          </Field>

          <Field
            label={reportType === "game_request" ? "Details and platform" : "Steps to reproduce"}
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
                  : "Describe the expected and actual behavior, including any error text."
              }
              className="font-mono"
            />
          </Field>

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
