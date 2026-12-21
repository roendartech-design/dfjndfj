import { useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { LibraryProvider } from "./LibraryProvider";
import { PlayerProvider } from "./PlayerProvider";
import { ProfileProvider } from "./ProfileProvider";
import { SettingsProvider, useSettings } from "./SettingsProvider";
import { ToastProvider } from "./ToastProvider";
import { AppLock } from "../components/AppLock";
import { Layout } from "../components/Layout";
import { ScrollToTop } from "../components/ScrollToTop";
import { SiteGate } from "../components/SiteGate";
import { Toasts } from "../components/Toasts";
import { installDeterrents } from "../lib/deterrents";
import { AnimePage, MoviesPage, SeriesPage } from "../pages/CataloguePages";
import { DetailsPage } from "../pages/DetailsPage";
import { DownloadPage } from "../pages/DownloadPage";
import { DubPage } from "../pages/DubPage";
import { DownloadsPage } from "../pages/DownloadsPage";
import { HomePage } from "../pages/HomePage";
import { InstallPage } from "../pages/InstallPage";
import { MyListPage } from "../pages/MyListPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { ProfilesPage } from "../pages/ProfilesPage";
import { SearchPage } from "../pages/SearchPage";
import { SettingsPage } from "../pages/SettingsPage";
import { AdminPage } from "../pages/AdminPage";
import { PlayerOverlay } from "../player/PlayerOverlay";

function Deterrents() {
  const { settings } = useSettings();
  useEffect(() => {
    if (!settings.devtoolsDeterrents) return;
    return installDeterrents();
  }, [settings.devtoolsDeterrents]);
  return null;
}

export function App() {
  return (
    <SettingsProvider>
      <ToastProvider>
        <ProfileProvider>
          <LibraryProvider>
            <PlayerProvider>
              <Deterrents />
              <SiteGate>
                <AppLock>
                  <BrowserRouter>
                    <ScrollToTop />
                    <Routes>
                      <Route path="/install" element={<InstallPage />} />
                      <Route path="/download" element={<DownloadPage />} />
                      <Route path="/profiles" element={<ProfilesPage />} />
                      <Route element={<Layout />}>
                        <Route index element={<HomePage />} />
                        <Route path="/movies" element={<MoviesPage />} />
                        <Route path="/series" element={<SeriesPage />} />
                        <Route path="/anime" element={<AnimePage />} />
                        <Route path="/search" element={<SearchPage />} />
                        <Route path="/my-list" element={<MyListPage />} />
                        <Route path="/downloads" element={<DownloadsPage />} />
                        <Route path="/dub" element={<DubPage />} />
                        <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin" element={<AdminPage />} />
                        <Route path="/title/:type/:id" element={<DetailsPage />} />
                        <Route path="*" element={<NotFoundPage />} />
                      </Route>
                    </Routes>
                    <PlayerOverlay />
                    <Toasts />
                  </BrowserRouter>
                </AppLock>
              </SiteGate>
            </PlayerProvider>
          </LibraryProvider>
        </ProfileProvider>
      </ToastProvider>
    </SettingsProvider>
  );
}
