"use client";

import { Copy, Download, Link as LinkIcon, Loader2, Save } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import {
  getOrCreateDefaultQrLink,
  updateQrLink,
  type QrLinkRow,
} from "@/backend/actions/qr-link-actions";

function isLikelyUrl(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  try {
    const u = new URL(v.includes("://") ? v : `https://${v}`);
    return Boolean(u.hostname);
  } catch {
    return false;
  }
}

function downloadCanvasAsPng(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, "image/png");
}

function downloadSvgString(svg: SVGSVGElement, filename: string) {
  const cloned = svg.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const xml = new XMLSerializer().serializeToString(cloned);
  const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function QrCodePageClient() {
  const [qr, setQr] = useState<QrLinkRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [origin, setOrigin] = useState("");

  const [destInput, setDestInput] = useState("");
  const [saving, startSaving] = useTransition();

  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const svgWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    void (async () => {
      const r = await getOrCreateDefaultQrLink();
      if (!r.success) {
        toast.error(r.error);
        setLoading(false);
        return;
      }
      setQr(r.data);
      setDestInput(r.data.destinationUrl);
      setLoading(false);
    })();
  }, []);

  const shortUrl = qr && origin ? `${origin}/qr/${qr.code}` : "";
  const destValid = isLikelyUrl(destInput);
  const destChanged = qr ? destInput.trim() !== qr.destinationUrl : false;

  function handleSave() {
    if (!qr) return;
    if (!destValid) {
      toast.error("الرابط غير صالح");
      return;
    }
    startSaving(async () => {
      const r = await updateQrLink({ id: qr.id, destinationUrl: destInput.trim() });
      if (!r.success) {
        toast.error(r.error);
        return;
      }
      setQr(r.data);
      setDestInput(r.data.destinationUrl);
      toast.success("تم تحديث الوجهة — رمز QR لم يتغيّر");
    });
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`تم نسخ ${label}`);
    } catch {
      toast.error("تعذر النسخ");
    }
  }

  function handleDownloadPng() {
    const canvas = canvasWrapRef.current?.querySelector("canvas");
    if (!canvas) return;
    downloadCanvasAsPng(canvas, `qr-${qr?.code ?? "code"}.png`);
  }

  function handleDownloadSvg() {
    const svg = svgWrapRef.current?.querySelector("svg");
    if (!svg) return;
    downloadSvgString(svg, `qr-${qr?.code ?? "code"}.svg`);
  }

  return (
    <div dir="rtl" lang="ar" className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold text-brand-dark">رمز QR</h1>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-gray-200 bg-white px-4 py-16 text-sm text-gray-500 shadow-sm">
          <Loader2 className="me-2 h-5 w-5 animate-spin" aria-hidden />
          جارٍ التحميل...
        </div>
      ) : !qr ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-8 text-center text-sm text-red-700">
          تعذر تحميل الرمز. أعد تحميل الصفحة.
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6 md:grid-cols-[auto_1fr]">
          {/* QR (static) */}
          <div className="flex flex-col items-center gap-3">
            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <div ref={canvasWrapRef}>
                <QRCodeCanvas value={shortUrl || `/qr/${qr.code}`} size={240} level="M" includeMargin={false} />
              </div>
              <div ref={svgWrapRef} className="hidden" aria-hidden>
                <QRCodeSVG value={shortUrl || `/qr/${qr.code}`} size={240} level="M" includeMargin={false} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                <Download className="h-4 w-4" aria-hidden />
                تنزيل PNG
              </button>
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                <Download className="h-4 w-4" aria-hidden />
                تنزيل SVG
              </button>
            </div>
            <p className="text-[11px] text-gray-500">
              عدد المسحات:{" "}
              <span className="font-semibold tabular-nums text-gray-700" dir="ltr" lang="en">
                {qr.scanCount}
              </span>
            </p>
          </div>

          {/* Controls */}
          <div className="space-y-4">
            {/* Short URL — read-only, the one encoded in the QR */}
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">رابط الرمز (ثابت)</label>
              <button
                type="button"
                onClick={() => void copyText(shortUrl, "رابط الرمز")}
                dir="ltr"
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 hover:bg-emerald-100"
                title="اضغط للنسخ"
              >
                <span className="truncate">{shortUrl || `/qr/${qr.code}`}</span>
                <Copy className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
              </button>
            </div>

            {/* Destination — editable */}
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">الرابط (الوجهة)</label>
              <div className="relative">
                <LinkIcon
                  className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                  aria-hidden
                />
                <input
                  type="url"
                  inputMode="url"
                  dir="ltr"
                  value={destInput}
                  onChange={(e) => setDestInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && destValid && destChanged && !saving) {
                      e.preventDefault();
                      handleSave();
                    }
                  }}
                  placeholder="https://example.com"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 pe-12 text-sm focus:border-brand-light focus:outline-none focus:ring-1 focus:ring-brand-light/40"
                />
              </div>
              {destInput.trim() && !destValid ? (
                <p className="mt-1 text-xs text-red-600">الرابط غير صالح</p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleSave}
                disabled={!destValid || !destChanged || saving}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-light px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-light/90 disabled:cursor-not-allowed disabled:bg-gray-300"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
                حفظ الرابط
              </button>
              {destChanged && !saving ? (
                <button
                  type="button"
                  onClick={() => setDestInput(qr.destinationUrl)}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  تراجع
                </button>
              ) : null}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
