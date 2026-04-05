import { prisma } from "@/backend/prisma";
import { parseOperatingCountries } from "@/frontend/settings/operating-countries";
import { NextResponse } from "next/server";

const FALLBACK = [
  "البحرين",
  "السعودية",
  "الإمارات",
  "قطر",
  "الكويت",
  "عُمان",
  "اليمن",
];

/** قائمة الدول لنماذج الموقع العام (بدون تسجيل دخول). */
export async function GET() {
  try {
    const s = await prisma.companySettings.findFirst();
    const list = parseOperatingCountries(s?.operatingCountries);
    const countries = list.length > 0 ? list : FALLBACK;
    return NextResponse.json({ countries });
  } catch {
    return NextResponse.json({ countries: FALLBACK });
  }
}
