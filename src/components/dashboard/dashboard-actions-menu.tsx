"use client";

import { MoreVertical } from "lucide-react";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type DashboardActionMenuItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
};

const MENU_WIDTH = 232;

type Props = {
  items: DashboardActionMenuItem[];
  /** طبقة القائمة فوق الجدول */
  zIndex?: number;
  triggerTitle?: string;
};

/** Approximate height of one menu item (py-2.5 + text) — used to decide flip direction before the menu mounts. */
const ITEM_HEIGHT = 44;
const MENU_VPAD = 12; // py-1 (8) + tiny fudge

export function DashboardActionsMenu({ items, zIndex = 160, triggerTitle = "إجراءات" }: Props) {
  const [open, setOpen] = useState(false);
  const [anim, setAnim] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; placement: "top" | "bottom" } | null>(
    null,
  );
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const left = Math.min(Math.max(8, cx - MENU_WIDTH / 2), window.innerWidth - MENU_WIDTH - 8);

    // Flip to open downward when the trigger is too close to the top of the viewport
    // (e.g. first row of the table is covered by the browser nav bar / address bar).
    const estimatedHeight = Math.min(items.length * ITEM_HEIGHT + MENU_VPAD, window.innerHeight * 0.7);
    const spaceAbove = r.top;
    const spaceBelow = window.innerHeight - r.bottom;
    const placement: "top" | "bottom" =
      spaceAbove < estimatedHeight + 16 && spaceBelow > spaceAbove ? "bottom" : "top";

    const top = placement === "top" ? r.top : r.bottom;
    setPos({ left, top, placement });
  }, [items.length]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      setAnim(false);
      return;
    }
    measure();
    const id = requestAnimationFrame(() => setAnim(true));
    const onScroll = () => measure();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const scrimZ = zIndex - 1;

  const portal =
    open && mounted && pos && typeof document !== "undefined"
      ? createPortal(
          <>
            <button
              type="button"
              className="fixed inset-0 cursor-default bg-transparent"
              style={{ zIndex: scrimZ }}
              aria-label="إغلاق القائمة"
              onClick={() => setOpen(false)}
            />
            <div
              role="menu"
              className="fixed max-h-[min(70vh,28rem)] overflow-y-auto overflow-x-hidden rounded-xl border border-gray-200/95 bg-white py-1 shadow-xl ring-1 ring-black/[0.06]"
              style={{
                zIndex,
                left: pos.left,
                top: pos.top,
                width: MENU_WIDTH,
                transform:
                  pos.placement === "top"
                    ? anim
                      ? "translateY(calc(-100% - 8px)) scale(1)"
                      : "translateY(calc(-100% - 8px)) scale(0.97)"
                    : anim
                      ? "translateY(8px) scale(1)"
                      : "translateY(8px) scale(0.97)",
                opacity: anim ? 1 : 0,
                transition: "opacity 200ms ease-out, transform 200ms cubic-bezier(0.16, 1, 0.3, 1)",
                transformOrigin: pos.placement === "top" ? "bottom center" : "top center",
              }}
            >
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-start text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    item.danger
                      ? "text-red-700 hover:bg-red-50 disabled:hover:bg-transparent"
                      : "text-gray-800 hover:bg-gray-50 disabled:hover:bg-transparent"
                  }`}
                  onClick={() => {
                    if (item.disabled) return;
                    item.onClick();
                    setOpen(false);
                  }}
                >
                  <span className="inline-flex shrink-0 [&_svg]:h-4 [&_svg]:w-4">{item.icon}</span>
                  <span className="min-w-0 leading-snug">{item.label}</span>
                </button>
              ))}
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 shadow-sm ring-1 ring-gray-200/90 transition-[color,background-color,transform,box-shadow] hover:bg-gray-200 hover:text-gray-900 hover:shadow-md active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light/40 focus-visible:ring-offset-2"
        title={triggerTitle}
        aria-label={triggerTitle}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreVertical className="h-5 w-5" strokeWidth={2.25} aria-hidden />
      </button>
      {portal}
    </div>
  );
}
