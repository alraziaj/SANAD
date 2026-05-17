import type { Metadata } from "next";
import { DevClient } from "./dev-client";

export const metadata: Metadata = {
  title: "Dev Balance",
  robots: { index: false, follow: false },
};

export default function DevPage() {
  return <DevClient />;
}
