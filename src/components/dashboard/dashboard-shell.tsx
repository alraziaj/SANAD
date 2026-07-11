"use client";

import { signOut, useSession } from "@/frontend/auth-client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import {
  ArrowLeftRight,
  BarChart3,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Home,
  LogOut,
  Mail,
  Menu,
  QrCode,
  ScrollText,
  Settings,
  Trash2,
  Truck,
  Users,
  Warehouse,
} from "lucide-react";
import { DashboardModalProvider, useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { DASHBOARD_ROUTE_TRANSITION_START } from "@/components/dashboard/dashboard-route-transition";
import { WalletProvider, WalletTrigger } from "@/components/dashboard/wallet-panel";
import { AnnouncementToast } from "@/components/dashboard/announcement-toast";
import { useEffect, useState, useSyncExternalStore } from "react";
import { DashboardTopbarActionsProvider, useDashboardTopbarActions } from "@/components/dashboard/dashboard-topbar-actions";

type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
  /** "admin" → admins only; every other tab requires an explicit permission key (admin bypasses). */
  gate?:
    | "admin"
    | "home"
    | "stats"
    | "clients"
    | "orders"
    | "quotations"
    | "invoices"
    | "purchases"
    | "purchase-orders"
    | "notes"
    | "shipments"
    | "stores"
    | "emails"
    | "letters"
    | "qr-code"
    | "trash"
    | "settings";
};

const NAV: readonly NavItem[] = [
  { href: "/dashboard", label: "الرئيسية", icon: Home, gate: "home" },
  { href: "/dashboard/stats", label: "الإحصائيات", icon: BarChart3, gate: "stats" },
  { href: "/dashboard/clients", label: "العملاء", icon: Users, gate: "clients" },
  { href: "/dashboard/orders", label: "الطلبات", icon: ClipboardList, gate: "orders" },
  { href: "/dashboard/quotations", label: "عروض الأسعار", icon: FileSpreadsheet, gate: "quotations" },
  { href: "/dashboard/invoices", label: "الفواتير", icon: FileText, gate: "invoices" },
  { href: "/dashboard/purchases", label: "المدفوعات", icon: FileText, gate: "purchases" },
  { href: "/dashboard/purchase-orders", label: "طلبات الشراء", icon: ClipboardList, gate: "purchase-orders" },
  { href: "/dashboard/notes", label: "إشعار دائن/مدين", icon: ArrowLeftRight, gate: "notes" },
  { href: "/dashboard/shipments", label: "الشحنات", icon: Truck, gate: "shipments" },
  { href: "/dashboard/stores", label: "المستودعات", icon: Warehouse, gate: "stores" },
  { href: "/dashboard/emails", label: "البريد الإلكتروني", icon: Mail, gate: "emails" },
  { href: "/dashboard/letters", label: "الخطابات", icon: ScrollText, gate: "letters" },
  { href: "/dashboard/qr-code", label: "رمز QR", icon: QrCode, gate: "qr-code" },
  { href: "/dashboard/trash", label: "المحذوفات", icon: Trash2, gate: "trash" },
  { href: "/dashboard/settings", label: "الإعدادات", icon: Settings, gate: "settings" },
] as const;

function filterNav(role: "ADMIN" | "USER", permissions: string[]): readonly NavItem[] {
  if (role === "ADMIN") return NAV;
  const storesOnly = role === "USER" && permissions.length === 1 && permissions[0] === "stores";
  if (storesOnly) {
    return NAV.filter((item) => item.href === "/dashboard/stores");
  }
  return NAV.filter((item) => {
    if (!item.gate || item.gate === "admin") return false;
    return permissions.includes(item.gate);
  });
}

let dashboardNavPending = false;
const dashboardNavPendingListeners = new Set<() => void>();

function setDashboardNavPending(next: boolean) {
  if (dashboardNavPending === next) return;
  dashboardNavPending = next;
  dashboardNavPendingListeners.forEach((l) => l());
}

function subscribeNavPending(listener: () => void) {
  dashboardNavPendingListeners.add(listener);
  return () => dashboardNavPendingListeners.delete(listener);
}

function getNavPendingSnapshot() {
  return dashboardNavPending;
}

function getNavPendingServerSnapshot() {
  return false;
}

