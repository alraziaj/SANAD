import { z } from "zod";

export const vehicleSchema = z.object({
  driverName: z.string().min(1, "اسم السائق مطلوب"),
  vehicleType: z.string().min(1, "نوع المركبة مطلوب"),
  phone: z.string().min(1, "رقم الهاتف مطلوب"),
  plate: z.string().min(1, "لوحة المركبة مطلوبة"),
  countries: z.array(z.string().min(1)).min(1, "اختر دولة واحدة على الأقل من القائمة المعتمدة"),
});

export type VehicleFormData = z.infer<typeof vehicleSchema>;
