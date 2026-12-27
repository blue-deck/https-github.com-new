"use client";

import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";

export function ConfirmationDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  pending = false,
  tone = "danger",
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  pending?: boolean;
  tone?: "danger" | "default";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      role="alertdialog"
      size="small"
      title={title}
      description={message}
      busy={pending}
      translated={false}
      onClose={onCancel}
      footer={
        <>
          <Button
            tone="quiet"
            onClick={onCancel}
            disabled={pending}
            data-autofocus
          >
            {cancelLabel}
          </Button>
          <Button
            tone={tone === "danger" ? "danger-solid" : "primary"}
            onClick={onConfirm}
            pending={pending}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
