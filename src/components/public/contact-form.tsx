"use client";

import { useLocale } from "@/i18n/locale-context";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

type FormValues = {
  name: string;
  email: string;
  message: string;
};

const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "966538658447";

export function ContactForm() {
  const { messages: m } = useLocale();
  const c = m.contact;

  const schema = useMemo(
    () =>
      z.object({
        name: z.string().min(2, c.validation.name),
        email: z.string().email(c.validation.email),
        message: z.string().min(10, c.validation.message),
      }),
    [c.validation.email, c.validation.message, c.validation.name],
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", message: "" },
  });

  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function onEmailSubmit(data: FormValues) {
    setStatus("sending");
    try {
      const res = await fetch("/api/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("send failed");
      setStatus("sent");
      reset();
    } catch {
      setStatus("error");
    }
  }

  function onWhatsappSubmit(data: FormValues) {
    const text = `Name: ${data.name}\nEmail: ${data.email}\n\n${data.message}`;
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const isSending = status === "sending";

  return (
    <form
      onSubmit={handleSubmit(onEmailSubmit)}
      className="mx-auto max-w-xl space-y-5 rounded-xl bg-white p-8 shadow-lg"
    >
      <div>
        <label htmlFor="name" className="mb-1 block font-medium text-brand-dark">
          {c.name}
        </label>
        <input
          id="name"
          type="text"
          className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
          {...register("name")}
        />
        {errors.name ? <p className="mt-1 text-sm text-red-600">{errors.name.message}</p> : null}
      </div>
      <div>
        <label htmlFor="email" className="mb-1 block font-medium text-brand-dark">
          {c.email}
        </label>
        <input
          id="email"
          type="email"
          dir="ltr"
          className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
          {...register("email")}
        />
        {errors.email ? <p className="mt-1 text-sm text-red-600">{errors.email.message}</p> : null}
      </div>
      <div>
        <label htmlFor="message" className="mb-1 block font-medium text-brand-dark">
          {c.message}
        </label>
        <textarea
          id="message"
          rows={5}
          className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-light focus:outline-none focus:ring-2 focus:ring-brand-light/30"
          {...register("message")}
        />
        {errors.message ? (
          <p className="mt-1 text-sm text-red-600">{errors.message.message}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="submit"
          disabled={isSending}
          className="w-full rounded-lg bg-brand-light py-3 font-semibold text-white transition-colors hover:bg-brand-accent disabled:opacity-60 sm:w-auto sm:px-10"
        >
          {isSending ? c.sending : c.submit}
        </button>
        <button
          type="button"
          onClick={handleSubmit(onWhatsappSubmit)}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-green-800 py-3 font-semibold text-white transition-colors hover:bg-green-900 sm:w-auto sm:px-10"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-5 w-5 fill-current"
          >
            <path d="M19.11 17.2c-.28-.14-1.65-.81-1.9-.9-.26-.09-.44-.14-.63.14-.19.28-.72.9-.89 1.09-.16.19-.33.21-.6.07-.28-.14-1.17-.43-2.23-1.37-.82-.73-1.38-1.63-1.54-1.91-.16-.28-.02-.43.12-.57.13-.13.28-.33.42-.5.14-.16.19-.28.28-.47.09-.19.05-.35-.02-.5-.07-.14-.63-1.52-.87-2.08-.23-.55-.46-.48-.63-.48-.16-.01-.35-.01-.53-.01s-.5.07-.75.35c-.26.28-.98.96-.98 2.33 0 1.38 1 2.71 1.14 2.9.14.19 1.97 3.01 4.78 4.22.67.29 1.19.46 1.59.59.67.21 1.28.18 1.76.11.54-.08 1.65-.67 1.89-1.32.23-.65.23-1.2.16-1.32-.07-.12-.26-.19-.54-.33zM12.04 2.99c-5.02 0-9.1 4.08-9.1 9.1 0 1.6.42 3.16 1.22 4.54L2.87 21.1l4.59-1.21c1.33.73 2.83 1.11 4.37 1.11h.01c5.02 0 9.1-4.08 9.1-9.1s-4.08-9.1-9.1-9.1zm5.32 14.42c-.22.62-1.3 1.18-1.81 1.26-.46.07-1.05.1-1.69-.11-.39-.12-.89-.29-1.53-.56-2.69-1.16-4.45-3.89-4.58-4.07-.14-.19-1.1-1.47-1.1-2.8 0-1.33.69-1.99.94-2.26.25-.27.54-.34.72-.34h.52c.17.01.4-.06.62.48.22.54.76 1.88.83 2.02.07.14.12.3.02.48-.09.18-.14.29-.28.45-.14.16-.29.36-.42.49-.14.14-.28.28-.12.55.16.27.7 1.16 1.5 1.88 1.04.92 1.9 1.21 2.17 1.35.27.14.43.12.59-.07.16-.19.68-.79.86-1.07.18-.28.36-.23.61-.14.25.09 1.59.75 1.86.88.27.14.46.21.52.32.07.12.07.67-.15 1.32z" />
          </svg>
          {c.sendWhatsapp}
        </button>
      </div>
      {status === "sent" ? <p className="text-center text-green-700">{c.thanks}</p> : null}
      {status === "error" ? <p className="text-center text-red-600">{c.errorSend}</p> : null}
      <p className="text-center text-sm text-gray-600">
        {c.whatsappLead}{" "}
        <Link
          href={`https://wa.me/${WHATSAPP_NUMBER}`}
          className="font-medium text-brand-light hover:underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          {c.whatsapp}
        </Link>
      </p>
    </form>
  );
}
