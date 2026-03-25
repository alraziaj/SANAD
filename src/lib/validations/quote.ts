import { z } from "zod";

export const quoteItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "Description is required"),
  quantity: z.number().positive("Quantity must be greater than 0"),
  unitPrice: z.number().min(0, "Unit price must be 0 or more"),
  total: z.number().min(0),
  sortOrder: z.number().int().default(0),
});

export const quoteSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  validUntil: z.string().or(z.date()).transform((val) => new Date(val)),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)).optional(),
  currency: z.string().default("USD"),
  taxRate: z.number().min(0).max(100).default(0),
  notes: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
  items: z.array(quoteItemSchema).min(1, "At least one item is required"),
});

export type QuoteFormData = z.infer<typeof quoteSchema>;
export type QuoteItemFormData = z.infer<typeof quoteItemSchema>;
