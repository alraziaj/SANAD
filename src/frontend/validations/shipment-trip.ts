import { z } from "zod";

export const shipmentTripSchema = z.object({
  fromCountry: z.string().min(1, "دولة المنطلق مطلوبة"),
  fromCity: z.string().transform((s) => s.trim()),
  toCountry: z.string().min(1, "دولة الوجهة مطلوبة"),
  toCity: z.string().transform((s) => s.trim()),
  tripDate: z.union([z.string(), z.date()]).transform((v) => (v instanceof Date ? v : new Date(v))),
  vehicleId: z.string().min(1, "اختر المركبة / الناقل"),
  notes: z.string().optional().nullable(),
});

export type ShipmentTripFormData = z.infer<typeof shipmentTripSchema>;

export const assignShipmentTripSchema = z.object({
  shipmentId: z.string().min(1),
  tripId: z.string().nullable(),
});

export const assignInvoiceTripSchema = z.object({
  invoiceId: z.string().min(1),
  tripId: z.string().nullable(),
});
