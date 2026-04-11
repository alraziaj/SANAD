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

export const updateShipmentTripStatusSchema = z
  .object({
    tripId: z.string().min(1),
    status: z.enum(["SCHEDULED", "ARRIVED", "CANCELLED", "POSTPONED"]),
    /** مطلوب عند status=POSTPONED — التاريخ الجديد للرحلة (الوصول) */
    newTripDate: z
      .union([z.string(), z.date()])
      .optional()
      .transform((v) =>
        v === undefined ? undefined : v instanceof Date ? v : new Date(v as string),
      ),
  })
  .superRefine((val, ctx) => {
    if (val.status === "POSTPONED") {
      const d = val.newTripDate;
      if (!d || Number.isNaN(d.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "حدد تاريخ الوصول الجديد للتأجيل.",
          path: ["newTripDate"],
        });
      }
    }
  });

export const assignInvoiceTripSchema = z.object({
  invoiceId: z.string().min(1),
  tripId: z.string().nullable(),
});

/** تعديل مسار الشحن على الفاتورة من صفحة اللوجستيات (بدون إعادة إرسال نموذج الفاتورة الكامل). */
export const updateInvoiceLogisticsRouteSchema = z.object({
  invoiceId: z.string().min(1),
  fromCountry: z.string().min(1, "دولة المنطلق مطلوبة"),
  fromCity: z.string().transform((s) => s.trim()),
  toCountry: z.string().min(1, "دولة الوجهة مطلوبة"),
  toCity: z.string().transform((s) => s.trim()),
});

/** رحلة مواصلة: إنشاء رحلة جديدة من موضع البضاعة الحالي وتحديث مسار الفاتورة وتعيينها. */
export const continueInvoiceShipmentSchema = z
  .object({ invoiceId: z.string().min(1) })
  .and(shipmentTripSchema);
