import type { MouseEvent } from "react";
import { Link, useLocation, type LinkProps } from "react-router-dom";

type ContactMessageLinkProps = Omit<LinkProps, "to">;

function ContactMessageLink({ onClick, target, ...props }: ContactMessageLinkProps) {
  const { pathname, hash } = useLocation();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      (target && target !== "_self")
    ) return;

    if (pathname === "/contacto" && hash === "#ayuda") {
      event.preventDefault();
      document.getElementById("ayuda")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return <Link to="/contacto#ayuda" target={target} {...props} onClick={handleClick} />;
}

export default ContactMessageLink;
