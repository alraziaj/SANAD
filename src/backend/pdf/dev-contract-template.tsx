import React from "react";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { PDF_FONT_FAMILY } from "./shared-styles";

/* Arabic cooperation contract between Muhannad Badr and Ahmed Jamal for
 * tamayozline.com. Static content (no DB lookups) — generated server-side
 * via @react-pdf/renderer using the bundled Tajawal Arabic font. */

type ContractItem = {
  desc: string;
  period: "شهري" | "سنوي" | "مرة واحدة";
  was?: string;
  total: string;
  note?: string;
};

const ITEMS: ContractItem[] = [
  { desc: "التخزين السحابي (الصور والملفات)", period: "شهري", total: "2.300" },
  { desc: "استضافة الخادم (Hosting)", period: "شهري", total: "3.400" },
  { desc: "قاعدة البيانات", period: "شهري", total: "3.500" },
  { desc: "عقد صيانة وتطوير", period: "شهري", total: "24.500", note: "*" },
  { desc: "اسم النطاق (tamayozline.com)", period: "سنوي", total: "3.400" },
  { desc: "البريد الإلكتروني (info@tamayozline.com)", period: "سنوي", total: "3.000" },
  { desc: "تصميم الشعار والهوية البصرية", period: "مرة واحدة", was: "18.800", total: "11.900" },
  { desc: "إدارة حسابات وسائل التواصل", period: "شهري", was: "22.600", total: "15.100", note: "*" },
  { desc: "تصميم وبناء الموقع الإلكتروني + الداشبورد", period: "مرة واحدة", was: "129.000", total: "0.000" },
];

const CURRENT_INVOICE_TOTAL = "67.100";
const NEXT_INVOICE_TOTAL = "48.800";
const HOURLY_RATE = "3.900";
const CONTRACT_DATE = "27/04/2026";
const CURRENT_INVOICE_DATE = "27-04-2026";
const NEXT_INVOICE_DATE = "01-06-2026";

const PARTY_FIRST = {
  name: "مهند بدر",
  nameEn: "Muhannad Badr",
  phone: "+966 500802162",
};

const PARTY_SECOND = {
  name: "أحمد جمال",
  nameEn: "Ahmed Jamal",
  phone: "+973 34499104",
  email: "alrazi.ahmedg@gmail.com",
};

const colors = {
  text: "#111827",
  textMuted: "#4b5563",
  border: "#d1d5db",
  borderStrong: "#9ca3af",
  headerBg: "#1e3a8a",
  headerText: "#ffffff",
  rowAlt: "#f9fafb",
  highlight: "#eff6ff",
  accent: "#1d4ed8",
  danger: "#dc2626",
};

