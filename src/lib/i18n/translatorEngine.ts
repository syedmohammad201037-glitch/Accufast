import type { SupportedLanguage, TranslationResult, GlossaryMatch } from './types';
import { DICTIONARIES } from './dictionaries';
import { SUPPORTED_LANGUAGES } from './countries';

// Comprehensive Multilingual Vocabulary Map for Commerce, Accounting, Invoicing, POS, Navigation, and Everyday Business
export interface VocabularyEntry {
  en: string[];
  ar: string[];
  ur: string[];
  es: string[];
  fr: string[];
  de: string[];
  zh: string[];
  hi: string[];
  category: string;
}

export const VOCABULARY_GLOSSARY: VocabularyEntry[] = [
  // Commercial Invoicing & Billing
  {
    en: ['invoice', 'sales invoice', 'bill of sale', 'invoices'],
    ar: ['فاتورة', 'فاتورة مبيعات', 'فواتير المبيعات', 'فواتير'],
    ur: ['انوائس', 'سیلز انوائس', 'بل', 'انوائسز'],
    es: ['factura', 'factura de venta', 'facturas'],
    fr: ['facture', 'facture de vente', 'factures'],
    de: ['rechnung', 'verkaufsrechnung', 'rechnungen'],
    zh: ['发票', '销售发票'],
    hi: ['चालान', 'बिक्री चालान', 'बिल'],
    category: 'Billing'
  },
  {
    en: ['customer', 'client', 'buyer', 'customers', 'clients'],
    ar: ['عميل', 'زبون', 'مشتري', 'العملاء', 'زبائن'],
    ur: ['گاہک', 'کسٹمر', 'خریدار', 'گاہکوں'],
    es: ['cliente', 'comprador', 'clientes'],
    fr: ['client', 'acheteur', 'clients'],
    de: ['kunde', 'käufer', 'kunden'],
    zh: ['客户', '买家', '客户群'],
    hi: ['ग्राहक', 'क्रेता', 'ग्राहकों'],
    category: 'Contacts'
  },
  {
    en: ['supplier', 'vendor', 'suppliers', 'vendors'],
    ar: ['مورد', 'بائع الجملة', 'الموردين', 'الموردون'],
    ur: ['سپلائر', 'فروخت کنندہ', 'سپلائرز'],
    es: ['proveedor', 'vendedor', 'proveedores'],
    fr: ['fournisseur', 'vendeur', 'fournisseurs'],
    de: ['lieferant', 'anbieter', 'lieferanten'],
    zh: ['供应商', '货源方'],
    hi: ['आपूर्तिकर्ता', 'विक्रेता'],
    category: 'Contacts'
  },
  {
    en: ['total amount', 'grand total', 'total', 'all total'],
    ar: ['المبلغ الإجمالي', 'المجموع الكلي', 'الإجمالي', 'المجموع'],
    ur: ['کل رقم', 'ٹوٹل', 'میزان کل', 'کل'],
    es: ['importe total', 'total general', 'total'],
    fr: ['montant total', 'total général', 'total'],
    de: ['gesamtbetrag', 'endsumme', 'gesamt'],
    zh: ['总金额', '总计', '总额'],
    hi: ['कुल राशि', 'कुल योग', 'कुल'],
    category: 'Accounting'
  },
  {
    en: ['subtotal', 'net amount', 'sub-total'],
    ar: ['المجموع الفرعي', 'المبلغ الصافي', 'الصافي'],
    ur: ['ذیلی ٹوٹل', 'خالص رقم'],
    es: ['subtotal', 'importe neto'],
    fr: ['sous-total', 'montant net'],
    de: ['zwischensumme', 'nettobetrag'],
    zh: ['小计', '净额'],
    hi: ['उप-योग', 'शुद्ध राशि'],
    category: 'Accounting'
  },
  {
    en: ['discount', 'rebate', 'discounts', 'markdown'],
    ar: ['خصم', 'تخفيض', 'تخفيضات', 'خصومات'],
    ur: ['رعایت', 'ڈسکاؤنٹ', 'چھوٹ'],
    es: ['descuento', 'rebaja', 'descuentos'],
    fr: ['remise', 'rabais', 'escompte'],
    de: ['rabatt', 'nachlass', 'rabatte'],
    zh: ['折扣', '优惠', '让利'],
    hi: ['छूट', 'डिस्काउंट', 'कटौती'],
    category: 'POS'
  },
  {
    en: ['tax', 'vat', 'sales tax', 'gst', 'taxes', 'value added tax'],
    ar: ['ضريبة', 'ضريبة القيمة المضافة', 'ضرائب'],
    ur: ['ٹیکس', 'سیلز ٹیکس', 'جی ایس ٹی'],
    es: ['impuesto', 'iva', 'impuestos'],
    fr: ['taxe', 'tva', 'taxes', 'taxe sur la valeur ajoutée'],
    de: ['steuer', 'mehrwertsteuer', 'mwst', 'steuern'],
    zh: ['税费', '增值税', '消费税'],
    hi: ['कर', 'जीएसटी', 'वैट'],
    category: 'Accounting'
  },
  {
    en: ['paid', 'payment received', 'paid in full', 'settled'],
    ar: ['مدفوع', 'تم الدفع بالكامل', 'مستلم', 'خالص'],
    ur: ['ادا شدہ', 'وصول شدہ', 'مکمل ادا', 'بے باق'],
    es: ['pagado', 'pago recibido', 'liquidado'],
    fr: ['payé', 'paiement reçu', 'réglé'],
    de: ['bezahlt', 'zahlung erhalten', 'beglichen'],
    zh: ['已付款', '已结清', '已收款'],
    hi: ['भुगतान किया गया', 'प्राप्त', 'चुकता'],
    category: 'POS'
  },
  {
    en: ['due', 'balance due', 'unpaid', 'pending payment', 'outstanding'],
    ar: ['مستحق', 'غير مدفوع', 'المتبقي', 'مطلوب سداده'],
    ur: ['واجب الادا', 'بقایا رقم', 'غیر ادا شدہ', 'واجب الوصول'],
    es: ['pendiente', 'saldo pendiente', 'no pagado', 'vencido'],
    fr: ['dû', 'solde dû', 'impayé', 'en attente'],
    de: ['fällig', 'offener betrag', 'unbezahlt', 'ausstehend'],
    zh: ['待付款', '欠款', '未结清', '应付余额'],
    hi: ['बकाया', 'अदत्त राशि', 'देय शेष'],
    category: 'POS'
  },
  {
    en: ['cash', 'cash payment', 'petty cash'],
    ar: ['نقد', 'نقداً', 'كاش', 'نقدية الصندوق'],
    ur: ['نقد', 'کیش', 'نقدی'],
    es: ['efectivo', 'pago en efectivo', 'caja chica'],
    fr: ['espèces', 'paiement comptant', 'caisse'],
    de: ['bar', 'barzahlung', 'barkasse'],
    zh: ['现金', '现金支付', '备用金'],
    hi: ['नकद', 'कैश', 'रोकड़'],
    category: 'POS'
  },
  {
    en: ['credit card', 'debit card', 'card payment', 'card'],
    ar: ['بطاقة ائتمان', 'بطاقة مدى', 'دفع إلكتروني', 'بطاقة'],
    ur: ['کریڈٹ کارڈ', 'ڈیبٹ کارڈ', 'کارڈ ادائیگی', 'کارڈ'],
    es: ['tarjeta de crédito', 'tarjeta de débito', 'tarjeta'],
    fr: ['carte bancaire', 'carte de crédit', 'carte'],
    de: ['kreditkarte', 'kartenzahlung', 'karte'],
    zh: ['信用卡', '银行卡支付', '刷卡'],
    hi: ['क्रेडिट कार्ड', 'डेबिट कार्ड', 'कार्ड'],
    category: 'POS'
  },
  {
    en: ['bank transfer', 'wire transfer', 'online transfer'],
    ar: ['تحويل بنكي', 'حوالة مصرفية', 'تحويل إلكتروني'],
    ur: ['بینک ٹرانسفر', 'بینک وائر', 'آن لائن منتقلی'],
    es: ['transferencia bancaria', 'giro bancario'],
    fr: ['virement bancaire', 'virement'],
    de: ['banküberweisung', 'überweisung'],
    zh: ['银行转账', '电汇'],
    hi: ['बैंक ट्रांसफर', 'ऑनलाइन अंतरण'],
    category: 'POS'
  },
  {
    en: ['change', 'change return', 'balance return'],
    ar: ['المتبقي', 'الصرف المسترد', 'باقي الحساب'],
    ur: ['بقایا واپسی', 'کھلا واپس', 'واپسی رقم'],
    es: ['cambio', 'vuelto', 'cambio devuelto'],
    fr: ['monnaie rendue', 'monnaie', 'restitué'],
    de: ['rückgeld', 'wechselgeld', 'herausgabe'],
    zh: ['找零', '找回现金'],
    hi: ['खुले पैसे', 'वापसी शेष'],
    category: 'POS'
  },
  {
    en: ['inventory', 'stock', 'warehouse stock', 'products'],
    ar: ['المخزون', 'بضاعة المستودع', 'المنتجات', 'الأصناف'],
    ur: ['انوینٹری', 'اسٹاک', 'گودام اسٹاک', 'مصنوعات'],
    es: ['inventario', 'stock', 'existencias', 'productos'],
    fr: ['inventaire', 'stock', 'marchandises', 'produits'],
    de: ['inventar', 'lagerbestand', 'warenbestand', 'produkte'],
    zh: ['库存', '存货', '商品管理'],
    hi: ['इन्वेंट्री', 'स्टॉक', 'उत्पाद'],
    category: 'Inventory'
  },
  {
    en: ['warehouse', 'storage', 'depot', 'warehouses'],
    ar: ['مستودع', 'مخزن', 'المستودعات'],
    ur: ['گودام', 'اسٹوریج', 'گوداموں'],
    es: ['almacén', 'depósito', 'bodega'],
    fr: ['entrepôt', 'dépôt', 'stockage'],
    de: ['lager', 'warenlager', 'speicher'],
    zh: ['仓库', '库房', '仓储'],
    hi: ['गोदाम', 'भंडारण'],
    category: 'Inventory'
  },
  {
    en: ['purchase order', 'order', 'orders', 'po'],
    ar: ['أمر شراء', 'طلب شراء', 'أوامر الشراء'],
    ur: ['خریداری آرڈر', 'آرڈر', 'پی او'],
    es: ['orden de compra', 'pedido', 'pedidos'],
    fr: ['bon de commande', 'commande', 'commandes'],
    de: ['einkaufsauftrag', 'bestellung', 'bestellungen'],
    zh: ['采购订单', '订购单'],
    hi: ['खरीद आदेश', 'ऑर्डर'],
    category: 'Purchases'
  },
  {
    en: ['bill', 'bills', 'vendor bill', 'purchase bill'],
    ar: ['فاتورة شراء', 'فواتير الشراء', 'فواتير الموردين'],
    ur: ['خریداری بل', 'سپلائر بل', 'بلز'],
    es: ['factura de compra', 'facturas de proveedor'],
    fr: ['facture d\'achat', 'factures fournisseurs'],
    de: ['eingangsrechnung', 'lieferantenrechnung'],
    zh: ['采购账单', '供应商账单'],
    hi: ['खरीद बिल', 'आपूर्तिकर्ता बिल'],
    category: 'Purchases'
  },
  {
    en: ['payment', 'disbursement', 'payments', 'payout'],
    ar: ['دفعة', 'صرف مالي', 'سند صرف', 'مدفوعات'],
    ur: ['ادائیگی', 'واؤچر ادائیگی', 'ادائیگیاں'],
    es: ['pago', 'desembolso', 'pagos'],
    fr: ['paiement', 'décaissement', 'paiements'],
    de: ['zahlung', 'auszahlung', 'zahlungen'],
    zh: ['付款', '支出款项', '结算'],
    hi: ['भुगतान', 'अदायगी'],
    category: 'Accounting'
  },
  {
    en: ['receipt', 'money receipt', 'voucher', 'receipts'],
    ar: ['إيصال', 'سند قبض', 'وصل استلام', 'سندات القبض'],
    ur: ['رسید', 'وصولی واؤچر', 'رسیدیں'],
    es: ['recibo', 'comprobante de cobro', 'recibos'],
    fr: ['reçu', 'quittance', 'pièce justificative'],
    de: ['quittung', 'beleg', 'einnahmebeleg'],
    zh: ['收据', '收款凭单', '收款单'],
    hi: ['रसीद', 'प्राप्ति पत्र'],
    category: 'Accounting'
  },
  {
    en: ['journal', 'journal entry', 'journal entries'],
    ar: ['دفتر اليومية', 'قيد يومية', 'قيود اليومية'],
    ur: ['روزنامچہ', 'جرنل اندراج', 'جرنل انٹریز'],
    es: ['libro diario', 'asiento contable', 'asientos'],
    fr: ['journal général', 'écriture de journal'],
    de: ['buchungsjournal', 'journalbuchung'],
    zh: ['日记账', '会计分录'],
    hi: ['जर्नल', 'जर्नल प्रविष्टि'],
    category: 'Accounting'
  },
  {
    en: ['ledger', 'general ledger', 'gl'],
    ar: ['دفتر الأستاذ', 'الأستاذ العام'],
    ur: ['کھاتا بہی', 'جنرل لیجر'],
    es: ['libro mayor', 'mayor general'],
    fr: ['grand livre', 'grand livre général'],
    de: ['hauptbuch', 'sachkonto'],
    zh: ['总账', '分类账'],
    hi: ['खाताबही', 'लेज़र'],
    category: 'Accounting'
  },
  {
    en: ['debit', 'dr'],
    ar: ['مدين'],
    ur: ['ڈیبٹ (نام)'],
    es: ['débito', 'debe'],
    fr: ['débit'],
    de: ['soll'],
    zh: ['借方'],
    hi: ['नामे (डेबिट)'],
    category: 'Accounting'
  },
  {
    en: ['credit', 'cr'],
    ar: ['دائن'],
    ur: ['کریڈٹ (جمع)'],
    es: ['crédito', 'haber'],
    fr: ['crédit'],
    de: ['haben'],
    zh: ['贷方'],
    hi: ['जमा (क्रेडिट)'],
    category: 'Accounting'
  },
  {
    en: ['balance', 'account balance', 'remaining balance'],
    ar: ['الرصيد', 'رصيد الحساب', 'الرصيد المتبقي'],
    ur: ['بیلنس', 'کھاتے کا بقایا', 'باقی رقم'],
    es: ['saldo', 'saldo de cuenta'],
    fr: ['solde', 'solde du compte'],
    de: ['saldo', 'kontostand'],
    zh: ['余额', '账户余额'],
    hi: ['शेष राशि', 'खाता शेष'],
    category: 'Accounting'
  },
  {
    en: ['asset', 'assets', 'fixed assets'],
    ar: ['أصل', 'الأصول', 'الأصول الثابتة'],
    ur: ['اثاثہ', 'اثاثے', 'مستقل اثاثے'],
    es: ['activo', 'activos', 'activos fijos'],
    fr: ['actif', 'actifs', 'immobilisations'],
    de: ['anlagegut', 'aktiva', 'anlagevermögen'],
    zh: ['资产', '固定资产'],
    hi: ['संपत्ति', 'स्थिर संपत्ति'],
    category: 'Accounting'
  },
  {
    en: ['equity', 'capital', 'owner equity'],
    ar: ['حقوق الملكية', 'رأس المال', 'حقوق المالك'],
    ur: ['سرمایہ', 'مالکانہ حقوق', 'اونر ایکویٹی'],
    es: ['patrimonio', 'capital', 'patrimonio neto'],
    fr: ['capitaux propres', 'capital'],
    de: ['eigenkapital', 'stammkapital'],
    zh: ['所有者权益', '资本金'],
    hi: ['पूंजी', 'स्वामित्व पूंजी'],
    category: 'Accounting'
  },
  {
    en: ['revenue', 'sales revenue', 'income'],
    ar: ['الإيرادات', 'إيرادات المبيعات', 'الدخل'],
    ur: ['آمدنی', 'سیلز آمدن', 'ریونیو'],
    es: ['ingresos', 'ingresos por ventas'],
    fr: ['chiffre d\'affaires', 'produits'],
    de: ['umsatzerlöse', 'einnahmen'],
    zh: ['营业收入', '销售额'],
    hi: ['राजस्व', 'आय'],
    category: 'Accounting'
  },
  {
    en: ['profit', 'net profit', 'gross profit'],
    ar: ['الربح', 'صافي الربح', 'إجمالي الربح'],
    ur: ['منافع', 'خالص منافع', 'مجموعی منافع'],
    es: ['beneficio', 'beneficio neto', 'ganancia bruta'],
    fr: ['bénéfice', 'bénéfice net', 'marge brute'],
    de: ['gewinn', 'reingewinn', 'rohgewinn'],
    zh: ['利润', '净利润', '毛利润'],
    hi: ['लाभ', 'शुद्ध लाभ', 'सकल लाभ'],
    category: 'Accounting'
  },
  {
    en: ['report', 'reports', 'financial statement'],
    ar: ['تقرير', 'تقارير', 'القوائم المالية'],
    ur: ['رپورٹ', 'رپورٹس', 'مالی گوشوارے'],
    es: ['informe', 'informes', 'estados financieros'],
    fr: ['rapport', 'rapports', 'états financiers'],
    de: ['bericht', 'berichte', 'finanzberichte'],
    zh: ['报表', '财务报告'],
    hi: ['रिपोर्ट', 'वित्तीय विवरण'],
    category: 'Reporting'
  },
  {
    en: ['quantity', 'qty', 'units', 'count'],
    ar: ['الكمية', 'العدد', 'الوحدات'],
    ur: ['تعداد', 'مقدار', 'یونٹس'],
    es: ['cantidad', 'unidades', 'cant.'],
    fr: ['quantité', 'unités', 'qté'],
    de: ['menge', 'stückzahl', 'einheiten'],
    zh: ['数量', '件数', '单位'],
    hi: ['मात्रा', 'संख्या', 'इकाइयां'],
    category: 'Common'
  },
  {
    en: ['price', 'unit price', 'rate', 'cost'],
    ar: ['السعر', 'سعر الوحدة', 'المعدل', 'التكلفة'],
    ur: ['قیمت', 'فی یونٹ قیمت', 'شرح', 'لاگت'],
    es: ['precio', 'precio unitario', 'costo'],
    fr: ['prix', 'prix unitaire', 'coût'],
    de: ['preis', 'einzelpreis', 'kosten'],
    zh: ['单价', '价格', '成本'],
    hi: ['कीमत', 'मूल्य', 'दर'],
    category: 'Common'
  },
  {
    en: ['date', 'invoice date', 'due date', 'today'],
    ar: ['التاريخ', 'تاريخ الفاتورة', 'تاريخ الاستحقاق', 'اليوم'],
    ur: ['تاریخ', 'بل کی تاریخ', 'آخری تاریخ', 'آج'],
    es: ['fecha', 'fecha de factura', 'fecha de vencimiento', 'hoy'],
    fr: ['date', 'date de facture', 'date d\'échéance', 'aujourd\'hui'],
    de: ['datum', 'rechnungsdatum', 'fälligkeitsdatum', 'heute'],
    zh: ['日期', '开票日期', '到期日', '今日'],
    hi: ['तारीख', 'दिनांक', 'अंतिम तिथि', 'आज'],
    category: 'Common'
  },
  {
    en: ['status', 'active', 'inactive', 'pending', 'approved', 'rejected'],
    ar: ['الحالة', 'نشط', 'غير نشط', 'قيد الانتظار', 'معتمد', 'مرفوض'],
    ur: ['حیثیت', 'فعال', 'غیر فعال', 'زیر التوا', 'منظور شدہ', 'مسترد'],
    es: ['estado', 'activo', 'inactivo', 'pendiente', 'aprobado', 'rechazado'],
    fr: ['statut', 'actif', 'inactif', 'en attente', 'approuvé', 'rejeté'],
    de: ['status', 'aktiv', 'inaktiv', 'ausstehend', 'genehmigt', 'abgelehnt'],
    zh: ['状态', '启用', '停用', '待审核', '已批准', '已拒绝'],
    hi: ['स्थिति', 'सक्रिय', 'निष्क्रिय', 'लंबित', 'स्वीकृत', 'अस्वीकृत'],
    category: 'Common'
  },
  {
    en: ['yes', 'no', 'true', 'false'],
    ar: ['نعم', 'لا', 'صحيح', 'خطأ'],
    ur: ['ہاں', 'نہیں', 'درست', 'غلط'],
    es: ['sí', 'no', 'verdadero', 'falso'],
    fr: ['oui', 'non', 'vrai', 'faux'],
    de: ['ja', 'nein', 'wahr', 'falsch'],
    zh: ['是', '否', '真', '假'],
    hi: ['हाँ', 'नहीं', 'सत्य', 'असत्य'],
    category: 'Common'
  },
  {
    en: ['save', 'save changes', 'saved'],
    ar: ['حفظ', 'حفظ التغييرات', 'تم الحفظ'],
    ur: ['محفوظ کریں', 'تبدیلیاں محفوظ کریں', 'محفوظ ہو گیا'],
    es: ['guardar', 'guardar cambios', 'guardado'],
    fr: ['enregistrer', 'sauvegarder', 'enregistré'],
    de: ['speichern', 'änderungen speichern', 'gespeichert'],
    zh: ['保存', '保存更改', '已保存'],
    hi: ['सहेजें', 'परिवर्तन सहेजें', 'सहेजा गया'],
    category: 'UI'
  },
  {
    en: ['cancel', 'close', 'delete', 'edit', 'add', 'create'],
    ar: ['إلغاء', 'إغلاق', 'حذف', 'تعديل', 'إضافة', 'إنشاء'],
    ur: ['منسوخ', 'بند کریں', 'حذف کریں', 'ترمیم', 'شامل کریں', 'بنائیں'],
    es: ['cancelar', 'cerrar', 'eliminar', 'editar', 'añadir', 'crear'],
    fr: ['annuler', 'fermer', 'supprimer', 'modifier', 'ajouter', 'créer'],
    de: ['abbrechen', 'schließen', 'löschen', 'bearbeiten', 'hinzufügen', 'erstellen'],
    zh: ['取消', '关闭', '删除', '编辑', '添加', '新建'],
    hi: ['रद्द करें', 'बंद करें', 'हटाएं', 'संपादित करें', 'जोड़ें', 'बनाएं'],
    category: 'UI'
  },
  {
    en: ['search', 'filter', 'print', 'export', 'import', 'download'],
    ar: ['بحث', 'تصفية', 'طباعة', 'تصدير', 'استيراد', 'تحميل'],
    ur: ['تلاش', 'فلٹر', 'پرنٹ', 'ایکسپورٹ', 'امپورٹ', 'ڈاؤن لوڈ'],
    es: ['buscar', 'filtrar', 'imprimir', 'exportar', 'importar', 'descargar'],
    fr: ['rechercher', 'filtrer', 'imprimer', 'exporter', 'importer', 'télécharger'],
    de: ['suchen', 'filtern', 'drucken', 'exportieren', 'importieren', 'herunterladen'],
    zh: ['搜索', '筛选', '打印', '导出', '导入', '下载'],
    hi: ['खोजें', 'फ़िल्टर', 'प्रिंट', 'निर्यात', 'आयात', 'डाउनलोड'],
    category: 'UI'
  },
  {
    en: ['and', 'or', 'with', 'by', 'for', 'from', 'to', 'in', 'on', 'at'],
    ar: ['و', 'أو', 'مع', 'بواسطة', 'لـ', 'من', 'إلى', 'في', 'على', 'عند'],
    ur: ['اور', 'یا', 'ساتھ', 'ذریعہ', 'کیلئے', 'سے', 'تک', 'میں', 'پر', 'مقام'],
    es: ['y', 'o', 'con', 'por', 'para', 'desde', 'hasta', 'en', 'sobre', 'a'],
    fr: ['et', 'ou', 'avec', 'par', 'pour', 'de', 'à', 'dans', 'sur', 'chez'],
    de: ['und', 'oder', 'mit', 'von', 'für', 'aus', 'nach', 'in', 'auf', 'bei'],
    zh: ['和', '或', '附带', '由', '为了', '从', '到', '在', '基于', '于'],
    hi: ['और', 'या', 'साथ', 'द्वारा', 'के लिए', 'से', 'तक', 'में', 'पर', 'स्थान'],
    category: 'Grammar'
  }
];

