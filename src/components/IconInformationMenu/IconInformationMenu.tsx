import { ReactNode } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { IconProp } from "@fortawesome/fontawesome-svg-core";

type IconInformationMenuProps = {
  icon: IconProp;
  children?: ReactNode;
  onClick?: () => void;
};

function IconInformationMenu({
  icon,
  children,
  onClick,
}: IconInformationMenuProps) {
  return (
    <div
      className="icon-information-menu"
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={() => onClick?.()}
      onKeyDown={(e) => e.key === "Enter" && onClick?.()}
    >
      <FontAwesomeIcon icon={icon} />
      <div className="icon-information-menu-container">{children}</div>
    </div>
  );
}

export default IconInformationMenu;
