import { requirePermissionOrRedirect } from "@/backend/auth-utils";
import { getLetterAddresseeOptions, getLetters } from "@/backend/actions/letter-actions";
import { LettersPageClient } from "./letters-page-client";

export default async function DashboardLettersPage() {
  await requirePermissionOrRedirect("letters");

  const [lettersRes, addresseeRes] = await Promise.all([
    getLetters({ limit: 200 }),
    getLetterAddresseeOptions(),
  ]);

  if (!lettersRes.success) {
    return (
      <div dir="rtl" lang="ar" className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">
        {lettersRes.error}
      </div>
    );
  }

  return (
    <LettersPageClient
      initialLetters={lettersRes.data}
      initialAddresseeOptions={addresseeRes.success ? addresseeRes.data : ["إلى من يهمه الأمر"]}
      loadError={addresseeRes.success ? undefined : addresseeRes.error}
    />
  );
}
