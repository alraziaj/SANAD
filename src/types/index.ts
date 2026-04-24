export type {
  User,
  Session,
  Account,
  Verification,
  Client,
  Invoice,
  InvoiceItem,
  Quote,
  QuoteItem,
  Shipment,
  ShipmentStatusHistory,
  CompanySettings,
  UserRole,
  InvoiceStatus,
  QuoteStatus,
  ShipmentStatus,
} from "@/generated/prisma";

export type { ClientFormData } from "@/frontend/validations/client";
export type { InvoiceFormData, InvoiceItemFormData } from "@/frontend/validations/invoice";
export type { QuoteFormData, QuoteItemFormData } from "@/frontend/validations/quote";
export type { PurchaseFormData, PurchaseItemFormData } from "@/frontend/validations/purchase";
export type { ShipmentFormData, StatusUpdateFormData } from "@/frontend/validations/shipment";
export type { SettingsFormData } from "@/frontend/validations/settings";

// API response types
export type ApiResponse<T = unknown> = {
  success: true;
  data: T;
} | {
  success: false;
  error: string;
};

export type PaginatedResponse<T> = {
  data: T[];
  total: number;
  pages: number;
  page: number;
};

// Dashboard types
export type DashboardStats = {
  shipmentsInTransit: number;
  shipmentsSentThisMonth: number;
  outstandingAmount: number;
  overdueCount: number;
  overdueAmount: number;
  revenueThisMonth: number;
  totalClients: number;
};

export type RecentActivityItem = {
  type: "invoice" | "quote" | "shipment";
  id: string;
  number: string;
  clientName: string;
  status: string;
  createdAt: Date;
};

export type ChartDataPoint = {
  month: string;
  revenue?: number;
  count?: number;
};

// Invoice with relations
export type InvoiceWithRelations = Invoice & {
  client: Client;
  items: InvoiceItem[];
};

// Quote with relations
export type QuoteWithRelations = Quote & {
  client: Client;
  items: QuoteItem[];
};

// Shipment with relations
export type ShipmentWithRelations = Shipment & {
  client: Client;
  statusHistory: ShipmentStatusHistory[];
};

// Import the base types for the composite types above
import type { Invoice, Client, InvoiceItem, Quote, QuoteItem, Shipment, ShipmentStatusHistory } from "@/generated/prisma";
