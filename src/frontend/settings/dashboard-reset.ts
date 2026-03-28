/** Must match exactly what the user types before destructive dashboard reset. */
export const DASHBOARD_RESET_CONFIRMATION_PHRASE = "نعم احذف جميع بياناتي" as const;

/** Shared with client + server so spacing / invisible Unicode differences do not block a correct phrase. */
export function normalizeDashboardResetPhrase(s: string): string {
  return s
    .trim()
    .normalize("NFC")
    .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\ufeff]/g, "");
}
