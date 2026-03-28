import React from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { sharedStyles, formatCurrency, formatDate } from "./shared-styles";
import type { Quote, QuoteItem, Client, CompanySettings } from "@/generated/prisma";

type QuoteWithRelations = Quote & {
  client: Client;
  items: QuoteItem[];
};

type Props = {
  quote: QuoteWithRelations;
  settings: CompanySettings | null;
};

export function QuotePdfTemplate({ quote, settings }: Props) {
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
            <Text style={sharedStyles.title}>QUOTATION</Text>
          </View>
        </View>

        {/* Quote Info */}
        <View style={sharedStyles.infoRow}>
          <View style={sharedStyles.infoBlock}>
            <Text style={sharedStyles.infoLabel}>Prepared For</Text>
            <Text style={sharedStyles.infoValue}>{quote.client.name}</Text>
            {quote.client.company && (
              <Text style={sharedStyles.infoValue}>{quote.client.company}</Text>
            )}
            {quote.client.address && (
              <Text style={sharedStyles.infoValue}>{quote.client.address}</Text>
            )}
            {quote.client.city && (
              <Text style={sharedStyles.infoValue}>
                {quote.client.city}
                {quote.client.country ? `, ${quote.client.country}` : ""}
              </Text>
            )}
            {quote.client.email && (
              <Text style={sharedStyles.infoValue}>{quote.client.email}</Text>
            )}
          </View>
          <View style={sharedStyles.infoBlock}>
            <Text style={sharedStyles.infoLabel}>Quote Details</Text>
            <Text style={sharedStyles.infoValue}>
              Quote #: {quote.quoteNumber}
            </Text>
            <Text style={sharedStyles.infoValue}>
              Issue Date: {formatDate(quote.issueDate)}
            </Text>
            <Text style={sharedStyles.infoValue}>
              Valid Until: {formatDate(quote.validUntil)}
            </Text>
            {(quote.fromCountry || quote.toCountry) && (
              <>
                <Text style={[sharedStyles.infoLabel, { marginTop: 6 }]}>Route</Text>
                <Text style={sharedStyles.infoValue}>
                  From: {quote.fromCity || "—"}, {quote.fromCountry || "—"}
                </Text>
                <Text style={sharedStyles.infoValue}>
                  To: {quote.toCity || "—"}, {quote.toCountry || "—"}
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
          {quote.items.map((item, index) => (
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
                {formatCurrency(item.unitPrice, quote.currency)}
              </Text>
              <Text style={sharedStyles.colTotal}>
                {formatCurrency(item.total, quote.currency)}
              </Text>
            </View>
          ))}
        </View>

        {/* Totals */}
        <View style={sharedStyles.totalsSection}>
          <View style={sharedStyles.totalRow}>
            <Text style={sharedStyles.totalLabel}>Subtotal:</Text>
            <Text style={sharedStyles.totalValue}>
              {formatCurrency(quote.subtotal, quote.currency)}
            </Text>
          </View>
          {quote.taxRate > 0 && (
            <View style={sharedStyles.totalRow}>
              <Text style={sharedStyles.totalLabel}>
                Tax ({quote.taxRate}%):
              </Text>
              <Text style={sharedStyles.totalValue}>
                {formatCurrency(quote.taxAmount, quote.currency)}
              </Text>
            </View>
          )}
          <View style={sharedStyles.totalRow}>
            <Text style={[sharedStyles.totalLabel, sharedStyles.totalFinal]}>
              Total:
            </Text>
            <Text style={[sharedStyles.totalValue, sharedStyles.totalFinal]}>
              {formatCurrency(quote.total, quote.currency)}
            </Text>
          </View>
        </View>

        {/* Terms */}
        {quote.terms && (
          <View style={sharedStyles.notes}>
            <Text style={sharedStyles.notesTitle}>Terms & Conditions</Text>
            <Text style={sharedStyles.notesText}>{quote.terms}</Text>
          </View>
        )}

        {/* Notes */}
        {quote.notes && (
          <View style={sharedStyles.notes}>
            <Text style={sharedStyles.notesTitle}>Notes</Text>
            <Text style={sharedStyles.notesText}>{quote.notes}</Text>
          </View>
        )}

        {/* Footer */}
        <Text style={sharedStyles.footer}>
          This quotation is valid until {formatDate(quote.validUntil)}
        </Text>
      </Page>
    </Document>
  );
}
