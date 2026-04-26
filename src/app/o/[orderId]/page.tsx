import { prisma } from "@/backend/prisma";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { OrderImageGallery } from "./order-image-gallery";
import { getDashboardAccess } from "@/backend/auth-utils";
import { UserRole } from "@/generated/prisma/client";

/** Display-only helper for the cargo description: brand the `|` separator and insert
 *  a line break wherever Arabic and Latin scripts collide with no whitespace between them
 *  (e.g. "...مغلفةLaptops..." → two lines). */
function formatCargoDescription(raw: string): string {
  const withBullets = raw.replace(/\s*\|\s*/g, "  ·  ");
  const arabic = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
  const latin = /[A-Za-z]/;
  let out = "";
  for (let i = 0; i < withBullets.length; i++) {
    const ch = withBullets[i];
    const prev = i > 0 ? withBullets[i - 1] : "";
    const transition =
      (arabic.test(prev) && latin.test(ch)) || (latin.test(prev) && arabic.test(ch));
    if (transition) out += "\n";
    out += ch;
  }
  return out;
}

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Params = { params: Promise<{ orderId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { orderId } = await params;
  return {
    title: `Shipment Request — ${orderId.slice(-8).toUpperCase()}`,
    robots: { index: false, follow: false },
  };
}

export default async function PublicOrderViewPage({ params }: Params) {
  const { orderId } = await params;

  const access = await getDashboardAccess();
  if (!access) {
    redirect(`/login?redirect=${encodeURIComponent(`/o/${orderId}`)}`);
  }
  if (access.role !== UserRole.ADMIN) {
    redirect("/dashboard");
  }

  const order = await prisma.websiteOrderRequest.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      fullName: true,
      whatsapp: true,
      email: true,
      fromCountry: true,
      fromCity: true,
      toCountry: true,
      toCity: true,
      cargoCategory: true,
      cargoDescription: true,
      shipmentScope: true,
      imageStorageKeys: true,
      createdAt: true,
    },
  });

  if (!order) notFound();

  const issuedDate = new Date(order.createdAt).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <div dir="rtl" className="min-h-screen bg-[#f5f5f5] px-3 py-6 sm:px-6 sm:py-8 lg:px-10">
      <div className="mx-auto w-full overflow-hidden rounded-2xl border border-[#dfdfdf] bg-white shadow-[0_4px_20px_rgba(0,63,122,0.10)]">
        {/* Yellow stripe */}
        <div className="h-[7px] bg-[#fbd914]" />

        {/* Logo */}
        <div className="flex flex-col items-center border-b border-[#dfdfdf] px-4 pt-5 pb-4 text-center sm:px-8 lg:px-12 sm:pt-6 sm:pb-5">
          <img
            src="https://tamayozline.com/al-tamayoz-logo.png"
            alt="Al Tamayoz Line"
            width={110}
            className="block h-auto w-auto max-w-[88px] translate-x-[10px] sm:max-w-[110px]"
          />
          <p className="mt-2 text-[15px] font-bold tracking-[0.3px] text-[#0058ab] sm:text-[17px]">
            مؤسسة التميز لاين
          </p>
          <p className="mt-0.5 text-[11px] font-bold tracking-[0.4px] text-[#555555] sm:text-xs">
            Al Tamayoz Line Est.
          </p>
        </div>

        {/* Heading — rounded blue box with breathing room */}
        <div className="bg-white px-4 pt-5 pb-3 sm:px-8 lg:px-12 sm:pt-6">
          <div className="rounded-2xl bg-[#0058ab] px-4 py-5 text-center text-white shadow-[0_3px_12px_rgba(0,63,122,0.18)] sm:px-8 sm:py-6">
            <p className="m-0 text-[15px] font-bold sm:text-[17px]">
              تفاصيل طلب الشحن &nbsp;·&nbsp; Shipment Request Details
            </p>
          </div>
        </div>

        {/* Meta row — each cell in a light-blue rounded box */}
        <div className="flex gap-3 bg-white px-4 pt-5 pb-4 sm:gap-4 sm:px-8 lg:px-12 sm:pt-6 sm:pb-4">
          <div className="flex-1 rounded-2xl border border-[#0058ab]/10 bg-[#e6f0fa] px-3 py-3 text-center sm:px-4 sm:py-4">
            <p className="m-0 text-[9px] font-bold uppercase tracking-[1px] text-[#003f7a]/70 sm:text-[10px]">
              REQUEST DATE &nbsp;·&nbsp; تاريخ الطلب
            </p>
            <p className="mt-1.5 text-[12px] font-bold text-[#003f7a] sm:text-[13px]">
              {issuedDate}
            </p>
          </div>
          <div className="flex-1 rounded-2xl border border-[#0058ab]/10 bg-[#e6f0fa] px-3 py-3 text-center sm:px-4 sm:py-4">
            <p className="m-0 text-[9px] font-bold uppercase tracking-[1px] text-[#003f7a]/70 sm:text-[10px]">
              STATUS &nbsp;·&nbsp; الحالة
            </p>
            <p className="mt-1.5 text-[12px] font-bold text-[#0058ab] sm:text-[13px]">
              {order.status === "NEW" ? "NEW · جديد" : order.status}
            </p>
          </div>
        </div>

        {/* Two-column details — each column in a light-blue rounded box, stacks on mobile */}
        <div className="grid gap-3 bg-white px-4 py-5 sm:grid-cols-2 sm:gap-4 sm:px-8 lg:px-12 sm:py-6">
          {/* Shipment Details */}
          <div className="rounded-2xl border border-[#0058ab]/10 bg-[#e6f0fa] p-4 sm:p-6">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[1px] text-[#003f7a] sm:text-xs">
              SHIPMENT DETAILS &nbsp;·&nbsp; تفاصيل الشحن
            </p>

            <p className="m-0 text-xs text-[#6b7280]">👤 Full Name &nbsp;·&nbsp; الاسم</p>
            <p className="mt-0.5 mb-3 text-sm font-semibold leading-relaxed text-[#1a2a3a]">
              {order.fullName}
            </p>

            <p className="m-0 text-xs text-[#6b7280]">📱 WhatsApp &nbsp;·&nbsp; واتساب</p>
            <p className="mt-0.5 mb-3 text-sm font-semibold leading-relaxed text-[#1a2a3a]">
              <bdi dir="ltr">{order.whatsapp}</bdi>
            </p>

            {order.email ? (
              <>
                <p className="m-0 text-xs text-[#6b7280]">💌 Email &nbsp;·&nbsp; البريد</p>
                <p className="mt-0.5 mb-3 text-sm font-semibold leading-relaxed text-[#1a2a3a]">
                  {order.email}
                </p>
              </>
            ) : null}

            <p className="m-0 text-xs text-[#6b7280]">📍 From &nbsp;·&nbsp; من</p>
            <p className="mt-0.5 mb-3 text-sm font-semibold leading-relaxed text-[#1a2a3a]">
              {order.fromCity}, {order.fromCountry}
            </p>

            <p className="m-0 text-xs text-[#6b7280]">🏁 To &nbsp;·&nbsp; إلى</p>
            <p className="mt-0.5 mb-3 text-sm font-semibold leading-relaxed text-[#1a2a3a]">
              {order.toCity}, {order.toCountry}
            </p>
          </div>

          {/* Cargo */}
          <div className="rounded-2xl border border-[#0058ab]/10 bg-[#e6f0fa] p-4 sm:p-6">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[1px] text-[#003f7a] sm:text-xs">
              CARGO &nbsp;·&nbsp; البضاعة
            </p>

            <p className="m-0 text-xs text-[#6b7280]">📦 Scope &nbsp;·&nbsp; نوع الشحن</p>
            <p className="mt-0.5 mb-3 text-sm font-semibold leading-relaxed text-[#1a2a3a]">
              {order.shipmentScope}
            </p>

            <p className="m-0 text-xs text-[#6b7280]">📚 Category &nbsp;·&nbsp; الفئة</p>
            <p className="mt-0.5 mb-3 text-sm font-semibold leading-relaxed text-[#1a2a3a]">
              {order.cargoCategory}
            </p>

            <p className="m-0 text-xs text-[#6b7280]">📝 Description &nbsp;·&nbsp; الوصف</p>
            <p className="mt-0.5 mb-3 whitespace-pre-wrap text-sm font-semibold leading-relaxed text-[#1a2a3a]">
              {formatCargoDescription(order.cargoDescription)}
            </p>
          </div>
        </div>

        {/* Primary CTA — under the details */}
        <div className="border-t border-[#f0f0f0] bg-white px-4 pt-5 pb-6 text-center sm:px-8 lg:px-12 sm:pt-6 sm:pb-7">
          <a
            href={`/dashboard/quotations?fromOrder=${encodeURIComponent(order.id)}`}
            className="inline-block rounded-full border-2 border-[#003f7a] bg-[#fbd914] px-6 py-3 text-[12px] font-bold uppercase tracking-[1px] text-[#003f7a] no-underline shadow-[0_3px_10px_rgba(0,63,122,0.20)] sm:px-9 sm:text-sm"
          >
            💰 &nbsp; إنشاء عرض سعر &nbsp;·&nbsp; CREATE PRICE QUOTE
          </a>
          <p className="mt-2.5 text-[11px] text-[#6b7280] sm:text-xs">
            تحويل هذا الطلب إلى عرض سعر &nbsp;·&nbsp; Convert this request into a quote
          </p>
        </div>

        {/* Images — compact thumbnails inside a light-blue rounded box */}
        {order.imageStorageKeys.length > 0 ? (
          <div className="bg-white px-4 pb-5 sm:px-8 lg:px-12 sm:pb-6">
            <div className="rounded-2xl border border-[#0058ab]/10 bg-[#e6f0fa] p-4 sm:p-6">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[1px] text-[#003f7a] sm:text-xs">
                صور الطلب &nbsp;·&nbsp; INSPECTION IMAGES
              </p>
              <OrderImageGallery orderId={order.id} imageStorageKeys={order.imageStorageKeys} />
            </div>
          </div>
        ) : null}

        {/* Footer (kept inside the card; outer site footer is gone) */}
        <div className="border-t border-[#dfdfdf] px-4 pt-4 pb-5 text-center sm:px-8 lg:px-12">
          <p className="m-0 text-xs text-[#555555]">
            مؤسسة التميز لاين &nbsp;·&nbsp; Al Tamayoz Line Est.
          </p>
          <p className="mt-1 text-[11px]">
            <a href="https://tamayozline.com" className="text-[#0058ab] no-underline">
              tamayozline.com
            </a>
            &nbsp;·&nbsp;
            <a href="mailto:info@tamayozline.com" className="text-[#0058ab] no-underline">
              info@tamayozline.com
            </a>
          </p>
        </div>

        {/* Dark blue stripe */}
        <div className="h-[5px] bg-[#003f7a]" />
      </div>
    </div>
  );
}
