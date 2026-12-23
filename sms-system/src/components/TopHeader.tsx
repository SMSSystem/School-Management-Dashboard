import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useLogout } from "@/hooks/useLogout";
import HeaderOutbox from "@/components/attendance/HeaderOutbox";
import LockButton from "@/components/LockButton";
import { useSiteName } from "@/hooks/useSiteName";
import { getRoleLabel } from "@/lib/firebase";
import { toggleTheme } from "@/lib/theme";
import { useIsDark } from "@/lib/useTheme";
import { Sun, Moon, LogOut, Menu as MenuIcon } from "lucide-react";

type TopHeaderProps = {
  // Below the md breakpoint the sidebar is a drawer; these drive its button.
  onMenuClick?: () => void;
  menuOpen?: boolean;
  menuButtonRef?: React.Ref<HTMLButtonElement>;
};

export default function TopHeader({
  onMenuClick,
  menuOpen = false,
  menuButtonRef,
}: TopHeaderProps) {
  const { user, role, displayName, institution, photoUrl } = useAuth();
  // The theme on screen (saved, else the landing page's, else the device's), kept in step by theme-change events.
  const theme = useIsDark() ? "dark" : "light";

  const isSuperAdmin = role === "super_admin";
  const logoUrl = isSuperAdmin ? null : (institution?.logoUrl ?? null);
  const siteName = useSiteName();
  const nameLabel = displayName ?? user?.email ?? "—";

  const { handleLogout, askSignOut, cancelSignOut, signOutNow } = useLogout();

  const handleThemeToggle = () => {
    toggleTheme();
  };

  return (
    <header className="print:hidden sticky top-0 z-30 flex items-center justify-between h-14 px-4 shrink-0 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
      {/* Left: menu button (mobile) + logo + name */}
      <div className="flex items-center gap-1 min-w-0">
        {onMenuClick && (
          <button
            ref={menuButtonRef}
            type="button"
            onClick={onMenuClick}
            aria-label={
              menuOpen ? "Close navigation menu" : "Open navigation menu"
            }
            aria-expanded={menuOpen}
            aria-controls="tour-sidebar"
            className="md:hidden -ml-2 w-11 h-11 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
          >
            <MenuIcon className="w-5 h-5" />
          </button>
        )}
        <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 shrink-0 overflow-hidden flex items-center justify-center">
            <img
              src={logoUrl ?? "/logo.png"}
              alt={siteName}
              className="w-full h-full object-contain"
            />
          </div>
          <span className="hidden sm:block text-sm font-bold text-slate-900 dark:text-slate-100 truncate max-w-50">
            {siteName}
          </span>
        </Link>
      </div>

      {/* Right: user info + controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Name + role */}
        <div className="hidden sm:flex items-center gap-2 mr-2">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {nameLabel}
          </span>
          {role && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
              {getRoleLabel(role)}
            </span>
          )}
        </div>

        {/* Avatar */}
        {photoUrl && (
          <img
            src={photoUrl}
            alt=""
            width={28}
            height={28}
            className="rounded-full object-cover ring-2 ring-slate-200 dark:ring-slate-700 shrink-0"
          />
        )}

        {/* Theme toggle */}
        <button
          aria-label="Toggle dark mode"
          onClick={handleThemeToggle}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:text-slate-500 dark:hover:text-slate-300 dark:hover:bg-slate-800 transition-all duration-150"
        >
          {theme === "dark" ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        {/* Unsent attendance (staff who work offline), loaded on demand */}
        <HeaderOutbox
          role={role}
          askSignOut={askSignOut}
          onCancelSignOut={cancelSignOut}
          onSignOut={signOutNow}
        />

        {/* Lock: staff who work offline, while offline, on a tab that can unlock offline */}
        <LockButton />

        {/* Sign Out */}
        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all duration-150"
          aria-label="Sign out"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
}
