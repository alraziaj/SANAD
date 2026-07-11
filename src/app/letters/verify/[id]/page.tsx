import { notFound } from "next/navigation";
import { prisma } from "@/backend/prisma";
import { formatDate } from "@/frontend/format";
import { FileDown } from "lucide-react";
import Link from "next/link";

type Props = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export default async function LetterVerifyPage({ params }: Props) {
  const { id } = await params;
  const trimmed = typeof id === "string" ? id.trim() : "";
  if (!trimmed) notFound();

  const letter = await prisma.letter.findUnique({
    where: { id: trimmed },
    select: {
      id: true,
      letterNumber: true,
      title: true,
      createdAt: true,
    },
  });

  if (!letter) notFound();

  const pdfUrl = `/api/public/letters/${letter.id}/pdf`;

  return (
    <div
      dir="rtl"
      lang="ar"
      className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-white px-4 py-12"
    >
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-8 shadow-lg">
        <div className="mb-6 text-center">
          <p className="text-sm font-medium text-brand-light">التحقق من الخطاب</p>
          <h1 className="mt-2 text-xl font-bold text-brand-dark">{letter.title}</h1>
        </div>

        <dl className="space-y-4 rounded-xl border border-gray-100 bg-gray-50/80 p-5">
          <div>
            <dt className="text-sm text-gray-500">رقم الخطاب</dt>
            <dd className="mt-1 font-mono font-semibold text-gray-900" dir="ltr">
              {letter.letterNumber}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">العنوان</dt>
            <dd className="mt-1 font-semibold text-gray-900">{letter.title}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">تاريخ الإنشاء</dt>
            <dd className="mt-1 font-semibold text-gray-900">{formatDate(letter.createdAt)}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-col gap-3">
          <a
            href={pdfUrl}
            download
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-dark px-5 py-3 text-sm font-semibold text-white transition hover:bg-brand-dark/90"
          >
            <FileDown className="h-4 w-4" />
            تنزيل PDF
          </a>
          <Link
            href="/"
            className="text-center text-sm text-gray-500 hover:text-brand-dark"
          >
            tamayozline.com
          </Link>
        </div>
      </div>
    </div>
  );
}
