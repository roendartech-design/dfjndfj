import type { ReactNode } from "react";
import { LibraryProvider } from "./LibraryProvider";
import { PlayerProvider } from "./PlayerProvider";
import { ProfileProvider } from "./ProfileProvider";
import { SettingsProvider } from "./SettingsProvider";
import { ToastProvider } from "./ToastProvider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider>
      <ToastProvider>
        <ProfileProvider>
          <LibraryProvider>
            <PlayerProvider>{children}</PlayerProvider>
          </LibraryProvider>
        </ProfileProvider>
      </ToastProvider>
    </SettingsProvider>
  );
}
