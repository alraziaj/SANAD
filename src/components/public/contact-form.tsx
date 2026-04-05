"use client";

import { useLocale } from "@/i18n/locale-context";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

type FormValues = {
  name: string;
  email: string;
  message: string;
};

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
    formState: { errors, isSubmitSuccessful },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", message: "" },
  });

  function onSubmit(_data: FormValues) {
    reset();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-xl space-y-5 rounded-xl bg-white p-8 shadow-lg">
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
        {errors.message ? <p className="mt-1 text-sm text-red-600">{errors.message.message}</p> : null}
      </div>
      <button
        type="submit"
        className="w-full rounded-lg bg-brand-light py-3 font-semibold text-white transition-colors hover:bg-brand-accent sm:w-auto sm:px-10"
      >
        {c.submit}
      </button>
      {isSubmitSuccessful ? <p className="text-center text-green-700">{c.thanks}</p> : null}
      <p className="text-center text-sm text-gray-600">
        {c.whatsappLead}{" "}
        <Link
          href="https://wa.me/905551234567"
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
