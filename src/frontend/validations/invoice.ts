import { z } from "zod";

export const invoiceItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "Description is required"),
  quantity: z.number().positive("Quantity must be greater than 0"),
  unitPrice: z.number().min(0, "Unit price must be 0 or more"),
  total: z.number().min(0),
  sortOrder: z.number().int().default(0),
});

export const invoiceSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  dueDate: z.string().or(z.date()).transform((val) => new Date(val)),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)).optional(),
  currency: z.string().default("USD"),
  taxRate: z.number().min(0).max(100).default(0),
  notes: z.string().optional().nullable(),
  fromCountry: z.string().default(""),
  fromCity: z.string().default(""),
  toCountry: z.string().default(""),
  toCity: z.string().default(""),
  items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
});

export type InvoiceFormData = z.infer<typeof invoiceSchema>;
export type InvoiceItemFormData = z.infer<typeof invoiceItemSchema>;