const s = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 36,
    paddingHorizontal: 36,
    fontSize: 10,
    fontFamily: PDF_FONT_FAMILY,
    color: colors.text,
    lineHeight: 1.45,
  },
  /* === Title block === */
  titleBlock: {
    borderBottomWidth: 2,
    borderBottomColor: colors.headerBg,
    paddingBottom: 12,
    marginBottom: 16,
    alignItems: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "bold",
    color: colors.headerBg,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 4,
    textAlign: "center",
  },
  date: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 6,
    textAlign: "center",
  },
  /* === Section === */
  section: {
    marginTop: 12,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "bold",
    color: colors.headerBg,
    textAlign: "right",
    marginBottom: 6,
    borderRightWidth: 3,
    borderRightColor: colors.headerBg,
    paddingRight: 6,
  },
  paragraph: {
    fontSize: 10,
    textAlign: "right",
    color: colors.text,
    marginBottom: 4,
  },
  /* === Parties === */
  partyRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    backgroundColor: colors.highlight,
    padding: 8,
    marginBottom: 6,
    borderRadius: 4,
  },
  partyLabel: {
    fontWeight: "bold",
    color: colors.headerBg,
    width: 80,
    textAlign: "right",
  },
  partyName: {
    fontWeight: "bold",
    flexGrow: 1,
    textAlign: "right",
    paddingHorizontal: 8,
  },
  partyContact: {
    fontSize: 9,
    color: colors.textMuted,
    textAlign: "left",
  },
  /* === Table === */
  table: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 4,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row-reverse",
    backgroundColor: colors.headerBg,
    padding: 6,
  },
  tableRow: {
    flexDirection: "row-reverse",
    padding: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  tableRowAlt: {
    backgroundColor: colors.rowAlt,
  },
  colNum: { width: 28, fontSize: 9, textAlign: "center" },
  colDesc: { flexGrow: 1, fontSize: 9, paddingHorizontal: 4, textAlign: "right" },
  colPeriod: { width: 60, fontSize: 9, textAlign: "center" },
  colWas: { width: 65, fontSize: 9, textAlign: "center" },
  colTotal: { width: 70, fontSize: 9, textAlign: "center" },
  headerCell: { color: colors.headerText, fontWeight: "bold" },
  strike: {
    textDecoration: "line-through",
    color: colors.textMuted,
  },
  /* === Totals strip === */
  totalsStrip: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    marginTop: 8,
    padding: 10,
    backgroundColor: colors.highlight,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  totalsBlock: { alignItems: "flex-end" },
  totalsLabel: { fontSize: 9, color: colors.textMuted },
  totalsValue: { fontSize: 12, fontWeight: "bold", color: colors.headerBg },
  /* === Notes / clauses === */
  noteItem: {
    flexDirection: "row-reverse",
    marginBottom: 3,
  },
  noteBullet: {
    width: 14,
    textAlign: "center",
    color: colors.accent,
    fontWeight: "bold",
  },
  noteText: {
    flexGrow: 1,
    textAlign: "right",
    fontSize: 9.5,
  },
  clauseBox: {
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.highlight,
    padding: 10,
    borderRadius: 4,
    marginTop: 4,
  },
  clauseTitle: {
    fontWeight: "bold",
    color: colors.headerBg,
    textAlign: "right",
    marginBottom: 4,
  },
  /* === Signatures === */
  sigBlock: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    marginTop: 30,
  },
  sigColumn: {
    width: "45%",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    alignItems: "center",
  },
  sigPartyLabel: { fontWeight: "bold", color: colors.headerBg },
  sigName: { fontSize: 10, marginTop: 2 },
  sigLine: {
    marginTop: 24,
    width: "80%",
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  sigLineLabel: { fontSize: 9, color: colors.textMuted, marginTop: 4 },
  /* === Footer === */
  footer: {
    position: "absolute",
    bottom: 18,
    left: 36,
    right: 36,
    textAlign: "center",
    fontSize: 8,
    color: colors.textMuted,
  },
});

