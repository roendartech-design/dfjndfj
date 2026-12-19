import { initials } from "../lib/format";

const SIZES = { sm: 34, md: 46, lg: 64, xl: 116 } as const;

export function ProfileAvatar({
  name,
  color,
  size = "md",
  ring = false,
}: {
  name: string;
  color: string;
  size?: keyof typeof SIZES;
  ring?: boolean;
}) {
  const dimension = SIZES[size];
  return (
    <span
      className={`profile-avatar${ring ? " ringed" : ""}`}
      style={{
        background: color,
        width: dimension,
        height: dimension,
        fontSize: Math.round(dimension * 0.44),
        borderRadius: Math.round(dimension * 0.22),
      }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function ProfileChip({ name, color }: { name: string; color: string }) {
  return (
    <span className="profile-chip">
      <ProfileAvatar name={name} color={color} size="sm" />
      <span>{name}</span>
    </span>
  );
}
