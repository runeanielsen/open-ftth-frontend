import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleUser } from "@fortawesome/free-solid-svg-icons";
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
        <ul className="user-menu-list" role="menu">
          <li
            className="user-menu-list-item"
            role="menuitem"
            tabIndex={0}
            onClick={logout}
            onKeyDown={(e) => e.key === "Enter" && logout()}
          >
            {t("LOGOUT")}
          </li>
        </ul>
      )}
    </div>
  );
}

export default UserMenu;
