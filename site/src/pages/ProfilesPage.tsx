import { ArrowLeft, Pencil, Plus, Settings2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useProfiles } from "../app/ProfileProvider";
import { Brand } from "../components/Brand";
import { ProfileAvatar } from "../components/ProfileAvatar";
import { ProfileDialog } from "../components/ProfileDialog";
import { MAX_PROFILES, nextProfileColor } from "../storage/profiles";
import type { Profile } from "../domain";

export function ProfilesPage() {
  const { profiles, activeProfile, selectProfile, createProfile, updateProfile, deleteProfile } = useProfiles();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const managing = params.get("manage") === "1";

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [mode, setMode] = useState<"create" | "edit">("create");

  const openCreate = () => {
    setEditing(null);
    setMode("create");
    setDialogOpen(true);
  };

  const openEdit = (profile: Profile) => {
    setEditing(profile);
    setMode("edit");
    setDialogOpen(true);
  };

  const choose = (profile: Profile) => {
    if (managing) {
      openEdit(profile);
      return;
    }
    selectProfile(profile.id);
    navigate("/");
  };

  return (
    <div className="profiles-page">
      <header className="profiles-header">
        <Brand />
        {activeProfile && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>
            <ArrowLeft size={15} /> Back
          </button>
        )}
      </header>

      <main className="profiles-main">
        <h1>{managing ? "Manage profiles" : "Who's watching?"}</h1>
        <p className="muted">
          {profiles.length
            ? "Pick a profile to keep lists and history separate."
            : "Create a profile to start your list. You can add up to five."}
        </p>

        <div className="profiles-grid">
          {profiles.map((profile) => (
            <button key={profile.id} type="button" className="profile-tile" onClick={() => choose(profile)}>
              <span className="profile-tile-avatar">
                <ProfileAvatar name={profile.name} color={profile.color} size="xl" ring={!managing} />
                {managing && (
                  <span className="profile-edit-badge">
                    <Pencil size={14} />
                  </span>
                )}
              </span>
              <span className="profile-name">{profile.name}</span>
            </button>
          ))}

          {profiles.length < MAX_PROFILES && (
            <button type="button" className="profile-tile add" onClick={openCreate}>
              <span className="profile-add">
                <Plus size={30} />
              </span>
              <span className="profile-name">Add profile</span>
            </button>
          )}
        </div>

        <div className="profiles-actions">
          {profiles.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setParams(managing ? {} : { manage: "1" })}
            >
              <Settings2 size={16} /> {managing ? "Done" : "Manage profiles"}
            </button>
          )}
          {activeProfile && !managing && (
            <button type="button" className="btn btn-ghost" onClick={() => navigate("/")}>
              Continue as {activeProfile.name}
            </button>
          )}
        </div>
      </main>

      <ProfileDialog
        open={dialogOpen}
        profile={editing}
        mode={mode}
        canDelete={profiles.length > 1}
        suggestedColor={nextProfileColor()}
        onClose={() => setDialogOpen(false)}
        onSave={(name, color) => {
          if (mode === "create") return createProfile(name, color);
          if (editing) {
            updateProfile(editing.id, { name, color });
            return { ok: true };
          }
          return { ok: false, error: "No profile selected." };
        }}
        onDelete={() => editing && deleteProfile(editing.id)}
      />

      <p className="profiles-hint muted small">
        Profiles are stored only on this device{profiles.length ? ` · ${profiles.length}/${MAX_PROFILES} used` : ""}
        {profiles.length >= MAX_PROFILES ? " · delete one to add another" : ""}
      </p>
    </div>
  );
}
