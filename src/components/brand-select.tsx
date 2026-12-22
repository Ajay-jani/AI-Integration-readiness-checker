"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CheckIcon, ChevronIcon } from "./icons";

export type SelectOption = { value: string; label: string };

/**
 * Dropdown in Encircle's style. A native <select> opens a list drawn by the operating system, which cannot be styled.
 * Follows the ARIA "select-only combobox" pattern: arrows, Home/End, typing a letter, Enter/Space, Escape and Tab work,
 * and the focus stays on the button. The value is sent with the form through a hidden input.
 */
export function BrandSelect({ id, name, options, defaultValue = "", className = "" }: { id: string; name: string; options: SelectOption[]; defaultValue?: string; className?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState({ up: false, max: 380 });
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const uid = useId();
  const picked = Math.max(0, options.findIndex((o) => o.value === value));

  const show = () => {
    // Opens towards the side with more room, and never taller than that room (104px: the floating header)
    const r = button.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 20;
    const above = r.top - 104;
    const up = below < Math.min(300, options.length * 36 + 18) && above > below;
    setPlace({ up, max: Math.max(150, Math.min(480, up ? above : below)) });
    setActive(picked);
    setOpen(true);
  };
  const choose = (i: number) => {
    setValue(options[i].value);
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  // Keep the active option in view inside the list, without moving the page
  useLayoutEffect(() => {
    const ul = list.current;
    const li = ul?.children[active] as HTMLElement | undefined;
    if (!open || !ul || !li) return;
    if (li.offsetTop < ul.scrollTop) ul.scrollTop = li.offsetTop - 8;
    else if (li.offsetTop + li.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = li.offsetTop + li.offsetHeight - ul.clientHeight + 8;
  }, [open, active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    const letter = e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (letter) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (!open) show();
      if (hit >= 0) setActive(hit);
      return;
    }
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "Tab") return choose(active); // like a native select: keeps the choice and moves on
    const to = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last }[e.key];
    if (to !== undefined) setActive(to);
    else if (e.key === "Enter" || e.key === " ") choose(active);
    else if (e.key === "Escape") setOpen(false);
    else return;
    e.preventDefault();
  };

  return (
    <div ref={box} className={`relative ${className}`}>
      <input type="hidden" name={name} value={value} />
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${uid}-list`}
        aria-activedescendant={open ? `${uid}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className="brand-select"
      >
        <span className={`truncate ${value ? "" : "text-muted"}`}>{options[picked].label}</span>
        <ChevronIcon size={18} className="brand-select-arrow" />
      </button>
      {open && (
        <ul ref={list} id={`${uid}-list`} role="listbox" aria-labelledby={id} data-lenis-prevent data-up={place.up || undefined} style={{ maxHeight: place.max }} className="brand-list">
          {options.map((o, i) => (
            // The keyboard is handled on the button, which keeps the focus (aria-activedescendant)
            <li key={o.value} id={`${uid}-${i}`} role="option" aria-selected={i === picked} data-active={i === active || undefined} onPointerMove={() => setActive(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => choose(i)} className="brand-option">
              <span>{o.label}</span>
              {i === picked && <CheckIcon size={16} className="shrink-0 text-gold-hover" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
