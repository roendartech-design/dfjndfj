import { useEffect, useState } from "react";
import type { Profile } from "../domain";
import { PROFILE_COLORS } from "../storage/profiles";
import { Modal } from "./Modal";
import { ProfileAvatar } from "./ProfileAvatar";

export function ProfileDialog({
  open,
  profile,
  mode,
  canDelete,
  suggestedColor,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean;
  profile: Profile | null;
  mode: "create" | "edit";
  canDelete: boolean;
  suggestedColor?: string;
  onClose: () => void;
  onSave: (name: string, color: string) => { ok: boolean; error?: string };
  onDelete?: () => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(PROFILE_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(profile?.name ?? "");
    setColor(profile?.color ?? suggestedColor ?? PROFILE_COLORS[0]);
    setError(null);
    setConfirmDelete(false);
  }, [open, profile, suggestedColor]);

  const submit = () => {
    const result = onSave(name, color);
    if (!result.ok) {
      setError(result.error ?? "Could not save the profile.");
      return;
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      title={mode === "create" ? "Add a profile" : "Edit profile"}
      onClose={onClose}
      footer={
        <>
          {mode === "edit" && canDelete && onDelete && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (!confirmDelete) {
                  setConfirmDelete(true);
                  return;
                }
                onDelete();
                onClose();
              }}
            >
              {confirmDelete ? "Really delete?" : "Delete profile"}
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={!name.trim()}>
            Save
          </button>
        </>
      }
    >
      <div className="profile-dialog-preview">
        <ProfileAvatar name={name || "?"} color={color} size="lg" />
      </div>
      <label className="field">
        <span>Name</span>
        <input
          value={name}
          maxLength={24}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
          placeholder="Profile name"
        />
      </label>
      <div className="field">
        <span>Colour</span>
        <div className="color-swatches">
          {PROFILE_COLORS.map((option) => (
            <button
              key={option}
              type="button"
              className={`swatch${option === color ? " active" : ""}`}
              style={{ background: option }}
              onClick={() => setColor(option)}
              aria-label={`Colour ${option}`}
              aria-pressed={option === color}
            />
          ))}
        </div>
      </div>
      {error && <p className="form-error">{error}</p>}
    </Modal>
  );
}
