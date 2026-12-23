"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import HeaderAccountLink from "@/components/HeaderAccountLink";
import { presentedServices } from "@/lib/service-presentation";

export default function SiteNavigation() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
    setServicesOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setServicesOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <div className="site-navigation">
      <div className="nav-mobile-actions">
        <Link href="/start" className="nav-mobile-cta" onClick={closeMenu}>Start a Project</Link>
        <button
          type="button"
          className="nav-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="site-main-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="nav-menu-icon" aria-hidden="true"><i /><i /><i /></span>
          <span>{menuOpen ? "Close" : "Menu"}</span>
        </button>
      </div>
      <nav
        id="site-main-navigation"
        aria-label="Main navigation"
        className={"nav-links" + (menuOpen ? " is-open" : "")}
      >
        <Link href="/" onClick={closeMenu}>Home</Link>
        <div className="nav-dropdown">
          <div className="nav-service-heading">
            <Link href="/services" className="nav-dropdown-trigger" onClick={closeMenu}>
              Services <span aria-hidden="true">▾</span>
            </Link>
            <button
              type="button"
              className="nav-service-toggle"
              aria-label={servicesOpen ? "Hide individual services" : "Show individual services"}
              aria-expanded={servicesOpen}
              aria-controls="site-service-links"
              onClick={() => setServicesOpen((open) => !open)}
            >
              <span aria-hidden="true">{servicesOpen ? "−" : "+"}</span>
            </button>
          </div>
          <div
            id="site-service-links"
            className={"nav-dropdown-menu" + (servicesOpen ? " is-open" : "")}
            aria-label="Individual services"
          >
            <Link href="/services" className="nav-dropdown-all" onClick={closeMenu}>All Services</Link>
            {presentedServices.map((service) => (
              <Link href={"/services/" + service.slug} key={service.slug} onClick={closeMenu}>
                {service.name}
              </Link>
            ))}
            <Link href="/portfolio" onClick={closeMenu}>Example Work</Link>
          </div>
        </div>
        <Link href="/dashboard" onClick={closeMenu}>Dashboard</Link>
        <Link href="/about" onClick={closeMenu}>About</Link>
        <Link href="/insights" onClick={closeMenu}>Insights</Link>
        <Link href="/contact" onClick={closeMenu}>Contact</Link>
        <span className="nav-account-link"><HeaderAccountLink onNavigate={closeMenu} /></span>
        <Link href="/start" className="nav-cta" onClick={closeMenu}>Start a Project</Link>
      </nav>
    </div>
  );
}
