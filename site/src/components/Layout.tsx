import {
  Bookmark,
  Download,
  Film,
  Home,
  LogOut,
  Mic2,
  Search,
  Settings,
  Sparkles,
  Tv,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useProfiles } from "../app/ProfileProvider";
import { Brand } from "../components/Brand";
import { ProfileAvatar } from "../components/ProfileAvatar";

const PRIMARY_NAV = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/movies", label: "Movies", icon: Film },
  { to: "/series", label: "Series", icon: Tv },
  { to: "/anime", label: "Anime", icon: Sparkles },
  { to: "/my-list", label: "My List", icon: Bookmark },
];

const BOTTOM_NAV = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/movies", label: "Movies", icon: Film },
  { to: "/series", label: "Series", icon: Tv },
  { to: "/search", label: "Search", icon: Search },
  { to: "/my-list", label: "My List", icon: Bookmark },
];

function ProfileMenu() {
  const { activeProfile, signOut } = useProfiles();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  if (!activeProfile) return null;

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <div className="profile-menu" ref={ref}>
      <button
        type="button"
        className="profile-menu-trigger"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Profile menu"
      >
        <ProfileAvatar name={activeProfile.name} color={activeProfile.color} size="sm" />
      </button>
      {open && (
        <div className="menu-panel" role="menu">
          <div className="menu-profile">
            <ProfileAvatar name={activeProfile.name} color={activeProfile.color} size="md" />
            <div>
              <strong>{activeProfile.name}</strong>
              <span>Watching on MaceFlix</span>
            </div>
          </div>
          <button type="button" role="menuitem" onClick={() => go("/profiles")}>
            <UserRound size={16} /> Switch profile
          </button>
          <button type="button" role="menuitem" onClick={() => go("/profiles?manage=1")}>
            <Settings size={16} /> Manage profiles
          </button>
          <button type="button" role="menuitem" onClick={() => go("/anime")}>
            <Sparkles size={16} /> Anime
          </button>
          <button type="button" role="menuitem" onClick={() => go("/downloads")}>
            <Download size={16} /> Downloads
          </button>
          <button type="button" role="menuitem" onClick={() => go("/dub")}>
            <Mic2 size={16} /> AI Dubbing
          </button>
          <button type="button" role="menuitem" onClick={() => go("/settings")}>
            <Settings size={16} /> Settings
          </button>
          <button type="button" role="menuitem" onClick={signOut} className="danger">
            <LogOut size={16} /> Exit profile
          </button>
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const { profiles, activeProfile } = useProfiles();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const isHome = location.pathname === "/";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!profiles.length) return <Navigate to="/install" replace />;
  if (!activeProfile) return <Navigate to="/profiles" replace />;

  return (
    <div className="app-shell">
      <header className={`site-header${isHome && !scrolled ? " overlay" : " solid"}`}>
        <div className="header-inner">
          <Link to="/" className="brand-link" aria-label="MaceFlix home">
            <Brand />
          </Link>
          <nav className="main-nav" aria-label="Main navigation">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="header-tools">
            <NavLink to="/search" className="icon-btn" aria-label="Search">
              <Search size={19} />
            </NavLink>
            <NavLink to="/downloads" className="icon-btn desktop-only" aria-label="Downloads">
              <Download size={19} />
            </NavLink>
            <NavLink to="/settings" className="icon-btn desktop-only" aria-label="Settings">
              <Settings size={19} />
            </NavLink>
            <ProfileMenu />
          </div>
        </div>
      </header>

      <main className="app-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="footer-top">
          <Brand compact />
          <span>© {new Date().getFullYear()} MaceFlix · Stream More. Pay Less.</span>
        </div>
        <p>
          Movie and TV metadata and artwork are provided by TMDB. This product uses the TMDB API but is not
          endorsed or certified by TMDB. All titles, logos and artwork belong to their respective owners.
          MaceFlix does not host or distribute video content; playback uses official trailers embedded from
          YouTube.
        </p>
        <nav aria-label="Footer">
          <Link to="/install">Install app</Link>
          <Link to="/profiles">Profiles</Link>
          <Link to="/settings">Settings &amp; privacy</Link>
        </nav>
      </footer>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `bottom-nav-item${isActive ? " active" : ""}`}
            >
              <Icon size={21} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
