import type { Locale } from "../types";
import { ar } from "./ar";
import { en } from "./en";
import { tr } from "./tr";
import type { Messages } from "./dictionary-types";

export type { Messages };
export { ar, en, tr };

export const dictionaries: Record<Locale, Messages> = {
  ar,
  en,
  tr,
};