export function DevContractTemplate(): React.ReactElement {
  return (
    <Document>
      <Page size="A4" style={s.page}>
        {/* Title */}
        <View style={s.titleBlock}>
          <Text style={s.title}>عقد تعاون لتطوير وصيانة موقع إلكتروني</Text>
          <Text style={s.subtitle}>tamayozline.com</Text>
          <Text style={s.date}>التاريخ: {CONTRACT_DATE}</Text>
        </View>

        {/* Parties */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>الأطراف المتعاقدة</Text>
          <View style={s.partyRow}>
            <Text style={s.partyLabel}>الطرف الأول:</Text>
            <Text style={s.partyName}>{PARTY_FIRST.name}</Text>
            <Text style={s.partyContact}>{PARTY_FIRST.phone}</Text>
          </View>
          <View style={s.partyRow}>
            <Text style={s.partyLabel}>الطرف الثاني:</Text>
            <Text style={s.partyName}>{PARTY_SECOND.name}</Text>
            <Text style={s.partyContact}>
              {PARTY_SECOND.phone} | {PARTY_SECOND.email}
            </Text>
          </View>
        </View>

        {/* Project description */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>موضوع العقد</Text>
          <Text style={s.paragraph}>
            اتفق الطرفان على التعاون في تطوير وصيانة الموقع الإلكتروني
            tamayozline.com ولوحة التحكم (الداشبورد) التابعة له، وفقاً للبنود
            المالية والشروط المُدرجة في هذا العقد.
          </Text>
        </View>

        {/* Pricing table */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>البنود المالية</Text>
          <View style={s.table}>
            {/* Header row */}
            <View style={s.tableHeader}>
              <Text style={[s.colNum, s.headerCell]}>الرقم</Text>
              <Text style={[s.colDesc, s.headerCell]}>البيان</Text>
              <Text style={[s.colPeriod, s.headerCell]}>الفترة</Text>
              <Text style={[s.colWas, s.headerCell]}>قبل (دينار)</Text>
              <Text style={[s.colTotal, s.headerCell]}>الإجمالي (دينار)</Text>
            </View>
            {ITEMS.map((item, i) => (
              <View
                key={i}
                style={[s.tableRow, i % 2 === 1 ? s.tableRowAlt : {}]}
              >
                <Text style={s.colNum}>{i + 1}</Text>
                <Text style={s.colDesc}>
                  {item.desc}
                  {item.note ? ` ${item.note}` : ""}
                </Text>
                <Text style={s.colPeriod}>{item.period}</Text>
                <Text style={[s.colWas, item.was ? s.strike : {}]}>
                  {item.was ?? "—"}
                </Text>
                <Text style={s.colTotal}>{item.total}</Text>
              </View>
            ))}
          </View>

          {/* Totals strip */}
          <View style={s.totalsStrip}>
            <View style={s.totalsBlock}>
              <Text style={s.totalsLabel}>الفاتورة الحالية ({CURRENT_INVOICE_DATE})</Text>
              <Text style={s.totalsValue}>{CURRENT_INVOICE_TOTAL} دينار</Text>
            </View>
            <View style={s.totalsBlock}>
              <Text style={s.totalsLabel}>الفاتورة القادمة ({NEXT_INVOICE_DATE})</Text>
              <Text style={s.totalsValue}>{NEXT_INVOICE_TOTAL} دينار</Text>
            </View>
          </View>
        </View>

        {/* Notes (existing notes from original) */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>ملاحظات عامة</Text>
          <View style={s.noteItem}>
            <Text style={s.noteBullet}>1.</Text>
            <Text style={s.noteText}>
              عقد الصيانة والتطوير المُشار إليه (*) يشمل: تحسين الموقع،
              المراجعة، التعديلات، التصليحات، إصلاح الأخطاء، والدعم الفني على
              مدار الساعة (24/7). جميع هذه الأعمال مشمولة بالمبلغ الشهري ولا
              تستوجب أي رسوم إضافية على الإطلاق.
            </Text>
          </View>
          <View style={s.noteItem}>
            <Text style={s.noteBullet}>2.</Text>
            <Text style={s.noteText}>
              لا يشمل عقد الصيانة والتطوير إضافة أي مزايا أو ميزات جديدة على
              الموقع.
            </Text>
          </View>
          <View style={s.noteItem}>
            <Text style={s.noteBullet}>3.</Text>
            <Text style={s.noteText}>
              يتم احتساب {HOURLY_RATE} دينار عن كل ساعة عمل لإضافة أي مزايا أو
              ميزات أخرى للموقع خارج نطاق عقد الصيانة.
            </Text>
          </View>
          <View style={s.noteItem}>
            <Text style={s.noteBullet}>4.</Text>
            <Text style={s.noteText}>
              إدارة حسابات وسائل التواصل المُشار إليها (*) تشمل: انستقرام،
              تيك توك، فيسبوك — عقد ثلاثة أشهر بمنشور أسبوعي على كل منصة.
            </Text>
          </View>
        </View>

        {/* New clauses (user-requested) */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>شروط تطوير الميزات الجديدة بين الطرفين</Text>
          <View style={s.clauseBox}>
            <Text style={s.clauseTitle}>أولاً: استحقاق الميزة الجديدة</Text>
            <Text style={s.paragraph}>
              في حال قام أحد الطرفين بتطوير ميزة جديدة بشكل منفرد ودون مشاركة
              الطرف الآخر في العمل التقني الفعلي، فإن الطرف المُطوِّر يحصل على
              كامل المبلغ المستحق عن تلك الميزة دون أي اقتطاع للطرف الآخر.
            </Text>
            <Text style={s.clauseTitle}>ثانياً: التسعير المسبق</Text>
            <Text style={s.paragraph}>
              يُتفق على قيمة كل ميزة جديدة بشكل مكتوب (عبر البريد الإلكتروني أو
              رسالة موثقة) قبل البدء بتطويرها، استناداً إلى تقدير ساعات العمل
              بسعر {HOURLY_RATE} دينار للساعة أو سعر مقطوع متفق عليه.
            </Text>
            <Text style={s.clauseTitle}>ثالثاً: المشاركة في التطوير</Text>
            <Text style={s.paragraph}>
              في حال قدّم أحد الطرفين أي مساعدة في تطوير الميزة الجديدة
              (مهما كانت نسبة المساهمة)، يُقسَّم المبلغ المستحق عن تلك الميزة
              بين الطرفين بالتساوي مناصفةً (50% لكل طرف)، اعترافاً بقيمة
              المساعدة والمراجعة والتعاون المتبادل.
            </Text>
            <Text style={s.clauseTitle}>رابعاً: حرية استخدام الميزات</Text>
            <Text style={s.paragraph}>
              يحق لكل من الطرفين استخدام أي ميزة طوّرها أو شارك في تطويرها ضمن
              هذا المشروع (tamayozline.com) في أي مشاريع أخرى أو منتجات
              مستقلة، دون أي قيد أو الحاجة إلى إذن مسبق من الطرف الآخر.
            </Text>
            <Text style={s.clauseTitle}>خامساً: تقسيم عقد الصيانة والتطوير</Text>
            <Text style={s.paragraph}>
              يُقسَّم المبلغ المستحق من عقد الصيانة والتطوير الشهري بين الطرفين
              مناصفةً (50% لكل طرف)، وذلك مقابل المشاركة المتساوية في أعمال
              الدعم الفني وإصلاح الأخطاء وتحسين أداء الموقع.
            </Text>
            <Text style={s.clauseTitle}>سادساً: استرداد المصروفات الشخصية</Text>
            <Text style={s.paragraph}>
              أي مبالغ ينفقها أحد الطرفين من ماله الخاص لأغراض المشروع (كتجديد
              النطاق، أو الاستضافة، أو الخدمات الخارجية، أو أي مصاريف تشغيلية
              أخرى) تُحتسب لصالحه وتُسترد له بالكامل من إيرادات المشروع قبل
              توزيع أي أرباح بين الطرفين، شريطة الاحتفاظ بالإيصالات أو الإثباتات
              الدالة على الدفع.
            </Text>
            <Text style={s.clauseTitle}>سابعاً: حق الانتساب للمشروع</Text>
            <Text style={s.paragraph}>
              يحق لكلا الطرفين الانتساب إلى المشروع (tamayozline.com) والإشارة
              إليه في سيرتهما المهنية وأعمالهما السابقة (Portfolio) ومنصاتهما
              المهنية مثل LinkedIn وGitHub وغيرها، باعتبارهما شريكين في تطويره
              وصيانته دون الحاجة إلى إذن مسبق من الطرف الآخر.
            </Text>
          </View>
        </View>

        {/* Signatures */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>التوقيعات</Text>
          <Text style={s.paragraph}>
            بالتوقيع أدناه، يُقرّ الطرفان بقراءة جميع البنود والموافقة عليها،
            ويصبح هذا العقد ساري المفعول من تاريخ {CONTRACT_DATE}.
          </Text>
          <View style={s.sigBlock}>
            <View style={s.sigColumn}>
              <Text style={s.sigPartyLabel}>الطرف الأول</Text>
              <Text style={s.sigName}>{PARTY_FIRST.name}</Text>
              <View style={s.sigLine} />
              <Text style={s.sigLineLabel}>التوقيع والتاريخ</Text>
            </View>
            <View style={s.sigColumn}>
              <Text style={s.sigPartyLabel}>الطرف الثاني</Text>
              <Text style={s.sigName}>{PARTY_SECOND.name}</Text>
              <View style={s.sigLine} />
              <Text style={s.sigLineLabel}>التوقيع والتاريخ</Text>
            </View>
          </View>
        </View>

        {/* Footer */}
        <Text style={s.footer}>
          {PARTY_FIRST.name} — {PARTY_FIRST.phone}  |  {PARTY_SECOND.name} — {PARTY_SECOND.phone}
        </Text>
      </Page>
    </Document>
  );
}
