import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { getCreditNotes } from "@/backend/actions/credit-note-actions";
import { getDebitNotes } from "@/backend/actions/debit-note-actions";
import { NotesPageClient } from "./notes-page-client";

export default async function DashboardNotesPage() {
  await requirePermissionOrRedirect("notes");
  const [cnRes, dnRes] = await Promise.all([
    getCreditNotes({ limit: 200 }),
    getDebitNotes({ limit: 200 }),
  ]);

  const creditNotes = cnRes.data.data;
  const debitNotes = dnRes.data.data;

  return (
    <NotesPageClient initialCreditNotes={creditNotes} initialDebitNotes={debitNotes} />
  );
}
