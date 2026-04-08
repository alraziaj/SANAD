"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

export const PUBLIC_ROUTE_TRANSITION_START = "tamayoz:public-route-transition-start";

let publicRoutePending = false;
const publicRouteListeners = new Set<() => void>();

function setPublicRoutePending(next: boolean) {
  if (publicRoutePending === next) return;
  publicRoutePending = next;
  publicRouteListeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  publicRouteListeners.add(listener);
  return () => publicRouteListeners.delete(listener);
}

function getSnapshot() {
  return publicRoutePending;
}

function getServerSnapshot() {
  return false;
}

function shouldStartFromClickTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const a = target.closest("a[href]");
  if (!a) return false;
  const href = a.getAttribute("href");
  if (!href) return false;
  if (href.startsWith("#")) return false;
  if (href.startsWith("mailto:") || href.startsWith("tel:")) return false;
  if (a.getAttribute("target") === "_blank") return false;
  // Only show loader for same-site navigation.
  return href.startsWith("/");
}

export function PublicRouteLoader() {
  const pathname = usePathname();
  const pending = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // Ensure we always clear when navigation completes.
  useEffect(() => {
    setPublicRoutePending(false);
  }, [pathname]);

  const eventName = useMemo(() => PUBLIC_ROUTE_TRANSITION_START, []);

  useEffect(() => {
    const onStart = () => setPublicRoutePending(true);
    window.addEventListener(eventName, onStart);
    return () => window.removeEventListener(eventName, onStart);
  }, [eventName]);

  useEffect(() => {
    const onClickCapture = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (shouldStartFromClickTarget(e.target)) {
        window.dispatchEvent(new Event(eventName));
      }
    };
    document.addEventListener("click", onClickCapture, true);
    return () => document.removeEventListener("click", onClickCapture, true);
  }, [eventName]);

  return pending ? (
    <div
      className="fixed inset-0 z-[2147483640] flex items-center justify-center"
      style={{
        background: "rgba(255,255,255,0.08)",
        WebkitBackdropFilter: "blur(14px) saturate(160%)",
        backdropFilter: "blur(14px) saturate(160%)",
      }}
      role="status"
      aria-busy="true"
      aria-label="Loading"
    >
      <div className="dashboard-route-loader drop-shadow-sm" aria-hidden />
    </div>
  ) : null;
}

