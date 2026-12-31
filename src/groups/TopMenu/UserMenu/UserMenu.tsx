import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleUser,
  faRightFromBracket,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "react-oidc-context";
import { useTranslation } from "react-i18next";

function UserMenu() {
  const auth = useAuth();
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close the menu when clicking outside of it or pressing escape.
  useEffect(() => {
    if (!menuOpen) return;

    const onMouseDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const profile = auth.user?.profile;
  const userName = profile?.preferred_username ?? "";
  // Prefer the full name, falling back to the username.
  const displayName = profile?.name ?? userName;
  const secondaryName = displayName !== userName ? userName : profile?.email;

  const logout = () => {
    // Ends the Keycloak session and sends the user back to the app,
    // which then redirects to the login page.
    void auth.signoutRedirect({
      post_logout_redirect_uri: window.location.origin,
    });
  };

  return (
    <div className="user-menu" ref={containerRef}>
      <div
        className="user-menu-icon"
        role="button"
        tabIndex={0}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}
        onKeyDown={(e) => e.key === "Enter" && setMenuOpen(!menuOpen)}
      >
        <FontAwesomeIcon icon={faCircleUser} />
      </div>

      {menuOpen && (
        <div className="user-menu-dropdown">
          <div className="user-menu-header">
            <FontAwesomeIcon
              className="user-menu-header-icon"
              icon={faCircleUser}
            />
            <div className="user-menu-header-text">
              <span className="user-menu-header-label">
                {t("LOGGED_IN_AS")}
              </span>
              <span className="user-menu-header-name">{displayName}</span>
              {secondaryName && (
                <span className="user-menu-header-secondary">
                  {secondaryName}
                </span>
              )}
            </div>
          </div>
          <ul className="user-menu-list" role="menu">
            <li
              className="user-menu-list-item"
              role="menuitem"
              tabIndex={0}
              onClick={logout}
              onKeyDown={(e) => e.key === "Enter" && logout()}
            >
              <FontAwesomeIcon
                className="user-menu-list-item-icon"
                icon={faRightFromBracket}
              />
              {t("LOGOUT")}
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}

export default UserMenu;
