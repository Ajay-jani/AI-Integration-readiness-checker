"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRightIcon } from "./icons";

/** Round menu button and panel for phones and tablets, as on encircle-ai. From 1024px the links are in the bar itself. */
export function HeaderMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={box} className="lg:hidden">
      <button ref={button} type="button" className="menu-toggle" aria-expanded={open} aria-controls="header-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>
        <span />
        <span />
        <span />
      </button>
      {/* Any link or button inside closes the menu */}
      <div id="header-menu" hidden={!open} className="menu-panel" onClick={(e) => (e.target as HTMLElement).closest("a, button") && setOpen(false)}>
        {children}
      </div>
    </div>
  );
}

export function MenuRow({ href, icon, title, hint, current }: { href: string; icon: ReactNode; title: string; hint: string; current?: boolean }) {
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className="menu-row">
      <span aria-hidden className="ec-tile shrink-0">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-nav text-lead font-semibold leading-snug text-heading">{title}</span>
        <span className="block text-small text-secondary">{hint}</span>
      </span>
      <ArrowRightIcon size={18} className="menu-arrow shrink-0 text-gold-hover" />
    </Link>
  );
}
