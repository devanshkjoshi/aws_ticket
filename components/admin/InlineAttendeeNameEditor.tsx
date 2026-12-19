"use client";

import React, { useState } from "react";
import { Check, Loader2, Pencil, X } from "lucide-react";

interface InlineAttendeeNameEditorProps {
  name: string;
  onSave: (newName: string) => Promise<void>;
  textClassName?: string;
  inputClassName?: string;
}

/**
 * Click-to-edit attendee name control with instant save & Esc/Cancel support.
 */
export function InlineAttendeeNameEditor({
  name,
  onSave,
  textClassName = "font-bold text-content-primary",
  inputClassName = "px-2 py-1 rounded-input border border-accent-primary text-xs font-bold text-content-primary bg-white w-44 focus:outline-none",
}: InlineAttendeeNameEditorProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [saving, setSaving] = useState(false);

  const startEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft(name || "");
    setEditing(true);
  };

  const cancelEditing = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditing(false);
    setDraft(name);
  };

  const commitSave = async (e?: React.MouseEvent | React.FormEvent) => {
    e?.stopPropagation();
    e?.preventDefault();
    const cleaned = draft.replace(/\s+/g, " ").trim();
    if (cleaned.length < 2) return;
    if (cleaned === name.trim()) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onSave(cleaned);
      setEditing(false);
    } catch {
      // Parent handler reports error via toast; keep editor open so admin doesn't lose draft
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <div
        className="inline-flex items-center gap-1 max-w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          type="text"
          autoFocus
          value={draft}
          disabled={saving}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void commitSave();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancelEditing();
            }
          }}
          className={inputClassName}
          placeholder="Attendee full name"
        />
        <button
          type="button"
          disabled={saving || draft.trim().length < 2}
          onClick={commitSave}
          title="Save Name"
          className="p-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-45 shrink-0"
        >
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={cancelEditing}
          title="Cancel"
          className="p-1.5 rounded border border-border-default bg-white text-content-muted hover:text-content-primary shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 max-w-full group">
      <span className={textClassName}>{name}</span>
      <button
        type="button"
        onClick={startEditing}
        title="Edit attendee name"
        aria-label={`Edit name for ${name}`}
        className="p-1 rounded hover:bg-slate-200/70 text-content-muted hover:text-content-primary transition-colors shrink-0"
      >
        <Pencil className="w-3 h-3" />
      </button>
    </div>
  );
}