// Universal Word Replacement Dictionary for any single isolated word
export const UNIVERSAL_WORDS: Record<string, Record<string, string>> = {
  'invoice': { ar: 'فاتورة', ur: 'انوائس', es: 'factura', fr: 'facture', de: 'rechnung', zh: '发票', hi: 'चालान' },
  'bill': { ar: 'فاتورة', ur: 'بل', es: 'factura', fr: 'facture', de: 'rechnung', zh: '账单', hi: 'बिल' },
  'customer': { ar: 'عميل', ur: 'گاہک', es: 'cliente', fr: 'client', de: 'kunde', zh: '客户', hi: 'ग्राहक' },
  'client': { ar: 'عميل', ur: 'کلائنٹ', es: 'cliente', fr: 'client', de: 'kunde', zh: '客户', hi: 'ग्राहक' },
  'supplier': { ar: 'مورد', ur: 'سپلائر', es: 'proveedor', fr: 'fournisseur', de: 'lieferant', zh: '供应商', hi: 'आपूर्तिकर्ता' },
  'vendor': { ar: 'بائع', ur: 'وینڈر', es: 'vendedor', fr: 'vendeur', de: 'verkäufer', zh: '供货商', hi: 'विक्रेता' },
  'total': { ar: 'الإجمالي', ur: 'کل', es: 'total', fr: 'total', de: 'gesamt', zh: '总计', hi: 'कुल' },
  'subtotal': { ar: 'المجموع الفرعي', ur: 'ذیلی ٹوٹل', es: 'subtotal', fr: 'sous-total', de: 'zwischensumme', zh: '小计', hi: 'उप-योग' },
  'amount': { ar: 'المبلغ', ur: 'رقم', es: 'importe', fr: 'montant', de: 'betrag', zh: '金额', hi: 'राशि' },
  'price': { ar: 'السعر', ur: 'قیمت', es: 'precio', fr: 'prix', de: 'preis', zh: '价格', hi: 'मूल्य' },
  'rate': { ar: 'المعدل', ur: 'شرح', es: 'tasa', fr: 'taux', de: 'satz', zh: '费率', hi: 'दर' },
  'quantity': { ar: 'الكمية', ur: 'مقدار', es: 'cantidad', fr: 'quantité', de: 'menge', zh: '数量', hi: 'मात्रा' },
  'qty': { ar: 'الكمية', ur: 'تعداد', es: 'cant.', fr: 'qté', de: 'menge', zh: '数量', hi: 'मात्रा' },
  'discount': { ar: 'خصم', ur: 'رعایت', es: 'descuento', fr: 'remise', de: 'rabatt', zh: '折扣', hi: 'छूट' },
  'tax': { ar: 'ضريبة', ur: 'ٹیکس', es: 'impuesto', fr: 'taxe', de: 'steuer', zh: '税费', hi: 'कर' },
  'vat': { ar: 'ضريبة القيمة المضافة', ur: 'وی اے ٹی', es: 'iva', fr: 'tva', de: 'mwst', zh: '增值税', hi: 'वैट' },
  'cash': { ar: 'نقداً', ur: 'کیش', es: 'efectivo', fr: 'espèces', de: 'bar', zh: '现金', hi: 'नकद' },
  'card': { ar: 'بطاقة', ur: 'کارڈ', es: 'tarjeta', fr: 'carte', de: 'karte', zh: '卡', hi: 'कार्ड' },
  'paid': { ar: 'مدفوع', ur: 'ادا شدہ', es: 'pagado', fr: 'payé', de: 'bezahlt', zh: '已付', hi: 'भुगतान किया' },
  'due': { ar: 'مستحق', ur: 'واجب الادا', es: 'pendiente', fr: 'dû', de: 'fällig', zh: '待付', hi: 'बकाया' },
  'unpaid': { ar: 'غير مدفوع', ur: 'غیر ادا شدہ', es: 'no pagado', fr: 'impayé', de: 'unbezahlt', zh: '未付款', hi: 'अदत्त' },
  'balance': { ar: 'الرصيد', ur: 'بیلنس', es: 'saldo', fr: 'solde', de: 'saldo', zh: '余额', hi: 'शेष' },
  'date': { ar: 'التاريخ', ur: 'تاریخ', es: 'fecha', fr: 'date', de: 'datum', zh: '日期', hi: 'तारीख' },
  'item': { ar: 'صنف', ur: 'آئٹم', es: 'artículo', fr: 'article', de: 'artikel', zh: '项目', hi: 'वस्तु' },
  'items': { ar: 'أصناف', ur: 'اشیاء', es: 'artículos', fr: 'articles', de: 'artikel', zh: '项目', hi: 'वस्तुएं' },
  'order': { ar: 'طلب', ur: 'آرڈر', es: 'pedido', fr: 'commande', de: 'auftrag', zh: '订单', hi: 'आदेश' },
  'orders': { ar: 'طلبات', ur: 'آرڈرز', es: 'pedidos', fr: 'commandes', de: 'aufträge', zh: '订单', hi: 'आदेश' },
  'stock': { ar: 'المخزون', ur: 'اسٹاک', es: 'stock', fr: 'stock', de: 'bestand', zh: '库存', hi: 'स्टॉक' },
  'inventory': { ar: 'المخزون', ur: 'انوینٹری', es: 'inventario', fr: 'inventaire', de: 'inventar', zh: '存货', hi: 'इन्वेंट्री' },
  'warehouse': { ar: 'مستودع', ur: 'گودام', es: 'almacén', fr: 'entrepôt', de: 'lager', zh: '仓库', hi: 'गोदाम' },
  'report': { ar: 'تقرير', ur: 'رپورٹ', es: 'informe', fr: 'rapport', de: 'bericht', zh: '报表', hi: 'रिपोर्ट' },
  'reports': { ar: 'تقارير', ur: 'رپورٹس', es: 'informes', fr: 'rapports', de: 'berichte', zh: '报表', hi: 'रिपोर्ट्स' },
  'settings': { ar: 'الإعدادات', ur: 'ترتیبات', es: 'configuración', fr: 'paramètres', de: 'einstellungen', zh: '设置', hi: 'सेटिंग्स' },
  'dashboard': { ar: 'لوحة القيادة', ur: 'ڈیش بورڈ', es: 'panel', fr: 'tableau de bord', de: 'dashboard', zh: '仪表板', hi: 'डैशबोर्ड' },
  'accounting': { ar: 'المحاسبة', ur: 'اکاؤنٹنگ', es: 'contabilidad', fr: 'comptabilité', de: 'buchhaltung', zh: '会计', hi: 'लेखांकन' },
  'expenses': { ar: 'المصروفات', ur: 'اخراجات', es: 'gastos', fr: 'dépenses', de: 'ausgaben', zh: '支出', hi: 'खर्चे' },
  'expense': { ar: 'مصروف', ur: 'خرچ', es: 'gasto', fr: 'dépense', de: 'ausgabe', zh: '费用', hi: 'व्यय' },
  'receipt': { ar: 'إيصال', ur: 'رسید', es: 'recibo', fr: 'reçu', de: 'beleg', zh: '收据', hi: 'रसीद' },
  'receipts': { ar: 'سندات قبض', ur: 'رسیدیں', es: 'recibos', fr: 'reçus', de: 'belege', zh: '收款单', hi: 'रसीदें' },
  'payment': { ar: 'دفعة', ur: 'ادائیگی', es: 'pago', fr: 'paiement', de: 'zahlung', zh: '付款', hi: 'भुगतान' },
  'payments': { ar: 'مدفوعات', ur: 'ادائیگیاں', es: 'pagos', fr: 'paiements', de: 'zahlungen', zh: '付款', hi: 'भुगतान' },
  'journal': { ar: 'يومية', ur: 'جرنل', es: 'diario', fr: 'journal', de: 'journal', zh: '日记账', hi: 'जर्नल' },
  'ledger': { ar: 'دفتر أستاذ', ur: 'لیجر', es: 'mayor', fr: 'grand livre', de: 'hauptbuch', zh: '总账', hi: 'लेज़र' },
  'debit': { ar: 'مدين', ur: 'ڈیبٹ', es: 'débito', fr: 'débit', de: 'soll', zh: '借方', hi: 'डेबिट' },
  'credit': { ar: 'دائن', ur: 'کریڈٹ', es: 'crédito', fr: 'crédit', de: 'haben', zh: '贷方', hi: 'क्रेडिट' },
  'status': { ar: 'الحالة', ur: 'حیثیت', es: 'estado', fr: 'statut', de: 'status', zh: '状态', hi: 'स्थिति' },
  'save': { ar: 'حفظ', ur: 'محفوظ', es: 'guardar', fr: 'enregistrer', de: 'speichern', zh: '保存', hi: 'सहेजें' },
  'cancel': { ar: 'إلغاء', ur: 'منسوخ', es: 'cancelar', fr: 'annuler', de: 'abbrechen', zh: '取消', hi: 'रद्द' },
  'delete': { ar: 'حذف', ur: 'حذف', es: 'eliminar', fr: 'supprimer', de: 'löschen', zh: '删除', hi: 'हटाएं' },
  'edit': { ar: 'تعديل', ur: 'ترمیم', es: 'editar', fr: 'modifier', de: 'bearbeiten', zh: '编辑', hi: 'संपादित' },
  'create': { ar: 'إنشاء', ur: 'بنائیں', es: 'crear', fr: 'créer', de: 'erstellen', zh: '创建', hi: 'बनाएं' },
  'add': { ar: 'إضافة', ur: 'شامل', es: 'añadir', fr: 'ajouter', de: 'hinzufügen', zh: '添加', hi: 'जोड़ें' },
  'search': { ar: 'بحث', ur: 'تلاش', es: 'buscar', fr: 'chercher', de: 'suchen', zh: '搜索', hi: 'खोजें' },
  'print': { ar: 'طباعة', ur: 'پرنٹ', es: 'imprimir', fr: 'imprimer', de: 'drucken', zh: '打印', hi: 'प्रिंट' },
  'export': { ar: 'تصدير', ur: 'برآمد', es: 'exportar', fr: 'exporter', de: 'exportieren', zh: '导出', hi: 'निर्यात' },
  'import': { ar: 'استيراد', ur: 'درآمد', es: 'importar', fr: 'importer', de: 'importieren', zh: '导入', hi: 'आयात' },
  'view': { ar: 'عرض', ur: 'دیکھیں', es: 'ver', fr: 'voir', de: 'anzeigen', zh: '查看', hi: 'देखें' },
  'close': { ar: 'إغلاق', ur: 'بند', es: 'cerrar', fr: 'fermer', de: 'schließen', zh: '关闭', hi: 'बंद' },
  'yes': { ar: 'نعم', ur: 'ہاں', es: 'sí', fr: 'oui', de: 'ja', zh: '是', hi: 'हाँ' },
  'no': { ar: 'لا', ur: 'نہیں', es: 'no', fr: 'non', de: 'nein', zh: '否', hi: 'नहीं' },
  'all': { ar: 'الكل', ur: 'سب', es: 'todo', fr: 'tout', de: 'alle', zh: '全部', hi: 'सभी' },
  'name': { ar: 'الاسم', ur: 'نام', es: 'nombre', fr: 'nom', de: 'name', zh: '名称', hi: 'नाम' },
  'email': { ar: 'البريد', ur: 'ای میل', es: 'correo', fr: 'e-mail', de: 'e-mail', zh: '邮箱', hi: 'ईमेल' },
  'phone': { ar: 'الهاتف', ur: 'فون', es: 'teléfono', fr: 'téléphone', de: 'telefon', zh: '电话', hi: 'फ़ोन' },
  'address': { ar: 'العنوان', ur: 'پتہ', es: 'dirección', fr: 'adresse', de: 'adresse', zh: '地址', hi: 'पता' },
  'city': { ar: 'المدينة', ur: 'شہر', es: 'ciudad', fr: 'ville', de: 'stadt', zh: '城市', hi: 'शहर' },
  'country': { ar: 'الدولة', ur: 'ملک', es: 'país', fr: 'pays', de: 'land', zh: '国家', hi: 'देश' },
  'currency': { ar: 'العملة', ur: 'کرنسی', es: 'moneda', fr: 'devise', de: 'währung', zh: '货币', hi: 'मुद्रा' },
  'with': { ar: 'مع', ur: 'ساتھ', es: 'con', fr: 'avec', de: 'mit', zh: '附带', hi: 'साथ' },
  'and': { ar: 'و', ur: 'اور', es: 'y', fr: 'et', de: 'und', zh: '和', hi: 'और' },
  'or': { ar: 'أو', ur: 'یا', es: 'o', fr: 'ou', de: 'oder', zh: '或', hi: 'या' },
  'for': { ar: 'لـ', ur: 'کیلئے', es: 'para', fr: 'pour', de: 'für', zh: '为了', hi: 'के लिए' },
  'from': { ar: 'من', ur: 'سے', es: 'desde', fr: 'de', de: 'von', zh: '从', hi: 'से' },
  'to': { ar: 'إلى', ur: 'تک', es: 'a', fr: 'à', de: 'nach', zh: '到', hi: 'तक' },
  'in': { ar: 'في', ur: 'میں', es: 'en', fr: 'dans', de: 'in', zh: '在', hi: 'में' },
  'on': { ar: 'على', ur: 'پر', es: 'sobre', fr: 'sur', de: 'auf', zh: '在...上', hi: 'पर' },
  'by': { ar: 'بواسطة', ur: 'ذریعہ', es: 'por', fr: 'par', de: 'von', zh: '由', hi: 'द्वारा' }
};

