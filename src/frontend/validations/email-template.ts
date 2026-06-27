import { z } from "zod";

/**
 * A bilingual email template. Each language version is optional on its own, but
 * a template must carry at least one usable (subject + body) language pair so it
 * can actually be sent to someone.
 */
export const emailTemplateSchema = z
  .object({
    name: z.string().trim().min(2, "اسم القالب يجب أن يكون حرفين على الأقل").max(120),
    subjectAr: z.string().max(300).default(""),
    subjectEn: z.string().max(300).default(""),
    bodyAr: z.string().max(20000).default(""),
    bodyEn: z.string().max(20000).default(""),
  })
  .refine(
    (d) => (d.subjectAr.trim() && d.bodyAr.trim()) || (d.subjectEn.trim() && d.bodyEn.trim()),
    {
      message: "أضف نسخة عربية أو إنجليزية كاملة (الموضوع + نص الرسالة) على الأقل.",
      path: ["subjectAr"],
    },
  );

export type EmailTemplateFormData = z.infer<typeof emailTemplateSchema>;
