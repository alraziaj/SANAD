import React from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { sharedStyles, formatCurrency, formatDate } from "./shared-styles";
import type { Invoice, InvoiceItem, Client, CompanySettings } from "@/generated/prisma";

type InvoiceWithRelations = Invoice & {
  client: Client;
  items: InvoiceItem[];
};

type Props = {
  invoice: InvoiceWithRelations;
  settings: CompanySettings | null;
};

export function InvoicePdfTemplate({ invoice, settings }: Props) {
  return (
    <Document>
      <Page size="A4" style={sharedStyles.page}>
        {/* Header */}
        <View style={sharedStyles.header}>
          <View>
            <Text style={sharedStyles.companyName}>
              {settings?.name || "My Company"}
            </Text>
            {settings?.address && (
              <Text style={sharedStyles.companyDetail}>{settings.address}</Text>
            )}
            {settings?.phone && (
              <Text style={sharedStyles.companyDetail}>{settings.phone}</Text>
            )}
            {settings?.email && (
              <Text style={sharedStyles.companyDetail}>{settings.email}</Text>
            )}
            {settings?.taxId && (
              <Text style={sharedStyles.companyDetail}>Tax ID: {settings.taxId}</Text>
            )}
          </View>
          <View>
            <Text style={sharedStyles.title}>INVOICE</Text>
          </View>
        </View>

        {/* Invoice Info */}
        <View style={sharedStyles.infoRow}>
          <View style={sharedStyles.infoBlock}>
            <Text style={sharedStyles.infoLabel}>Bill To</Text>
            <Text style={sharedStyles.infoValue}>{invoice.client.name}</Text>
            {invoice.client.company && (
              <Text style={sharedStyles.infoValue}>{invoice.client.company}</Text>
            )}
            {invoice.client.address && (
              <Text style={sharedStyles.infoValue}>{invoice.client.address}</Text>
            )}
            {invoice.client.city && (
              <Text style={sharedStyles.infoValue}>
                {invoice.client.city}
                {invoice.client.country ? `, ${invoice.client.country}` : ""}
              </Text>
            )}
            {invoice.client.email && (
              <Text style={sharedStyles.infoValue}>{invoice.client.email}</Text>
            )}
            {invoice.client.taxId && (
              <Text style={sharedStyles.infoValue}>Tax ID: {invoice.client.taxId}</Text>
            )}
          </View>
          <View style={sharedStyles.infoBlock}>
            <Text style={sharedStyles.infoLabel}>Invoice Details</Text>
            <Text style={sharedStyles.infoValue}>
              Invoice #: {invoice.invoiceNumber}
            </Text>
            <Text style={sharedStyles.infoValue}>
              Issue Date: {formatDate(invoice.issueDate)}
            </Text>
            <Text style={sharedStyles.infoValue}>
              Due Date: {formatDate(invoice.dueDate)}
            </Text>
            <Text style={sharedStyles.infoValue}>Status: {invoice.status}</Text>
            {(invoice.fromCountry || invoice.toCountry) && (
              <>
                <Text style={[sharedStyles.infoLabel, { marginTop: 6 }]}>Route</Text>
                <Text style={sharedStyles.infoValue}>
                  From: {invoice.fromCity || "—"}, {invoice.fromCountry || "—"}
                </Text>
                <Text style={sharedStyles.infoValue}>
                  To: {invoice.toCity || "—"}, {invoice.toCountry || "—"}
                </Text>
              </>
            )}
          </View>
        </View>

        {/* Items Table */}
        <View style={sharedStyles.table}>
          <View style={sharedStyles.tableHeader}>
            <Text style={sharedStyles.colDescription}>Description</Text>
            <Text style={sharedStyles.colQty}>Qty</Text>
            <Text style={sharedStyles.colPrice}>Unit Price</Text>
            <Text style={sharedStyles.colTotal}>Total</Text>
          </View>
          {invoice.items.map((item, index) => (
            <View
              key={item.id}
              style={[
                sharedStyles.tableRow,
                index % 2 === 1 ? sharedStyles.tableRowAlt : {},
              ]}
            >
              <Text style={sharedStyles.colDescription}>{item.description}</Text>
              <Text style={sharedStyles.colQty}>{item.quantity}</Text>
              <Text style={sharedStyles.colPrice}>
                {formatCurrency(item.unitPrice, invoice.currency)}
              </Text>
              <Text style={sharedStyles.colTotal}>
                {formatCurrency(item.total, invoice.currency)}
              </Text>
            </View>
          ))}
        </View>

        {/* Totals */}
        <View style={sharedStyles.totalsSection}>
          <View style={sharedStyles.totalRow}>
            <Text style={sharedStyles.totalLabel}>Subtotal:</Text>
            <Text style={sharedStyles.totalValue}>
              {formatCurrency(invoice.subtotal, invoice.currency)}
            </Text>
          </View>
          {invoice.taxRate > 0 && (
            <>
              <View style={sharedStyles.totalRow}>
                <Text style={sharedStyles.totalLabel}>
                  Tax ({invoice.taxRate}%):
                </Text>
                <Text style={sharedStyles.totalValue}>
                  {formatCurrency(invoice.taxAmount, invoice.currency)}
                </Text>
              </View>
            </>
          )}
          <View style={sharedStyles.totalRow}>
            <Text style={[sharedStyles.totalLabel, sharedStyles.totalFinal]}>
              Total:
            </Text>
            <Text style={[sharedStyles.totalValue, sharedStyles.totalFinal]}>
              {formatCurrency(invoice.total, invoice.currency)}
            </Text>
          </View>
          {invoice.amountPaid > 0 && (
            <>
              <View style={sharedStyles.totalRow}>
                <Text style={sharedStyles.totalLabel}>Amount Paid:</Text>
                <Text style={sharedStyles.totalValue}>
                  {formatCurrency(invoice.amountPaid, invoice.currency)}
                </Text>
              </View>
              <View style={sharedStyles.totalRow}>
                <Text style={sharedStyles.totalLabel}>Balance Due:</Text>
                <Text style={sharedStyles.totalValue}>
                  {formatCurrency(
                    invoice.total - invoice.amountPaid,
                    invoice.currency
                  )}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* Bank Details */}
        {settings?.bankDetails && (
          <View style={sharedStyles.notes}>
            <Text style={sharedStyles.notesTitle}>Payment Information</Text>
            <Text style={sharedStyles.notesText}>{settings.bankDetails}</Text>
          </View>
        )}

        {/* Notes */}
        {invoice.notes && (
          <View style={sharedStyles.notes}>
            <Text style={sharedStyles.notesTitle}>Notes</Text>
            <Text style={sharedStyles.notesText}>{invoice.notes}</Text>
          </View>
        )}

        {/* Footer */}
        <Text style={sharedStyles.footer}>Thank you for your business!</Text>
      </Page>
    </Document>
  );
}