/** True when this href is already the active dashboard section (no transition needed). */
function navTargetMatchesPath(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function DashboardShellInner({
  children,
  role,
  permissions,
}: {
  children: React.ReactNode;
  role: "ADMIN" | "USER";
  permissions: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const { fullscreenModalOpen } = useDashboardModalOverlay();
  const navPending = useSyncExternalStore(subscribeNavPending, getNavPendingSnapshot, getNavPendingServerSnapshot);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const visibleNav = filterNav(role, permissions);
  const { right: topbarRight } = useDashboardTopbarActions();

  useEffect(() => {
    setDashboardNavPending(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onProgrammatic = () => setDashboardNavPending(true);
    window.addEventListener(DASHBOARD_ROUTE_TRANSITION_START, onProgrammatic);
    return () => window.removeEventListener(DASHBOARD_ROUTE_TRANSITION_START, onProgrammatic);
  }, []);

  function onDashboardNavClick(e: React.MouseEvent, href: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (navTargetMatchesPath(pathname, href)) return;
    setDashboardNavPending(true);
  }

  async function handleSignOut() {
    await signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="relative flex min-h-screen bg-gray-50" dir="rtl" lang="ar">
      <aside
        aria-hidden={fullscreenModalOpen}
        className={`hidden h-screen flex-col border-gray-200 bg-brand-dark text-white transition-[opacity,width] duration-200 ease-out lg:fixed lg:inset-y-0 lg:start-0 lg:flex ${
          fullscreenModalOpen
            ? "pointer-events-none w-0 min-w-0 overflow-hidden border-0 opacity-0"
            : "w-60 border-s opacity-100"
        }`}
      >
        <div className="border-b border-white/10 px-3 py-4">
          <Link
            href="/dashboard"
            className="group block w-full"
            onClick={(e) => onDashboardNavClick(e, "/dashboard")}
          >
            <div className="relative mx-auto flex w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-white/10 via-white/[0.06] to-white/[0.03] px-4 py-3 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.55)] ring-1 ring-white/10 backdrop-blur-sm transition-[transform,box-shadow,background] duration-300 group-hover:from-white/15 group-hover:to-white/5 group-hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.6)]">
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
              />
              <Image
                src="/Logo-Ar&En-White.png"
                alt="Al Tamayoz | التميز"
                width={520}
                height={200}
                className="h-14 w-auto object-contain brightness-0 invert lg:h-16"
                priority
              />
            </div>
          </Link>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visibleNav.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                onClick={(e) => onDashboardNavClick(e, href)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? "bg-brand-light text-white" : "text-white/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0 opacity-90" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <p
            className="mb-2 truncate px-1 text-xs text-white/60"
            title={!isPending && session?.user?.email ? session.user.email : undefined}
            suppressHydrationWarning
          >
            {!isPending && session?.user?.email ? session.user.email : ""}
          </p>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/90 transition-colors hover:bg-white/10"
          >
            <LogOut className="h-5 w-5 shrink-0" aria-hidden />
            تسجيل الخروج
          </button>
          <Link
            href="/"
            onClick={(e) => onDashboardNavClick(e, "/")}
            className="mt-1 block rounded-lg px-3 py-2 text-center text-xs text-white/60 hover:text-white"
          >
            ← الموقع العام
          </Link>
        </div>
      </aside>
      <main
        className={`min-h-screen min-w-0 flex-1 transition-[padding] duration-200 lg:ps-[calc(15rem+0.75rem)] ${
          fullscreenModalOpen ? "p-0 lg:ps-0" : "p-3 sm:p-6 lg:p-8"
        }`}
      >
        {!fullscreenModalOpen ? (
          <>
            {/* Mobile top bar: fixed blue navbar (stays during scroll). */}
            <div className="h-[calc(4rem+env(safe-area-inset-top))] lg:hidden" aria-hidden />
            <div className="fixed start-0 end-0 top-0 z-30 border-b border-white/10 bg-brand-light px-3 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
              <div className="flex h-16 items-center justify-between gap-3">
                <button
                  type="button"
                  className="inline-flex size-11 items-center justify-center rounded-xl bg-white/10 text-white shadow-sm ring-1 ring-white/15 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="فتح القائمة"
                >
                  <Menu className="h-5 w-5" aria-hidden />
                </button>
                <Link
                  href="/dashboard"
                  className="flex items-center justify-center"
                  onClick={(e) => onDashboardNavClick(e, "/dashboard")}
                >
                  <Image
                    src="/Logo-Ar&En-White.png"
                    alt="Al Tamayoz | التميز"
                    width={360}
                    height={140}
                    className="h-10 w-auto object-contain"
                    priority
                  />
                </Link>
                <div className="inline-flex items-center gap-2">
                  {role === "ADMIN" ? <WalletTrigger /> : null}
                  {topbarRight ? (
                    <div className="inline-flex size-11 items-center justify-center">
                      {topbarRight}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </>
        ) : null}
        <div
          className={`mx-auto min-w-0 max-w-full text-gray-900 transition-[max-width] duration-200 ${fullscreenModalOpen ? "max-w-none" : "max-w-6xl"}`}
        >
          {children}
        </div>
      </main>

      {!fullscreenModalOpen && mobileNavOpen ? (
        <div className="fixed inset-0 z-[2147483630] lg:hidden" role="dialog" aria-modal="true" aria-label="القائمة">
          <div
            className="absolute inset-0 bg-slate-950/55"
            style={{
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
            }}
            onClick={() => setMobileNavOpen(false)}
            aria-hidden
          />

          <div className="absolute inset-0 overflow-y-auto bg-brand-dark text-white">
            <div className="border-b border-white/10 px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-white/90">القائمة</p>
                <button
                  type="button"
                  className="inline-flex size-10 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="إغلاق"
                >
                  ×
                </button>
              </div>
              <p
                className="mt-2 truncate text-xs text-white/60"
                title={!isPending && session?.user?.email ? session.user.email : undefined}
                suppressHydrationWarning
              >
                {!isPending && session?.user?.email ? session.user.email : ""}
              </p>
            </div>

            <nav className="p-4">
              <div className="grid grid-cols-2 gap-3">
                {visibleNav.map(({ href, label, icon: Icon }) => {
                  const active =
                    href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={(e) => {
                        onDashboardNavClick(e, href);
                        setMobileNavOpen(false);
                      }}
                      className={`flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl border p-4 text-center transition-colors ${
                        active
                          ? "border-white/20 bg-white/15 text-white"
                          : "border-white/10 bg-white/10 text-white/90 hover:bg-white/15 hover:text-white"
                      }`}
                    >
                      <span
                        className={`inline-flex size-12 items-center justify-center rounded-2xl ${
                          active ? "bg-brand-orange text-brand-dark" : "bg-white/10 text-white"
                        }`}
                        aria-hidden
                      >
                        <Icon className="h-6 w-6" />
                      </span>
                      <span className="text-sm font-semibold">{label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>

            <div className="border-t border-white/10 p-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-sm font-semibold text-white/90 hover:bg-white/15 hover:text-white"
                >
                  <LogOut className="h-5 w-5 shrink-0" aria-hidden />
                  تسجيل الخروج
                </button>
                <Link
                  href="/"
                  onClick={(e) => {
                    onDashboardNavClick(e, "/");
                    setMobileNavOpen(false);
                  }}
                  className="flex items-center justify-center rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-sm font-semibold text-white/90 hover:bg-white/15 hover:text-white"
                >
                  الموقع العام
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {navPending && !fullscreenModalOpen ? (
        <div
          className="fixed inset-0 z-[2147483640] flex items-center justify-center bg-transparent"
          style={{
            WebkitBackdropFilter: "blur(12px)",
            backdropFilter: "blur(12px)",
          }}
          role="status"
          aria-busy="true"
          aria-label="Loading"
        >
          <div className="dashboard-route-loader drop-shadow-sm" aria-hidden />
        </div>
      ) : null}
    </div>
  );
}

export function DashboardShell({
  children,
  role,
  permissions,
}: {
  children: React.ReactNode;
  role: "ADMIN" | "USER";
  permissions: string[];
}) {
  return (
    <DashboardModalProvider>
      <DashboardTopbarActionsProvider>
        <WalletProvider role={role}>
          <DashboardShellInner role={role} permissions={permissions}>
            {children}
          </DashboardShellInner>
          <AnnouncementToast />
        </WalletProvider>
      </DashboardTopbarActionsProvider>
    </DashboardModalProvider>
  );
}
