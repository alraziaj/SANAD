"use client";

import { signOut, useSession } from "@/frontend/auth-client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
<<<<<<< HEAD
=======
import Image from "next/image";
>>>>>>> refs/remotes/origin/main
import {
  BarChart3,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Home,
  LogOut,
  Settings,
  Truck,
  Users,
  Warehouse,
} from "lucide-react";
import { DashboardModalProvider, useDashboardModalOverlay } from "@/components/dashboard/dashboard-modal-context";
import { DASHBOARD_ROUTE_TRANSITION_START } from "@/components/dashboard/dashboard-route-transition";
import { useEffect, useState } from "react";

const NAV = [
  { href: "/dashboard", label: "الرئيسية", icon: Home },
  { href: "/dashboard/stats", label: "الإحصائيات", icon: BarChart3 },
  { href: "/dashboard/clients", label: "العملاء", icon: Users },
<<<<<<< HEAD
  { href: "/dashboard/stores", label: "المستودعات", icon: Warehouse },
  { href: "/dashboard/orders", label: "الطلبات", icon: ClipboardList },
  { href: "/dashboard/shipments", label: "الشحنات", icon: Truck },
  { href: "/dashboard/quotations", label: "عروض الأسعار", icon: FileSpreadsheet },
  { href: "/dashboard/invoices", label: "الفواتير", icon: FileText },
=======
  { href: "/dashboard/orders", label: "الطلبات", icon: ClipboardList },
  { href: "/dashboard/quotations", label: "عروض الأسعار", icon: FileSpreadsheet },
  { href: "/dashboard/invoices", label: "الفواتير", icon: FileText },
  { href: "/dashboard/shipments", label: "الشحنات", icon: Truck },
  { href: "/dashboard/stores", label: "المستودعات", icon: Warehouse },
>>>>>>> refs/remotes/origin/main
  { href: "/dashboard/settings", label: "الإعدادات", icon: Settings },
] as const;

/** True when this href is already the active dashboard section (no transition needed). */
function navTargetMatchesPath(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function DashboardShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const { fullscreenModalOpen } = useDashboardModalOverlay();
  const [navPending, setNavPending] = useState(false);

  useEffect(() => {
    setNavPending(false);
  }, [pathname]);

  useEffect(() => {
    const onProgrammatic = () => setNavPending(true);
    window.addEventListener(DASHBOARD_ROUTE_TRANSITION_START, onProgrammatic);
    return () => window.removeEventListener(DASHBOARD_ROUTE_TRANSITION_START, onProgrammatic);
  }, []);

  function onDashboardNavClick(e: React.MouseEvent, href: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (navTargetMatchesPath(pathname, href)) return;
    setNavPending(true);
  }

  async function handleSignOut() {
    await signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-gray-50" dir="rtl" lang="ar">
      <aside
        aria-hidden={fullscreenModalOpen}
        className={`sticky top-0 flex h-screen shrink-0 flex-col border-gray-200 bg-brand-dark text-white transition-all duration-200 ease-out ${
          fullscreenModalOpen
            ? "pointer-events-none w-0 min-w-0 overflow-hidden border-0 opacity-0"
            : "w-60 border-s opacity-100"
        }`}
      >
<<<<<<< HEAD
        <div className="border-b border-white/10 px-4 py-5">
          <Link
            href="/dashboard"
            className="font-english text-xl font-bold text-white"
            onClick={(e) => onDashboardNavClick(e, "/dashboard")}
          >
            Tamayoz
          </Link>
          <p className="mt-1 text-xs text-white/70">لوحة التحكم</p>
=======
        <div className="border-b border-white/10 px-3 py-3">
          <Link
            href="/dashboard"
            className="flex w-full items-center justify-center"
            onClick={(e) => onDashboardNavClick(e, "/dashboard")}
          >
            <Image
              src="/al-tamayoz-logo.png"
              alt="Al Tamayoz | التميز"
              width={520}
              height={200}
              className="h-32 w-auto object-contain brightness-0 invert md:h-40"
              priority
            />
          </Link>
>>>>>>> refs/remotes/origin/main
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3">
          {NAV.map(({ href, label, icon: Icon }) => {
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
          {!isPending && session?.user ? (
            <p className="mb-2 truncate px-1 text-xs text-white/60" title={session.user.email ?? undefined}>
              {session.user.email}
            </p>
          ) : null}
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
      <main className={`min-h-screen flex-1 transition-[padding] duration-200 ${fullscreenModalOpen ? "p-0" : "p-6 md:p-8"}`}>
        <div
          className={`mx-auto text-gray-900 transition-[max-width] duration-200 ${fullscreenModalOpen ? "max-w-none" : "max-w-6xl"}`}
        >
          {children}
        </div>
      </main>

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

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <DashboardModalProvider>
      <DashboardShellInner>{children}</DashboardShellInner>
    </DashboardModalProvider>
  );
}
