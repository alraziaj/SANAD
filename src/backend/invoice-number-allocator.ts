import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

/** INV-SA-00005 → 5 */
export function parseTaggedSequenceNumber(invoiceNumber: string, prefix: string, tag: string): number | null {
  const p = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = invoiceNumber.trim().match(new RegExp(`^${p}-${tag}-(\\d+)$`, "i"));
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** All rows count — invoiceNumber is globally unique (including soft-deleted). */
export async function collectActiveInvoiceSequences(
  tx: Tx,
  prefix: string,
  tag: string,
): Promise<Set<number>> {
  const needle = `${prefix}-${tag}-`;
  const rows = await tx.invoice.findMany({
    where: { invoiceNumber: { startsWith: needle } },
    select: { invoiceNumber: true },
  });
  const used = new Set<number>();
  for (const row of rows) {
    const seq = parseTaggedSequenceNumber(row.invoiceNumber, prefix, tag);
    if (seq != null) used.add(seq);
  }
  return used;
}

/** أصغر رقم تسلسلي غير مستخدم (1، 2، … مع ملء الفراغات). */
export function lowestUnusedSequence(used: Set<number>): number {
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

/** الرقم التالي دون ملء فراغ — للاستعادة من المحذوفات. */
export function nextSequenceWithoutGapFill(used: Set<number>, settingsNext: number): number {
  const maxUsed = used.size > 0 ? Math.max(...used) : 0;
  return Math.max(maxUsed + 1, settingsNext);
}
