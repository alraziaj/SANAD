import { z } from "zod";
import { ShipmentStatus } from "@/generated/prisma";

export const shipmentSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  origin: z.string().min(1, "Origin is required"),
  destination: z.string().min(1, "Destination is required"),
  carrier: z.string().optional().nullable(),
  trackingNumber: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  weight: z.number().positive().optional().nullable(),
  estimatedDelivery: z.string().or(z.date()).transform((val) => new Date(val)).optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const statusUpdateSchema = z.object({
  status: z.nativeEnum(ShipmentStatus),
  location: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export type ShipmentFormData = z.infer<typeof shipmentSchema>;
export type StatusUpdateFormData = z.infer<typeof statusUpdateSchema>;
