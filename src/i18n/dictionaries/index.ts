import type { Locale } from "../types";
import { ar } from "./ar";
import { en } from "./en";
import type { Messages } from "./dictionary-types";

export type { Messages };
export { ar, en };

export const dictionaries: Record<Locale, Messages> = {
  ar,
  en,
};
