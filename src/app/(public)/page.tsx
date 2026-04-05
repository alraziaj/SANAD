import type { Metadata } from "next";
import { LandingPage } from "@/components/public/landing-page";

export const metadata: Metadata = {
  title: "الرئيسية",
  description:
    "Tamayoz — حلول لوجستية متكاملة: الشحن والتخزين والتوزيع وتتبع الشحنات.",
};

export default function HomePage() {
  return <LandingPage />;
}
