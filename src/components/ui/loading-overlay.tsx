import Image from "next/image";

function isCursorHeadYellowLoading(message?: string) {
  if (!message) return false;
  return (
    message.includes("جاري الدخول") ||
    message.includes("جاري التوجيه إلى لوحة التحكم") ||
    message.includes("جاري التوجه للوحة التحكم")
  );
}

export function LoadingOverlay({
  message,
}: {
  message?: string;
}) {
  const useYellowHead = isCursorHeadYellowLoading(message);

  return (
    <div
      className="fixed inset-0 z-[2147483640] flex items-center justify-center"
      style={{
        background: "rgba(255,255,255,0.08)",
        WebkitBackdropFilter: "blur(14px) saturate(160%)",
        backdropFilter: "blur(14px) saturate(160%)",
      }}
      role="status"
      aria-busy="true"
      aria-label={message ?? "Loading"}
    >
      <div className="flex flex-col items-center gap-4">
        {useYellowHead ? (
          <Image
            src="/Cursor Head Yellow.png"
            alt=""
            width={220}
            height={220}
            priority
          />
        ) : (
          <div className="dashboard-route-loader drop-shadow-sm" aria-hidden />
        )}
        {message ? (
          <p className="text-center text-sm text-gray-700" dir="rtl">
            {message}
          </p>
        ) : null}
      </div>
    </div>
  );
}

