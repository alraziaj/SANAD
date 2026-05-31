"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import {
  getDevBalanceState,
  getDevBalanceVersion,
} from "@/backend/actions/dev-balance-actions";

/* Small side-toast that surfaces announcements published from /dev →
 * Announcements. One reminder is shown at a time; dismissing it shows the next
 * unseen one, if any. Dismissals are remembered in localStorage by id so a
 * closed reminder doesn't reappear on the next sign-in. Shape mirrors the
 * Announcement type in src/app/dev/dev-client.tsx — kept duplicated rather than
 * shared because /dev is a self-contained client surface. */

type Announcement = {
  id: string;
  title: string;
  message: string;
  active: boolean;
  createdAt: string;
};

type MetaShape = {
  announcements?: unknown;
};

const DISMISSED_KEY = "dashboard_announcements_dismissed_v1";
/** Drag distance (px) past which a swipe-down counts as a dismissal. Anything
 *  shorter snaps the card back into place. */
const SWIPE_DISMISS_THRESHOLD = 60;
/** Auto-dismiss timer. Paused while the user is actively dragging so they can
 *  read at their own pace. */
const AUTO_DISMISS_MS = 5000;

function loadDismissed(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function saveDismissed(ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids]));
  } catch {
    /* quota exceeded — silently ignored */
  }
}

function readAnnouncements(rawMeta: unknown): Announcement[] {
  if (!rawMeta || typeof rawMeta !== "object") return [];
  const list = (rawMeta as MetaShape).announcements;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (a): a is Announcement =>
      !!a &&
      typeof a === "object" &&
      typeof (a as Announcement).id === "string" &&
      typeof (a as Announcement).active === "boolean",
  );
}

export function AnnouncementToast() {
  const [queue, setQueue] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(() => loadDismissed());
  const [visible, setVisible] = useState(false);
  /** Live swipe offset (px, always ≥0). Drives the inline translateY/opacity
   *  while a touch is active. */
  const [dragOffset, setDragOffset] = useState(0);
  /** True while the user's finger is on the card. Disables the auto-dismiss
   *  timer and the CSS transition so the card tracks the finger 1:1. */
  const [dragging, setDragging] = useState(false);
  const touchStartY = useRef<number | null>(null);
  const versionRef = useRef<number>(-1);

  const refresh = useCallback(async () => {
    const r = await getDevBalanceState();
    if (!r.success) return;
    versionRef.current = r.data.version;
    const all = readAnnouncements(r.data.meta);
    // Active + not yet dismissed, newest first.
    const next = all
      .filter((a) => a.active && (a.title.trim() || a.message.trim()))
      .filter((a) => !dismissed.has(a.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setQueue(next);
  }, [dismissed]);

  // Initial fetch + light polling so newly-published reminders appear without
  // requiring a page reload. 15s is plenty for a low-frequency feed and keeps
  // request volume low.
  useEffect(() => {
    void refresh();
    const id = setInterval(async () => {
      const v = await getDevBalanceVersion();
      if (!v.success) return;
      if (v.data.version > versionRef.current) void refresh();
    }, 15000);
    return () => clearInterval(id);
  }, [refresh]);

  // Slide-in animation when a new toast is shown; also resets any leftover
  // drag offset from the previous card.
  useEffect(() => {
    if (queue.length === 0) {
      setVisible(false);
      return;
    }
    setVisible(false);
    setDragOffset(0);
    const t = setTimeout(() => setVisible(true), 30);
    return () => clearTimeout(t);
  }, [queue]);

  const current = queue[0];

  const dismiss = useCallback(() => {
    if (!current) return;
    setVisible(false);
    // Wait for the slide-out before swapping in the next one so the next
    // card's slide-in doesn't fight the outgoing animation.
    setTimeout(() => {
      setDismissed((prev) => {
        const next = new Set(prev);
        next.add(current.id);
        saveDismissed(next);
        return next;
      });
      setQueue((prev) => prev.slice(1));
      setDragOffset(0);
    }, 200);
  }, [current]);

  // Auto-dismiss after AUTO_DISMISS_MS. Pauses while the user is dragging so
  // a long-held card stays put; resets whenever the current card changes.
  useEffect(() => {
    if (!current || !visible || dragging) return;
    const id = setTimeout(() => dismiss(), AUTO_DISMISS_MS);
    return () => clearTimeout(id);
  }, [current, visible, dragging, dismiss]);

  if (!current) return null;
  const remaining = queue.length - 1;

  function onTouchStart(e: React.TouchEvent) {
    touchStartY.current = e.touches[0]!.clientY;
    setDragging(true);
  }

  function onTouchMove(e: React.TouchEvent) {
    if (touchStartY.current == null) return;
    const delta = e.touches[0]!.clientY - touchStartY.current;
    // Only allow downward drag — upward feels wrong for a bottom-anchored toast.
    setDragOffset(Math.max(0, delta));
  }

  function onTouchEnd() {
    setDragging(false);
    touchStartY.current = null;
    if (dragOffset > SWIPE_DISMISS_THRESHOLD) {
      dismiss();
    } else {
      setDragOffset(0);
    }
  }

  // While dragging, transform/opacity track the finger and the CSS transition
  // is disabled so movement feels 1:1. On release, the normal class-driven
  // animation takes over again (snap back, or slide out via `dismiss()`).
  const draggingStyle =
    dragging || dragOffset > 0
      ? {
          transform: `translateY(${dragOffset}px)`,
          opacity: Math.max(0.3, 1 - dragOffset / 220),
          transition: dragging ? "none" : undefined,
        }
      : undefined;

  return (
    <div
      dir="rtl"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[2147483640] flex justify-center sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-6 sm:max-w-sm sm:justify-end"
      role="status"
      aria-live="polite"
    >
      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        style={draggingStyle}
        className={`pointer-events-auto w-full touch-pan-x overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-xl ring-1 ring-black/5 transition-all duration-200 ease-out ${
          visible
            ? "translate-y-0 opacity-100"
            : "translate-y-3 opacity-0 sm:-translate-y-3"
        }`}
      >
        {/* Subtle grab handle — only on mobile where swipe-to-dismiss is wired. */}
        <div className="flex justify-center pt-1.5 sm:hidden" aria-hidden>
          <span className="h-1 w-10 rounded-full bg-gray-300" />
        </div>
        <div className="flex items-start gap-3 p-4">
          <span
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100"
            aria-hidden
          >
            <Bell className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            {current.title ? (
              <p className="break-words text-sm font-bold text-gray-900">
                {current.title}
              </p>
            ) : null}
            {current.message ? (
              <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-gray-600">
                {current.message}
              </p>
            ) : null}
            {remaining > 0 ? (
              <p className="mt-2 text-[10px] font-medium uppercase tracking-wide text-emerald-700">
                +{remaining} {remaining === 1 ? "إشعار" : "إشعارات"}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="إغلاق التنبيه"
            className="shrink-0 rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