// Sample pre-configured quick business sentences for instant testing
export const QUICK_TRANSLATE_PHRASES = [
  { text: 'Sales invoice total with 18% tax and 5% discount', category: 'Invoicing' },
  { text: 'Customer paid in cash and received change return', category: 'POS Terminal' },
  { text: 'Purchase order sent to supplier for warehouse stock inventory', category: 'Purchases' },
  { text: 'Debit bank account and credit sales revenue', category: 'Accounting' },
  { text: 'Product unit price, quantity, and subtotal calculation', category: 'Inventory' },
  { text: 'Monthly financial statement profit and balance sheet report', category: 'Reporting' },
  { text: 'Payment receipt issued for customer invoice balance', category: 'Billing' }
];

export class RuleBasedTranslator {
  static translateText(
    text: string,
    fromLang: SupportedLanguage,
    toLang: SupportedLanguage
  ): TranslationResult {
    if (!text || !text.trim()) {
      const targetLangInfo = SUPPORTED_LANGUAGES.find(l => l.code === toLang);
      return {
        translatedText: '',
        matchedTerms: [],
        wordCount: 0,
        direction: targetLangInfo?.direction || 'ltr'
      };
    }

    if (fromLang === toLang) {
      const targetLangInfo = SUPPORTED_LANGUAGES.find(l => l.code === toLang);
      return {
        translatedText: text,
        matchedTerms: [],
        wordCount: text.split(/\s+/).filter(Boolean).length,
        direction: targetLangInfo?.direction || 'ltr'
      };
    }

    const matchedTerms: GlossaryMatch[] = [];
    let workingText = text.trim();

    // 1. Direct whole-string dictionary match against UI dictionary keys
    const fromDict = DICTIONARIES[fromLang] || {};
    const toDict = DICTIONARIES[toLang] || {};
    
    // Check if the whole text matches an exact dictionary value or key
    const exactKey = Object.keys(fromDict).find(
      k => fromDict[k]?.toLowerCase() === workingText.toLowerCase() || k.toLowerCase() === workingText.toLowerCase()
    );
    if (exactKey && toDict[exactKey]) {
      const targetLangInfo = SUPPORTED_LANGUAGES.find(l => l.code === toLang);
      return {
        translatedText: toDict[exactKey],
        matchedTerms: [{
          sourceWord: workingText,
          translatedWord: toDict[exactKey],
          category: 'UI Dictionary'
        }],
        wordCount: workingText.split(/\s+/).filter(Boolean).length,
        direction: targetLangInfo?.direction || 'ltr'
      };
    }

    // 2. Multi-word phrase matching from VOCABULARY_GLOSSARY (sorted by length descending)
    const sortedEntries = [...VOCABULARY_GLOSSARY].sort((a, b) => {
      const aMax = Math.max(...(a[fromLang as keyof VocabularyEntry] as string[] || a.en || ['']).map(s => s.length));
      const bMax = Math.max(...(b[fromLang as keyof VocabularyEntry] as string[] || b.en || ['']).map(s => s.length));
      return bMax - aMax;
    });

    for (const entry of sortedEntries) {
      const sourcePhrases = (entry[fromLang as keyof VocabularyEntry] as string[]) || (fromLang !== 'en' ? entry.en : []);
      const targetPhrases = (entry[toLang as keyof VocabularyEntry] as string[]) || (toLang !== 'en' ? entry.en : []);

      if (sourcePhrases && sourcePhrases.length > 0 && targetPhrases && targetPhrases.length > 0) {
        const targetPrimary = targetPhrases[0];

        for (const srcPhrase of sourcePhrases) {
          const escaped = srcPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(`(^|\\b|\\s)(${escaped})(\\b|\\s|$)`, 'gi');

          if (regex.test(workingText)) {
            workingText = workingText.replace(regex, (match, p1, p2, p3) => {
              matchedTerms.push({
                sourceWord: p2,
                translatedWord: targetPrimary,
                category: entry.category
              });
              return `${p1}${targetPrimary}${p3}`;
            });
          }
        }
      }
    }

    // 3. Word-by-word token translation for every single word
    const words = workingText.split(/(\s+|[.,/#!$%^&*;:{}=\-_`~()]+)/);
    const translatedWords = words.map(chunk => {
      if (!chunk.trim() || /^[0-9\s.,/#!$%^&*;:{}=\-_`~()]+$/.test(chunk)) {
        return chunk;
      }
      
      const lowerChunk = chunk.toLowerCase().trim();

      // A. Check UNIVERSAL_WORDS map
      if (UNIVERSAL_WORDS[lowerChunk]) {
        const targetWord = UNIVERSAL_WORDS[lowerChunk][toLang] || UNIVERSAL_WORDS[lowerChunk]['en'];
        if (targetWord) {
          matchedTerms.push({
            sourceWord: chunk,
            translatedWord: targetWord,
            category: 'Vocabulary'
          });
          return targetWord;
        }
      }

      // B. Check VOCABULARY_GLOSSARY single terms
      for (const entry of VOCABULARY_GLOSSARY) {
        const srcList = (entry[fromLang as keyof VocabularyEntry] as string[]) || [];
        const tgtList = (entry[toLang as keyof VocabularyEntry] as string[]) || [];
        if (srcList.some(s => s.toLowerCase() === lowerChunk) && tgtList.length > 0) {
          matchedTerms.push({
            sourceWord: chunk,
            translatedWord: tgtList[0],
            category: entry.category
          });
          return tgtList[0];
        }
      }

      // C. Check UI dictionaries for single word matches
      for (const [k, v] of Object.entries(fromDict)) {
        if (v && v.toLowerCase() === lowerChunk && toDict[k]) {
          return toDict[k];
        }
      }

      return chunk;
    });

    const finalResult = translatedWords.join('');
    const targetLangInfo = SUPPORTED_LANGUAGES.find(l => l.code === toLang);

    return {
      translatedText: finalResult,
      matchedTerms: Array.from(new Set(matchedTerms.map(m => JSON.stringify(m)))).map(s => JSON.parse(s)),
      wordCount: text.split(/\s+/).filter(Boolean).length,
      direction: targetLangInfo?.direction || 'ltr'
    };
  }
}
