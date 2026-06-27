import { ClientType, ClientLanguage, InternalCompanyEntity } from "@/generated/prisma/enums";
import { z } from "zod";

export const clientSchema = z.object({
  name: z.string().min(2, "الاسم يجب أن يكون حرفين على الأقل"),
  clientType: z.nativeEnum(ClientType).default(ClientType.COMPANY),
  language: z.nativeEnum(ClientLanguage).default(ClientLanguage.AR),
  company: z.string().optional().nullable(),
  email: z.string().email("صيغة البريد غير صالحة").optional().nullable().or(z.literal("")),
  phone: z.string().optional().nullable(),
  whatsapp: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  taxId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  linkedInternalCompany: z.nativeEnum(InternalCompanyEntity).optional().nullable(),
});

export type ClientFormData = z.infer<typeof clientSchema>;
