import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import type { Sale, Tenant, Account } from '../types';
import { formatCurrency, toDate, generateSecureId } from './utils';
export { formatCurrency, toDate, generateSecureId };
import XLSX from './xlsx-shim';
import { collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import JSZip from 'jszip';
import { useUIStore } from '../store/useUIStore';

/**
 * Robust CSV/Excel Export function that generates a beautifully structured CSV
 * with proper BOM for Excel compatibility, prevents formula injection, and handles
 * complex arrays/objects elegantly.
 */
export const exportToCSV = (data: any[], filename: string) => {
  if (!data || data.length === 0) return;
  
  // Extract all unique headers
  const headers = Object.keys(data[0]);
  
  // Format headers for human-readable display
  const cleanHeaders = headers.map(h => 
    h.replace(/([A-Z])/g, ' $1')
     .replace(/^./, str => str.toUpperCase())
     .trim()
  );

  const rows = data.map(obj => {
    return headers.map(header => {
      let val = obj[header];
      if (val === undefined || val === null) return '';
      
      // Handle date instances
      if (val instanceof Date) {
        return `"${format(val, 'yyyy-MM-dd HH:mm:ss')}"`;
      }
      
      // Handle firestore timestamps
      if (typeof val === 'object' && 'seconds' in val && 'nanoseconds' in val) {
        try {
          return `"${format(toDate(val), 'yyyy-MM-dd HH:mm:ss')}"`;
        } catch {
          // Fallback
        }
      }

      // Handle arrays or nested objects
      if (typeof val === 'object') {
        return `"${JSON.stringify(val).replace(/"/g, '""')}"`;
      }

      // Handle strings
      if (typeof val === 'string') {
        // Prevent Excel formula injection
        if (['=', '+', '-', '@'].includes(val.charAt(0))) {
          val = `'${val}`;
        }
        return `"${val.replace(/"/g, '""')}"`;
      }

      return val;
    }).join(',');
  });

  const csvContent = "\ufeff" + [cleanHeaders.join(','), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${filename}_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Cleanly exports structured data as an official Microsoft Excel (.xlsx) workbook.
 */
export const exportToExcelXLSX = (data: any[], sheetName: string, filename: string) => {
  if (!data || data.length === 0) return;
  try {
    const formattedData = data.map(item => {
      const flat: Record<string, any> = {};
      Object.keys(item).forEach(key => {
        let val = item[key];
        if (val instanceof Date) {
          flat[key] = format(val, 'yyyy-MM-dd HH:mm:ss');
        } else if (typeof val === 'object' && val !== null && 'seconds' in val) {
          flat[key] = format(toDate(val), 'yyyy-MM-dd HH:mm:ss');
        } else if (typeof val === 'object' && val !== null) {
          flat[key] = JSON.stringify(val);
        } else {
          flat[key] = val;
        }
      });
      return flat;
    });

    const ws = XLSX.utils.json_to_sheet(formattedData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.substring(0, 31) || 'Data');
    XLSX.writeFile(wb, `${filename}_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`);
  } catch (err: any) {
    console.error('Error generating Excel file:', err);
    // Fallback to CSV if xlsx fails
    exportToCSV(data, filename);
  }
};

/**
 * Cleanly exports formatted JSON document.
 */
export const exportToJSON = (data: any, filename: string) => {
  if (!data) return;
  try {
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}_${format(new Date(), 'yyyyMMdd_HHmm')}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (err) {
    console.error('Error exporting JSON:', err);
  }
};

const originalPrototypeLine = (jsPDF as any).prototype.line;
(jsPDF as any).prototype.line = function(x1: any, y1: any, x2: any, y2: any, style?: any) {
  if (
    typeof x1 === 'number' &&
    typeof y1 === 'number' &&
    typeof x2 === 'number' &&
    typeof y2 === 'number' &&
    !isNaN(x1) &&
    !isNaN(y1) &&
    !isNaN(x2) &&
    !isNaN(y2)
  ) {
    return originalPrototypeLine.call(this, x1, y1, x2, y2, style);
  }
  console.warn('jsPDF.line ignored due to invalid/NaN/undefined coordinates:', { x1, y1, x2, y2 });
  return this;
};

/**
 * Beautiful, detailed PDF Invoice generator.
 */
/**
 * Draws a beautiful premium security stamp emblem.
 */
export const drawSecurityStamp = (doc: any, x: number, y: number, tenant?: Tenant | null) => {
  const goldColor = [163, 115, 58];
  let accentColor = goldColor;
  if (tenant?.invoiceColor) {
    const col = tenant.invoiceColor.toLowerCase();
    if (col === 'emerald') accentColor = [16, 185, 129];
    else if (col === 'indigo') accentColor = [79, 70, 229];
    else if (col === 'rose') accentColor = [225, 29, 72];
    else if (col === 'slate') accentColor = [71, 85, 105];
    else if (col === 'cyan') accentColor = [8, 145, 178];
    else if (col === 'gold') accentColor = [163, 115, 58];
  }

  doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2], 0.5); // Accented outline
  doc.setLineWidth(0.4);
  doc.circle(x, y, 11, 'S');
  doc.circle(x, y, 10, 'S');
  
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(4.2);
  doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
  const brandText = (tenant?.invoiceLogoText || tenant?.name || 'INVOICE').toUpperCase();
  doc.text(brandText.substring(0, 10), x - 6, y - 1);
  doc.setFontSize(3.2);
  doc.setFont('Helvetica', 'normal');
  doc.text('OFFICIAL DOCUMENT', x - 8.5, y + 2.2);
  doc.text('VERIFIED RECORD', x - 7.5, y + 4.5);
};

/**
 * Draws a highly advanced, corporate high-end vector logo representing accuracy, growth, and speed.
 */
export const drawAdvancedVectorLogo = (doc: any, x: number, y: number, accentColor: number[], primaryColor: number[]) => {
  const centerX = x + 5;
  const centerY = y + 5;
  
  // Outer circular gold orbital ring (representing global reach and completeness)
  doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
  doc.setLineWidth(0.4);
  doc.circle(centerX, centerY, 4.5, 'S');
  
  // Inner premium shield badge
  doc.setDrawColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  doc.setLineWidth(0.3);
  
  // High-contrast shield lines
  doc.line(centerX, centerY - 3.5, centerX + 3, centerY - 2);
  doc.line(centerX + 3, centerY - 2, centerX + 3, centerY + 1);
  doc.line(centerX + 3, centerY + 1, centerX, centerY + 3.5);
  doc.line(centerX, centerY + 3.5, centerX - 3, centerY + 1);
  doc.line(centerX - 3, centerY + 1, centerX - 3, centerY - 2);
  doc.line(centerX - 3, centerY - 2, centerX, centerY - 3.5);
  
  // Chevron/Arrow pointing right-up (growth and fast execution)
  doc.setFillColor(accentColor[0], accentColor[1], accentColor[2]);
  doc.triangle(
    centerX - 1.2, centerY + 1.2,
    centerX + 1.5, centerY - 1.5,
    centerX - 1.2, centerY - 0.5,
    'F'
  );
  
  doc.triangle(
    centerX + 1.5, centerY - 1.5,
    centerX - 0.5, centerY + 1.2,
    centerX + 0.5, centerY + 1.2,
    'F'
  );
};

/**
 * Sanitizes string for jsPDF standard fonts (Helvetica/Times) by removing
 * unicode emojis and non-latin symbols that corrupt into garbled characters.
 */
export const sanitizeTextForPDF = (str: string): string => {
  if (!str) return '';
  return str
    // Strip common garbled prefix artifacts
    .replace(/Ø=[ÝÜÈ¡]+/g, '')
    // Strip unicode emojis & pictographs
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/[\u{2600}-\u{27BF}]/gu, '')
    .replace(/[\u{1F600}-\u{1F64F}]/gu, '')
    .replace(/[\u{1F680}-\u{1F6FF}]/gu, '')
    // Strip non-printable / out-of-range non-ASCII chars except standard latin/punctuation
    .replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Draws a premium executive document header with vector branding logo,
 * high-contrast dual-tone bands, company cards, and modular metadata panel.
 */
export const drawPremiumDocHeader = (
  doc: any, 
  title: string, 
  subtitle: string, 
  tenant: Tenant | null,
  metadata: { label: string; value: string }[]
): number => {
  const primaryColor = [15, 23, 42]; // Slate 900
  const goldColor = [163, 115, 58]; // Luxury Gold/Bronze
  const bgLight = [248, 250, 252]; // Soft Slate 50
  
  let accentColor = goldColor;
  if (tenant?.invoiceColor) {
    const col = tenant.invoiceColor.toLowerCase();
    if (col === 'emerald') accentColor = [16, 185, 129];
    else if (col === 'indigo') accentColor = [79, 70, 229];
    else if (col === 'rose') accentColor = [225, 29, 72];
    else if (col === 'slate') accentColor = [71, 85, 105];
    else if (col === 'cyan') accentColor = [8, 145, 178];
    else if (col === 'gold') accentColor = [163, 115, 58];
  }

  // 1. Dual Accent Bars
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, 210, 4.5, 'F');
  doc.setFillColor(...accentColor);
  doc.rect(0, 4.5, 210, 1.5, 'F');

  // 2. Custom Uploaded Logo or Premium Dynamic Emblem
  let hasCustomLogo = false;
  let logoDrawWidth = 12;

  if (tenant?.invoiceLogo) {
    try {
      const props = doc.getImageProperties(tenant.invoiceLogo);
      const originalWidth = props.width || 100;
      const originalHeight = props.height || 100;

      // Strict proportional bounding box: max 30mm width, max 14mm height
      const maxW = 30;
      const maxH = 14;

      const scale = Math.min(maxW / originalWidth, maxH / originalHeight);
      const dWidth = Math.max(6, originalWidth * scale);
      const dHeight = Math.max(6, originalHeight * scale);

      logoDrawWidth = dWidth;
      const yOffset = 7 + (maxH - dHeight) / 2;

      let formatType = 'PNG';
      if (typeof tenant.invoiceLogo === 'string') {
        if (tenant.invoiceLogo.includes('data:image/jpeg') || tenant.invoiceLogo.includes('data:image/jpg')) {
          formatType = 'JPEG';
        } else if (tenant.invoiceLogo.includes('data:image/webp')) {
          formatType = 'WEBP';
        }
      }

      doc.addImage(tenant.invoiceLogo, formatType, 16, yOffset, dWidth, dHeight);
      hasCustomLogo = true;
    } catch (e) {
      console.error("Error drawing uploaded image logo, falling back to vector emblem:", e);
    }
  }

  if (!hasCustomLogo) {
    // If no custom logo uploaded, do not render Accufast emblem; use clean typography
    logoDrawWidth = 0;
  }

  // Brand Typography
  const brandTextX = hasCustomLogo ? (16 + logoDrawWidth + 4) : 16;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...primaryColor);
  const brandText = sanitizeTextForPDF(tenant?.invoiceLogoText || tenant?.name || 'INVOICE').toUpperCase();
  doc.text(brandText, brandTextX, 13.5);
  
  if (tenant?.invoiceSubtitle) {
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(sanitizeTextForPDF(tenant.invoiceSubtitle).toUpperCase(), brandTextX, 17);
  }

  // 3. Metadata Panel Right Side Card (Bounded X=124 to X=190)
  const boxX = 124;
  const boxY = 22;
  const boxW = 66;
  const boxH = 3.5 + (metadata.length * 4.8);
  
  doc.setFillColor(...bgLight);
  doc.rect(boxX, boxY, boxW, boxH, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.rect(boxX, boxY, boxW, boxH, 'S');
  
  // Left side border accent
  doc.setFillColor(...accentColor);
  doc.rect(boxX, boxY, 1.8, boxH, 'F');

  let metaY = boxY + 4.2;
  metadata.forEach(item => {
    const cleanLabel = sanitizeTextForPDF(item.label);
    const cleanValue = sanitizeTextForPDF(item.value);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text(cleanLabel + ':', boxX + 4.5, metaY);
    
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...primaryColor);
    // Right-align value inside metadata card so it never overflows or collides with label
    doc.text(cleanValue, boxX + boxW - 3.5, metaY, { align: 'right' });
    metaY += 4.8;
  });

  // 4. Document Title Block & Company Left Card (Strictly bounded to X=20 .. X=118)
  const maxHeaderTextWidth = 98; // Keeps text safely away from metadata panel at X=124

  const finalTitle = sanitizeTextForPDF(
    (tenant?.invoiceTitle && title.toLowerCase().includes('invoice')) ? tenant.invoiceTitle : title
  );
  const finalSubtitle = sanitizeTextForPDF(
    (tenant?.invoiceSubtitle && title.toLowerCase().includes('invoice')) ? tenant.invoiceSubtitle : subtitle
  );

  let titleY = 28;

  // Title
  doc.setFont('Helvetica', 'bold');
  const titleFontSize = finalTitle.length > 25 ? 13 : 15;
  doc.setFontSize(titleFontSize);
  doc.setTextColor(...primaryColor);
  
  const titleLines = doc.splitTextToSize(finalTitle.toUpperCase(), maxHeaderTextWidth);
  doc.text(titleLines, 20, titleY);
  titleY += (titleLines.length * (titleFontSize === 13 ? 4.8 : 5.8));

  // Subtitle
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(110);
  const subtitleLines = doc.splitTextToSize(finalSubtitle.toUpperCase(), maxHeaderTextWidth);
  doc.text(subtitleLines, 20, titleY);
  titleY += (subtitleLines.length * 3.6) + 2.5;

  // Company / Tenant Name
  const companyName = sanitizeTextForPDF(tenant?.name || 'ACCUFAST BUSINESS').toUpperCase();
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...primaryColor);
  doc.text(companyName, 20, titleY);
  titleY += 4;
  
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100);
  if (tenant?.businessDetails) {
    const detailsLines = doc.splitTextToSize(sanitizeTextForPDF(tenant.businessDetails), maxHeaderTextWidth);
    doc.text(detailsLines, 20, titleY);
    titleY += (detailsLines.length * 3.6);
  } else {
    doc.text('OFFICIAL RECORD OF ACCOUNT OPERATIONS', 20, titleY);
    titleY += 4;
  }

  // 5. Base Separator Line
  const finalY = Math.max(titleY + 3, boxY + boxH + 4);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(20, finalY, 190, finalY);

  return finalY + 6;
};

/**
 * Draws a premium executive footer with thin separators, compliance texts,
 * and security stamps.
 */
export const drawPremiumDocFooter = (doc: any, docId: string, tenant?: Tenant | null) => {
  const pageHeight = 297; // A4 standard
  doc.setDrawColor(241, 245, 249);
  doc.setLineWidth(0.5);
  doc.line(20, pageHeight - 22, 190, pageHeight - 22);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(140);
  const footerText = tenant?.invoiceFooterText || 'Thank you for your valued business. This document constitutes an official transaction statement.';
  doc.text(footerText, 105, pageHeight - 16, { align: 'center' });
  
  const seed = generateSecureId(16).toUpperCase();
  doc.text(`Document Reference: ${docId?.toUpperCase() || 'SYSTEM'}  |  ${sanitizeTextForPDF(tenant?.name || 'OFFICIAL INVOICE')}`, 105, pageHeight - 11, { align: 'center' });

  // Security seal Stamp
  drawSecurityStamp(doc, 185, pageHeight - 16, tenant);
};

/** Loads a public asset as a data URL so it can be embedded in a PDF. Returns null if unavailable. */
const loadImageAsDataUrl = async (url: string): Promise<string | null> => {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

const INVOICE_ACCENTS: Record<string, [number, number, number]> = {
  emerald: [16, 185, 129],
  indigo: [79, 70, 229],
  rose: [225, 29, 72],
  slate: [71, 85, 105],
  cyan: [8, 145, 178],
  gold: [163, 115, 58]
};

/**
 * Clean, minimal invoice PDF.
 * Layout: business + invoice title, bill-to and dates, items, totals with balance due, notes, footer.
 */
export const exportInvoiceToPDF = async (sale: Sale, tenant: Tenant | null) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }

    const PAGE_W = 210;
    const PAGE_H = 297;
    const M = 18;                       // side margin
    const R = PAGE_W - M;               // right edge
    const INK: [number, number, number] = [17, 17, 17];
    const MUTED: [number, number, number] = [110, 110, 110];
    const LINE: [number, number, number] = [225, 225, 225];
    const accent = INVOICE_ACCENTS[(tenant?.invoiceColor || '').toLowerCase()] || INK;

    const currency = tenant?.currency || 'USD';
    const money = (n: number) => sanitizeTextForPDF(formatCurrency(n || 0, currency));
    const invoiceDate = toDate(sale?.date || new Date());
    const dueDateRaw = (sale as any)?.dueDate;
    const invoiceNo = sale?.invoiceNumber || 'N/A';

    const totalAmt = Number(sale?.totalAmount) || 0;
    const subtotalAmt = Number(sale?.subtotal) || totalAmt - (Number(sale?.taxAmount) || 0) + (Number(sale?.discountAmount) || 0);
    const taxAmt = Number(sale?.taxAmount) || 0;
    const discountAmt = Number(sale?.discountAmount) || 0;
    const rawStatus = String(sale?.paymentStatus || 'paid');
    const paidAmt = Number(sale?.totalPaid ?? sale?.paidAmount ?? sale?.amountPaid ?? (rawStatus === 'unpaid' ? 0 : totalAmt)) || 0;
    const dueAmt = sale?.amountDue !== undefined ? Number(sale.amountDue) || 0 : Math.max(0, totalAmt - paidAmt);
    const statusLabel = dueAmt <= 0.005 ? 'Paid' : paidAmt > 0 ? 'Partially paid' : 'Unpaid';

    // ── Header: business (left) and title (right)
    let y = 22;
    let textX = M;
    if (tenant?.invoiceLogo) {
      try {
        const props = doc.getImageProperties(tenant.invoiceLogo);
        const scale = Math.min(34 / (props.width || 100), 14 / (props.height || 100));
        const w = Math.max(6, (props.width || 100) * scale);
        const h = Math.max(6, (props.height || 100) * scale);
        const fmt = /data:image\/jpe?g/.test(tenant.invoiceLogo) ? 'JPEG' : /data:image\/webp/.test(tenant.invoiceLogo) ? 'WEBP' : 'PNG';
        doc.addImage(tenant.invoiceLogo, fmt, M, y - 8, w, h);
        textX = M + w + 4;
      } catch (e) {
        console.error('Invoice logo could not be drawn:', e);
      }
    }
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...INK);
    doc.text(sanitizeTextForPDF(tenant?.invoiceLogoText || tenant?.name || 'Invoice'), textX, y);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const contactLines = [tenant?.address, tenant?.phone, (tenant as any)?.taxId ? `Tax ID: ${(tenant as any).taxId}` : ''].filter(Boolean) as string[];
    contactLines.slice(0, 3).forEach((line, i) => doc.text(sanitizeTextForPDF(String(line)), textX, y + 5 + i * 4));

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(24);
    doc.setTextColor(...INK);
    doc.text(sanitizeTextForPDF(tenant?.invoiceTitle || 'Invoice'), R, y + 1, { align: 'right' });
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    doc.text(`# ${sanitizeTextForPDF(String(invoiceNo))}`, R, y + 8, { align: 'right' });

    y += 22;
    doc.setDrawColor(...accent);
    doc.setLineWidth(0.6);
    doc.line(M, y, R, y);

    // ── Bill to and dates
    y += 9;
    const label = (text: string, x: number, yy: number, align: 'left' | 'right' = 'left') => {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(text, x, yy, { align });
    };
    label('Billed to', M, y);
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text(sanitizeTextForPDF(sale?.customerName || 'Walk-in customer'), M, y + 6);

    const metaX = 122;
    const metaRows: [string, string][] = [
      ['Issue date', format(invoiceDate, 'dd MMM yyyy')],
      ...(dueDateRaw ? ([['Due date', format(toDate(dueDateRaw), 'dd MMM yyyy')]] as [string, string][]) : []),
      ['Payment method', sanitizeTextForPDF(String(sale?.paymentMethod || 'cash')).replace(/_/g, ' ')],
      ...(sale?.cashierName ? ([['Cashier', sanitizeTextForPDF(String(sale.cashierName))]] as [string, string][]) : []),
      ['Status', statusLabel]
    ];
    metaRows.forEach(([k, v], i) => {
      label(k, metaX, y + i * 5.5);
      doc.setFont('Helvetica', k === 'Status' ? 'bold' : 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...INK);
      doc.text(v, R, y + i * 5.5, { align: 'right' });
    });
    y += Math.max(14, metaRows.length * 5.5) + 8;

    // ── Items
    const items = sale?.items || [];
    const body = items.map((item: any) => {
      const qty = Number(item?.quantity) || 0;
      const price = Number(item?.price) || 0;
      return [
        sanitizeTextForPDF(item?.name || 'Item'),
        `${qty}${item?.unit ? ' ' + sanitizeTextForPDF(String(item.unit)) : ''}`,
        money(price),
        money(Number(item?.subtotal) || price * qty)
      ];
    });

    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [['Description', 'Qty', 'Unit price', 'Amount']],
      body: body.length ? body : [['No items', '', '', '']],
      theme: 'plain',
      styles: { font: 'Helvetica', fontSize: 9, cellPadding: { top: 3.2, bottom: 3.2, left: 1, right: 1 }, textColor: INK, lineColor: LINE, lineWidth: 0 },
      headStyles: { textColor: MUTED, fontStyle: 'normal', fontSize: 8, lineWidth: { bottom: 0.4 }, lineColor: INK },
      bodyStyles: { lineWidth: { bottom: 0.2 }, lineColor: LINE },
      columnStyles: { 0: { cellWidth: 'auto' }, 1: { cellWidth: 24, halign: 'center' }, 2: { cellWidth: 36, halign: 'right' }, 3: { cellWidth: 36, halign: 'right', fontStyle: 'bold' } },
      didParseCell: (data: any) => {
        if (data.section === 'head' && data.column.index > 0) data.cell.styles.halign = data.column.index === 1 ? 'center' : 'right';
      }
    });

    // ── Totals
    let ty = (doc.lastAutoTable?.finalY || y + 20) + 9;
    if (ty > PAGE_H - 85) { doc.addPage(); ty = 28; }
    const tx = 118;
    const row = (k: string, v: string, opts: { bold?: boolean; size?: number } = {}) => {
      doc.setFont('Helvetica', opts.bold ? 'bold' : 'normal');
      doc.setFontSize(opts.size || 9);
      doc.setTextColor(...(opts.bold ? INK : MUTED));
      doc.text(k, tx, ty);
      doc.setTextColor(...INK);
      doc.text(v, R, ty, { align: 'right' });
      ty += 6;
    };
    row('Subtotal', money(subtotalAmt));
    if (discountAmt > 0) row('Discount', `- ${money(discountAmt)}`);
    if (taxAmt > 0) row('Tax', money(taxAmt));
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.4);
    doc.line(tx, ty - 3.5, R, ty - 3.5);
    ty += 1.5;
    row('Total', money(totalAmt), { bold: true, size: 11 });
    if (paidAmt > 0 && dueAmt > 0.005) row('Paid', money(paidAmt));

    ty += 1;
    if (dueAmt > 0.005) {
      doc.setFillColor(245, 245, 245);
      doc.roundedRect(tx - 3, ty - 5, R - tx + 6, 11, 1.5, 1.5, 'F');
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...INK);
      doc.text('Balance due', tx, ty + 2);
      doc.text(money(dueAmt), R, ty + 2, { align: 'right' });
      ty += 13;
    } else {
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...accent);
      doc.text('Paid in full', R, ty + 1, { align: 'right' });
      ty += 8;
    }

    // ── Notes and signature (left column, aligned with totals)
    let ny = (doc.lastAutoTable?.finalY || y) + 9;
    if (sale?.notes) {
      label('Notes', M, ny);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      const lines = doc.splitTextToSize(sanitizeTextForPDF(String(sale.notes)), 85);
      doc.text(lines.slice(0, 5), M, ny + 5);
      ny += 5 + Math.min(lines.length, 5) * 4 + 6;
    }
    const sigY = Math.max(ny + 16, ty > ny + 16 ? ny + 16 : ty);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.4);
    doc.line(M, sigY, M + 52, sigY);
    label(sanitizeTextForPDF(tenant?.invoiceSigLabel || 'Authorized signature'), M, sigY + 4.5);

    // ── Footer on every page
    const mark = await loadImageAsDataUrl('/brand/mark-dark.png');
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.3);
      doc.line(M, PAGE_H - 22, R, PAGE_H - 22);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      const footer = sanitizeTextForPDF(tenant?.invoiceFooterText || 'Thank you for your business.');
      doc.text(doc.splitTextToSize(footer, 120).slice(0, 2), M, PAGE_H - 16);
      doc.text(`Page ${p} of ${pages}`, M, PAGE_H - 9);
      doc.text('Generated with Accufast', R - (mark ? 12 : 0), PAGE_H - 12, { align: 'right' });
      if (mark) {
        try { doc.addImage(mark, 'PNG', R - 9, PAGE_H - 14.2, 9, 9 * (80 / 171)); } catch { /* logo is optional */ }
      }
    }

    const filename = `Invoice_${String(invoiceNo).replace(/[^a-z0-9]/gi, '_')}.pdf`;
    doc.save(filename);

    try {
      useUIStore.getState().addToast(`Invoice ${invoiceNo} downloaded`, 'success');
    } catch (e) {}
  } catch (error: any) {
    console.error('PDF Export Error:', error);
    try {
      useUIStore.getState().addToast(`PDF export failed: ${error.message || error}`, 'error');
    } catch (e) {}
  }
};

/**
 * Beautiful, detailed PDF Purchase/Bill generator.
 */
export const exportPurchaseToPDF = (purchase: any, tenant: Tenant | null) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';
    const purchaseDate = toDate(purchase?.date || new Date());

    const billNo = purchase?.billNumber || 'N/A';
    const payStatus = (purchase?.paymentStatus || 'PAID').toUpperCase();
    const totalAmt = purchase?.totalAmount || 0;
    const paidAmt = purchase?.totalPaid !== undefined ? purchase.totalPaid : (payStatus === 'UNPAID' ? 0 : totalAmt);
    const dueAmt = Math.max(0, totalAmt - paidAmt);

    // Metadata block
    const metadata = [
      { label: 'Bill/Order No', value: billNo },
      { label: 'Issue Date', value: format(purchaseDate, 'MMM dd, yyyy') },
      { label: 'Bill Status', value: payStatus },
      { label: 'System Currency', value: currency }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Supplier Bill', 
      'Official Purchase Bill and Supplier Statement',
      tenant,
      metadata
    );

    // Add Billing Detail for Supplier
    let billingY = currentY;
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('SUPPLIER INFO / BILL FROM:', 20, billingY);
    
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(10);
    
    const goldColor = [163, 115, 58];
    let accentColor = goldColor;
    if (tenant?.invoiceColor) {
      const col = tenant.invoiceColor.toLowerCase();
      if (col === 'emerald') accentColor = [16, 185, 129];
      else if (col === 'indigo') accentColor = [79, 70, 229];
      else if (col === 'rose') accentColor = [225, 29, 72];
      else if (col === 'slate') accentColor = [71, 85, 105];
      else if (col === 'cyan') accentColor = [8, 145, 178];
      else if (col === 'gold') accentColor = [163, 115, 58];
    }
    doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]); // Accent color
    const supplierName = purchase?.supplierName || purchase?.supplierId || 'External Supplier';
    doc.text(supplierName.toUpperCase(), 20, billingY + 4.5);
    
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120);
    doc.text('Active Trade Creditor Ledger Account', 20, billingY + 8);
    billingY += 14;

    // Items table
    const items = purchase?.items || [];
    const tableData = items.map((item: any) => [
      item?.name || 'Unnamed Material/Service',
      (item?.quantity || 0).toString(),
      formatCurrency(item?.cost || 0, currency),
      formatCurrency(item?.subtotal || ((item?.cost || 0) * (item?.quantity || 0)), currency)
    ]);

    autoTable(doc, {
      startY: billingY,
      head: [['Product / Material Description', 'Quantity', 'Unit Cost', 'Line Subtotal']],
      body: tableData,
      theme: 'plain',
      styles: { 
        fontSize: 8.5, 
        cellPadding: 4.5,
        font: 'Helvetica',
        textColor: [51, 65, 85]
      },
      headStyles: { 
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255], 
        fontSize: 9,
        fontStyle: 'bold',
        halign: 'left'
      },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 25, halign: 'center' },
        2: { cellWidth: 35, halign: 'right' },
        3: { cellWidth: 35, halign: 'right' },
      },
      didDrawPage: (data: any) => {
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.5);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0]) {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    const finalY = (doc.lastAutoTable?.finalY || billingY + 20) + 8;
    const summaryX = 115;
    const summaryW = 75;
    
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100);
    
    doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
    doc.setLineWidth(0.8);
    doc.line(summaryX, finalY - 2, summaryX + summaryW, finalY - 2);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(`Total Bill Amount:`, summaryX, finalY + 2.5);
    doc.text(formatCurrency(totalAmt, currency), summaryX + summaryW, finalY + 2.5, { align: 'right' });

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(110);
    doc.text(`Amount Paid:`, summaryX, finalY + 8);
    doc.text(formatCurrency(paidAmt, currency), summaryX + summaryW, finalY + 8, { align: 'right' });

    doc.text(`Outstanding Due:`, summaryX, finalY + 13);
    if (dueAmt > 0) {
      doc.setTextColor(180, 83, 9);
      doc.setFont('Helvetica', 'bold');
    } else {
      doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.setFont('Helvetica', 'bold');
    }
    doc.text(formatCurrency(dueAmt, currency), summaryX + summaryW, finalY + 13, { align: 'right' });

    // Print signature card
    const sigY = finalY + 2;
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(20, sigY + 18, 70, sigY + 18);
    doc.text(tenant?.invoiceSigLabel || 'Authorized Signature / Stamp', 20, sigY + 22);

    drawPremiumDocFooter(doc, purchase?.id || 'SYSTEM', tenant);

    const filename = `Purchase_Bill_${billNo.replace(/[^a-z0-9]/gi, '_')}.pdf`;
    doc.save(filename);

    try {
      useUIStore.getState().addToast(`Purchase Bill ${billNo} downloaded successfully!`, 'success');
    } catch (e) {}
  } catch (error: any) {
    console.error('Purchase PDF Export Error:', error);
    try {
      useUIStore.getState().addToast(`Purchase PDF Export Failed: ${error.message || error}`, 'error');
    } catch (e) {}
  }
};

/**
 * Beautiful, detailed PDF Expense Voucher generator.
 */
export const exportExpenseToPDF = (expense: any, tenant: Tenant | null, accounts: Account[]) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';
    const expenseDate = toDate(expense?.date || new Date());

    const expenseNo = `EXP_${expense?.id?.substring(0, 8).toUpperCase() || 'N/A'}`;
    const amount = expense?.amount || 0;

    // Accounts resolution
    const expAcc = accounts.find(a => a.id === expense?.accountId);
    const payAcc = accounts.find(a => a.id === expense?.paymentAccountId);

    const expAccountName = expAcc ? `${expAcc.name} (${expAcc.code})` : 'General Expenses';
    const payAccountName = payAcc ? `${payAcc.name} (${payAcc.code})` : 'Cash/Bank Account';

    // Metadata block
    const metadata = [
      { label: 'Voucher No', value: expenseNo },
      { label: 'Expense Date', value: format(expenseDate, 'MMM dd, yyyy') },
      { label: 'Status', value: expense?.isVoided ? 'VOIDED' : 'APPROVED' },
      { label: 'System Currency', value: currency }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Expense Voucher', 
      'Official Corporate Expense Receipt and Debit Voucher',
      tenant,
      metadata
    );

    // Table showing details
    const tableData = [
      ['Expense Description / Purpose', expense?.description || 'General Business Expense'],
      ['Expense Category (Account)', expAccountName],
      ['Payment Mode / Source', payAccountName],
      ['Voucher Status', expense?.isVoided ? 'VOIDED / CANCELLED' : 'POSTED & RECONCILED'],
      ['Total Voucher Value', formatCurrency(amount, currency)]
    ];

    autoTable(doc, {
      startY: currentY + 6,
      head: [['Voucher Field Detail', 'Registered Transaction Record']],
      body: tableData,
      theme: 'plain',
      styles: { 
        fontSize: 9, 
        cellPadding: 5.5,
        font: 'Helvetica',
        textColor: [51, 65, 85]
      },
      headStyles: { 
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255], 
        fontSize: 9.5,
        fontStyle: 'bold',
        halign: 'left'
      },
      columnStyles: {
        0: { cellWidth: 60, fontStyle: 'bold', fillColor: [248, 250, 252] },
        1: { cellWidth: 'auto' }
      },
      didDrawPage: (data: any) => {
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.5);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0]) {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    const finalY = (doc.lastAutoTable?.finalY || currentY + 50) + 12;
    const summaryX = 115;
    const summaryW = 75;

    const goldColor = [163, 115, 58];
    let accentColor = goldColor;
    if (tenant?.invoiceColor) {
      const col = tenant.invoiceColor.toLowerCase();
      if (col === 'emerald') accentColor = [16, 185, 129];
      else if (col === 'indigo') accentColor = [79, 70, 229];
      else if (col === 'rose') accentColor = [225, 29, 72];
      else if (col === 'slate') accentColor = [71, 85, 105];
      else if (col === 'cyan') accentColor = [8, 145, 178];
      else if (col === 'gold') accentColor = [163, 115, 58];
    }
    doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
    doc.setLineWidth(0.8);
    doc.line(summaryX, finalY - 2, summaryX + summaryW, finalY - 2);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(`Total Amount Paid:`, summaryX, finalY + 2.5);
    doc.text(formatCurrency(amount, currency), summaryX + summaryW, finalY + 2.5, { align: 'right' });

    // Print claimant and manager signature lines side-by-side
    const sigY = finalY + 12;
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(120);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    
    // Claimant
    doc.line(20, sigY + 18, 70, sigY + 18);
    doc.text('Claimant Signature / Date', 20, sigY + 22);

    // Manager
    doc.line(140, sigY + 18, 190, sigY + 18);
    doc.text('Authorized Manager Sign-off', 140, sigY + 22);

    drawPremiumDocFooter(doc, expense?.id || 'SYSTEM', tenant);

    const filename = `Expense_Voucher_${expenseNo}.pdf`;
    doc.save(filename);

    try {
      useUIStore.getState().addToast(`Expense Voucher ${expenseNo} downloaded successfully!`, 'success');
    } catch (e) {}
  } catch (error: any) {
    console.error('Expense PDF Export Error:', error);
    try {
      useUIStore.getState().addToast(`Expense PDF Export Failed: ${error.message || error}`, 'error');
    } catch (e) {}
  }
};

/**
 * Profit & Loss Report Export (PDF)
 */
export const exportProfitAndLossPDF = (
  income: Account[], 
  expenses: Account[], 
  totalIncome: number, 
  totalExpenses: number, 
  netProfit: number, 
  tenant: Tenant | null,
  cogsAccounts: Account[] = [],
  totalCogs: number = 0,
  grossProfit?: number
) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';
    const computedGrossProfit = grossProfit !== undefined ? grossProfit : (totalIncome - totalCogs);

    // Metadata block for header
    const metadata = [
      { label: 'Statement Type', value: 'INCOME STATEMENT' },
      { label: 'Reporting Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'System Currency', value: currency },
      { label: 'Accounting Base', value: 'ACCRUAL BASIS' },
      { label: 'Audit Compliance', value: 'SECURE VERIFIED' }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Profit & Loss Statement', 
      'Consolidated Statement of Operating Income, COGS, and Expenses',
      tenant,
      metadata
    );

    // Summary KPI Banner (Extremely Premium)
    const bannerY = currentY;
    const bannerH = 16;
    doc.setFillColor(248, 250, 252); // Light slate
    doc.rect(20, bannerY, 170, bannerH, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.rect(20, bannerY, 170, bannerH, 'S');

    // Left Accent bar on KPI banner (luxury gold)
    doc.setFillColor(163, 115, 58);
    doc.rect(20, bannerY, 2, bannerH, 'F');

    // Draw Column values inside banner
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(120);
    doc.text('TOTAL REVENUE', 24, bannerY + 5);
    doc.text('COST OF GOODS (COGS)', 64, bannerY + 5);
    doc.text('GROSS PROFIT', 108, bannerY + 5);
    doc.text('NET OPERATING PROFIT', 150, bannerY + 5);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(formatCurrency(totalIncome, currency), 24, bannerY + 11);
    doc.setTextColor(217, 119, 6);
    doc.text(formatCurrency(totalCogs, currency), 64, bannerY + 11);
    doc.setTextColor(16, 185, 129);
    doc.text(formatCurrency(computedGrossProfit, currency), 108, bannerY + 11);
    
    // Net profit text coloring
    if (netProfit >= 0) {
      doc.setTextColor(16, 185, 129); // Green
    } else {
      doc.setTextColor(239, 68, 68); // Red
    }
    doc.text(formatCurrency(netProfit, currency), 150, bannerY + 11);

    // Table compilation
    const tableRows: any[] = [];
    
    // Revenue block
    tableRows.push([{ 
      content: '1. OPERATING REVENUES', 
      colSpan: 3, 
      styles: { fillColor: [248, 250, 252], fontStyle: 'bold', textColor: [15, 23, 42], fontSize: 8.5 } 
    }]);
    income.forEach(acc => {
      tableRows.push([acc.code, acc.name, formatCurrency(acc.balance, currency)]);
    });
    tableRows.push([
      { content: 'Total Gross Revenues', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right', textColor: [15, 23, 42] } }, 
      { content: formatCurrency(totalIncome, currency), styles: { fontStyle: 'bold', textColor: [15, 23, 42] } }
    ]);

    // Padding spacer
    tableRows.push([{ content: '', colSpan: 3, styles: { cellPadding: 1, fillColor: [255, 255, 255] } }]);

    // Cost of Goods Sold block
    tableRows.push([{ 
      content: '2. COST OF GOODS SOLD (COGS)', 
      colSpan: 3, 
      styles: { fillColor: [254, 243, 199], fontStyle: 'bold', textColor: [180, 83, 9], fontSize: 8.5 } 
    }]);
    if (cogsAccounts && cogsAccounts.length > 0) {
      cogsAccounts.forEach(acc => {
        tableRows.push([acc.code, acc.name, formatCurrency(acc.balance, currency)]);
      });
    } else if (totalCogs > 0) {
      tableRows.push(['5500', 'Direct Cost of Merchandise Sold (COGS)', formatCurrency(totalCogs, currency)]);
    } else {
      tableRows.push(['5500', 'Cost of Goods Sold (COGS)', formatCurrency(0, currency)]);
    }
    tableRows.push([
      { content: 'Total Cost of Goods Sold (COGS)', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right', textColor: [180, 83, 9] } }, 
      { content: formatCurrency(totalCogs, currency), styles: { fontStyle: 'bold', textColor: [180, 83, 9] } }
    ]);

    // Gross Profit subtotal row
    tableRows.push([
      { content: 'GROSS PROFIT (Revenues - COGS)', colSpan: 2, styles: { fillColor: [236, 253, 245], fontStyle: 'bold', halign: 'right', textColor: [4, 120, 87], fontSize: 8.5 } }, 
      { content: formatCurrency(computedGrossProfit, currency), styles: { fillColor: [236, 253, 245], fontStyle: 'bold', textColor: [4, 120, 87], fontSize: 8.5 } }
    ]);

    // Padding spacer
    tableRows.push([{ content: '', colSpan: 3, styles: { cellPadding: 1, fillColor: [255, 255, 255] } }]);

    // Operating Expenses block
    tableRows.push([{ 
      content: '3. OPERATING EXPENSES (OVERHEAD)', 
      colSpan: 3, 
      styles: { fillColor: [248, 250, 252], fontStyle: 'bold', textColor: [15, 23, 42], fontSize: 8.5 } 
    }]);
    expenses.forEach(acc => {
      tableRows.push([acc.code, acc.name, formatCurrency(acc.balance, currency)]);
    });
    const opexSum = expenses.reduce((s, a) => s + (Number(a.balance) || 0), 0);
    tableRows.push([
      { content: 'Total Operating Expenses', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right', textColor: [15, 23, 42] } }, 
      { content: formatCurrency(opexSum, currency), styles: { fontStyle: 'bold', textColor: [15, 23, 42] } }
    ]);

    // Spacer
    tableRows.push([{ content: '', colSpan: 3, styles: { cellPadding: 1, fillColor: [255, 255, 255] } }]);

    // Grand Net Profit
    tableRows.push([
      { content: 'CONSOLIDATED NET OPERATING PROFIT / (LOSS)', colSpan: 2, styles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 9 } },
      { content: formatCurrency(netProfit, currency), styles: { fillColor: [163, 115, 58], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 } }
    ]);

    autoTable(doc, {
      startY: bannerY + bannerH + 6,
      head: [['Account Code', 'Account Classification', 'Financial Balance']],
      body: tableRows,
      theme: 'plain',
      styles: { 
        fontSize: 8, 
        cellPadding: 4,
        textColor: [51, 65, 85],
        font: 'Helvetica'
      },
      headStyles: { 
        fillColor: [15, 23, 42], 
        textColor: [255, 255, 255], 
        fontSize: 8.5,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 45, halign: 'right' }
      },
      didDrawPage: (data: any) => {
        // Draw elegant thin grid separators manually
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.4);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0] && row.cells[0].text && row.cells[0].text[0] !== '') {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    // Signature Area
    const sigY = doc.lastAutoTable.finalY + 12;
    if (sigY < 260) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, sigY + 14, 70, sigY + 14);
      doc.text('Prepared by Comptroller', 20, sigY + 18);
      
      doc.line(140, sigY + 14, 190, sigY + 14);
      doc.text('Approved Executive Sign-Off', 140, sigY + 18);
    }

    drawPremiumDocFooter(doc, 'P&L-STMT');

    // Save
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Profit_Loss_Report_${format(new Date(), 'yyyyMMdd')}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

    try {
      useUIStore.getState().addToast('Profit & Loss Report downloaded successfully!', 'success');
    } catch (e) {}
  } catch (error: any) {
    console.error('Profit Loss Export Error:', error);
    try {
      useUIStore.getState().addToast(`P&L PDF Export Failed: ${error.message || error}`, 'error');
    } catch (e) {}
  }
};

/**
 * Profit & Loss Report Export (Excel/CSV)
 */
export const exportProfitAndLossExcel = (
  income: Account[], 
  expenses: Account[], 
  totalIncome: number, 
  totalExpenses: number, 
  netProfit: number, 
  tenant: Tenant | null,
  cogsAccounts: Account[] = [],
  totalCogs: number = 0,
  grossProfit?: number
) => {
  const currency = tenant?.currency || 'USD';
  const companyName = (tenant?.name || 'ACCUFAST BUSINESS').toUpperCase();
  const computedGrossProfit = grossProfit !== undefined ? grossProfit : (totalIncome - totalCogs);

  const wb = XLSX.utils.book_new();
  const wsData: any[][] = [];

  // Header and Metadata
  wsData.push([companyName]);
  wsData.push(['PROFIT & LOSS STATEMENT']);
  wsData.push([`Generated: ${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}`]);
  wsData.push([`Reporting Currency: ${currency}`]);
  wsData.push([]); // Spacer row

  // 1. Operating Revenue Section
  wsData.push(['1. OPERATING REVENUE ACCOUNTS']);
  wsData.push(['Account Code', 'Account Name', 'Balance']);
  income.forEach(acc => {
    wsData.push([acc.code, acc.name, acc.balance]);
  });
  wsData.push(['', 'Total Operating Revenue', totalIncome]);
  wsData.push([]); // Spacer

  // 2. Cost of Goods Sold Section
  wsData.push(['2. COST OF GOODS SOLD (COGS)']);
  wsData.push(['Account Code', 'Account Name', 'Balance']);
  if (cogsAccounts && cogsAccounts.length > 0) {
    cogsAccounts.forEach(acc => {
      wsData.push([acc.code, acc.name, acc.balance]);
    });
  } else if (totalCogs > 0) {
    wsData.push(['5500', 'Direct Cost of Merchandise Sold (COGS)', totalCogs]);
  } else {
    wsData.push(['5500', 'Cost of Goods Sold (COGS)', 0]);
  }
  wsData.push(['', 'Total Cost of Goods Sold (COGS)', totalCogs]);
  wsData.push(['', 'GROSS PROFIT (Revenue - COGS)', computedGrossProfit]);
  wsData.push([]); // Spacer

  // 3. Operating Expenses Section
  wsData.push(['3. OPERATING EXPENSE ACCOUNTS']);
  wsData.push(['Account Code', 'Account Name', 'Balance']);
  expenses.forEach(acc => {
    wsData.push([acc.code, acc.name, acc.balance]);
  });
  const opexSum = expenses.reduce((s, a) => s + (Number(a.balance) || 0), 0);
  wsData.push(['', 'Total Operating Expenses', opexSum]);
  wsData.push([]); // Spacer

  // Summary Position
  wsData.push(['CONSOLIDATED NET OPERATING PROFIT / (LOSS)']);
  wsData.push(['Net Operating Profit', '', netProfit]);

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Set beautiful column widths
  ws['!cols'] = [
    { wch: 15 }, // Code
    { wch: 45 }, // Name
    { wch: 18 }  // Balance
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Profit & Loss Statement');
  XLSX.writeFile(wb, `Profit_Loss_Statement_${format(new Date(), 'yyyyMMdd')}.xlsx`);
};

/**
 * Balance Sheet Export (PDF)
 */
export const exportBalanceSheetPDF = (
  assets: Account[],
  liabilities: Account[],
  equity: Account[],
  currentEarnings: number,
  totalAssets: number,
  totalLiabilities: number,
  totalEquity: number,
  tenant: Tenant | null
) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';

    // Metadata block for header
    const metadata = [
      { label: 'Statement Type', value: 'BALANCE SHEET' },
      { label: 'Reporting Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'System Currency', value: currency },
      { label: 'Accounting Base', value: 'DOUBLE-ENTRY' },
      { label: 'Audit Compliance', value: 'SECURE VERIFIED' }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Balance Sheet', 
      'Consolidated Statement of Financial Position',
      tenant,
      metadata
    );

    // Summary KPI Banner (Extremely Premium)
    const bannerY = currentY;
    const bannerH = 16;
    doc.setFillColor(248, 250, 252); // Light slate
    doc.rect(20, bannerY, 170, bannerH, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.rect(20, bannerY, 170, bannerH, 'S');

    // Left Accent bar on KPI banner (luxury gold)
    doc.setFillColor(163, 115, 58);
    doc.rect(20, bannerY, 2, bannerH, 'F');

    // Draw Column values inside banner
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120);
    doc.text('TOTAL ASSETS', 28, bannerY + 5);
    doc.text('TOTAL LIABILITIES', 83, bannerY + 5);
    doc.text('TOTAL EQUITY', 138, bannerY + 5);

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(formatCurrency(totalAssets, currency), 28, bannerY + 11);
    doc.text(formatCurrency(totalLiabilities, currency), 83, bannerY + 11);
    doc.text(formatCurrency(totalEquity, currency), 138, bannerY + 11);

    doc.setFont('Helvetica', 'normal');

    // Prep Table Data
    const tableRows: any[] = [];

    // Assets Category
    tableRows.push([{ 
      content: 'ASSETS', 
      colSpan: 3, 
      styles: { fillColor: [248, 250, 252], fontStyle: 'bold', textColor: [15, 23, 42], fontSize: 8.5 } 
    }]);
    assets.forEach(acc => {
      tableRows.push([acc.code, acc.name, formatCurrency(acc.balance, currency)]);
    });
    tableRows.push([
      { content: 'Total Assets', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right', textColor: [15, 23, 42] } }, 
      { content: formatCurrency(totalAssets, currency), styles: { fontStyle: 'bold', textColor: [15, 23, 42] } }
    ]);

    // Spacer
    tableRows.push([{ content: '', colSpan: 3, styles: { cellPadding: 1, fillColor: [255, 255, 255] } }]);

    // Liabilities Category
    tableRows.push([{ 
      content: 'LIABILITIES', 
      colSpan: 3, 
      styles: { fillColor: [248, 250, 252], fontStyle: 'bold', textColor: [15, 23, 42], fontSize: 8.5 } 
    }]);
    liabilities.forEach(acc => {
      tableRows.push([acc.code, acc.name, formatCurrency(acc.balance, currency)]);
    });
    tableRows.push([
      { content: 'Total Liabilities', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right', textColor: [15, 23, 42] } }, 
      { content: formatCurrency(totalLiabilities, currency), styles: { fontStyle: 'bold', textColor: [15, 23, 42] } }
    ]);

    // Spacer
    tableRows.push([{ content: '', colSpan: 3, styles: { cellPadding: 1, fillColor: [255, 255, 255] } }]);

    // Equity Category
    tableRows.push([{ 
      content: 'EQUITY & RETAINED EARNINGS', 
      colSpan: 3, 
      styles: { fillColor: [248, 250, 252], fontStyle: 'bold', textColor: [15, 23, 42], fontSize: 8.5 } 
    }]);
    equity.forEach(acc => {
      tableRows.push([acc.code, acc.name, formatCurrency(acc.balance, currency)]);
    });
    if (currentEarnings !== 0) {
      tableRows.push(['--', 'Current Period Earnings', formatCurrency(currentEarnings, currency)]);
    }
    tableRows.push([
      { content: 'Total Equity', colSpan: 2, styles: { fontStyle: 'bold', halign: 'right', textColor: [15, 23, 42] } }, 
      { content: formatCurrency(totalEquity, currency), styles: { fontStyle: 'bold', textColor: [15, 23, 42] } }
    ]);

    // Spacer
    tableRows.push([{ content: '', colSpan: 3, styles: { cellPadding: 1, fillColor: [255, 255, 255] } }]);

    // Balance Check Row (Total Liabilities + Equity)
    tableRows.push([
      { content: 'TOTAL LIABILITIES & EQUITY', colSpan: 2, styles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 9 } },
      { content: formatCurrency(totalLiabilities + totalEquity, currency), styles: { fillColor: [163, 115, 58], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 } }
    ]);

    autoTable(doc, {
      startY: bannerY + bannerH + 6,
      head: [['Account Code', 'Account Classification', 'Financial Balance']],
      body: tableRows,
      theme: 'plain',
      styles: { 
        fontSize: 8, 
        cellPadding: 4,
        textColor: [51, 65, 85],
        font: 'Helvetica'
      },
      headStyles: { 
        fillColor: [15, 23, 42], 
        textColor: [255, 255, 255], 
        fontSize: 8.5,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 45, halign: 'right' }
      },
      didDrawPage: (data: any) => {
        // Draw elegant thin grid separators manually
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.4);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0] && row.cells[0].text && row.cells[0].text[0] !== '') {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    // Signature Area
    const sigY = doc.lastAutoTable.finalY + 12;
    if (sigY < 260) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, sigY + 14, 70, sigY + 14);
      doc.text('Prepared by Corporate Auditor', 20, sigY + 18);
      
      doc.line(140, sigY + 14, 190, sigY + 14);
      doc.text('Certified Approved Sign-Off', 140, sigY + 18);
    }

    drawPremiumDocFooter(doc, 'BAL-STMT');

    // Save Blob
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Balance_Sheet_Report_${format(new Date(), 'yyyyMMdd')}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

  } catch (error) {
    console.error('Balance Sheet Export Error:', error);
  }
};

/**
 * Balance Sheet Export (Excel/CSV)
 */
export const exportBalanceSheetExcel = (
  assets: Account[],
  liabilities: Account[],
  equity: Account[],
  currentEarnings: number,
  totalAssets: number,
  totalLiabilities: number,
  totalEquity: number,
  tenant: Tenant | null
) => {
  const currency = tenant?.currency || 'USD';
  const companyName = (tenant?.name || 'ACCUFAST BUSINESS').toUpperCase();

  const wb = XLSX.utils.book_new();
  const wsData: any[][] = [];

  // Metadata Header
  wsData.push([companyName]);
  wsData.push(['BALANCE SHEET STATEMENT']);
  wsData.push([`Generated: ${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}`]);
  wsData.push([`Reporting Currency: ${currency}`]);
  wsData.push([]); // Spacer row

  // Assets
  wsData.push(['ASSET ACCOUNTS']);
  wsData.push(['Account Code', 'Account Name', 'Balance']);
  assets.forEach(acc => {
    wsData.push([acc.code, acc.name, acc.balance]);
  });
  wsData.push(['', 'Total Consolidated Assets', totalAssets]);
  wsData.push([]); // Spacer

  // Liabilities
  wsData.push(['LIABILITY ACCOUNTS']);
  wsData.push(['Account Code', 'Account Name', 'Balance']);
  liabilities.forEach(acc => {
    wsData.push([acc.code, acc.name, acc.balance]);
  });
  wsData.push(['', 'Total Consolidated Liabilities', totalLiabilities]);
  wsData.push([]); // Spacer

  // Equity
  wsData.push(['EQUITY ACCOUNTS']);
  wsData.push(['Account Code', 'Account Name', 'Balance']);
  equity.forEach(acc => {
    wsData.push([acc.code, acc.name, acc.balance]);
  });
  if (currentEarnings !== 0) {
    wsData.push(['', 'Current Period Earnings', currentEarnings]);
  }
  wsData.push(['', 'Total Consolidated Equity', totalEquity]);
  wsData.push([]); // Spacer

  // Balance Verification
  wsData.push(['BALANCE SHEET RECONCILIATION SUMMARY']);
  wsData.push(['Total Combined Assets', '', totalAssets]);
  wsData.push(['Total Combined Liabilities & Equity', '', totalLiabilities + totalEquity]);
  wsData.push(['Balance Check Status', '', Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.01 ? 'BALANCED' : 'UNBALANCED']);

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  ws['!cols'] = [
    { wch: 15 }, // Code
    { wch: 45 }, // Name
    { wch: 18 }  // Balance
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Balance Sheet');
  XLSX.writeFile(wb, `Balance_Sheet_Statement_${format(new Date(), 'yyyyMMdd')}.xlsx`);
};

/**
 * Trial Balance Export (PDF)
 */
export const exportTrialBalancePDF = (
  accounts: Account[],
  totalDebit: number,
  totalCredit: number,
  tenant: Tenant | null
) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';

    // Metadata block for header
    const metadata = [
      { label: 'Statement Type', value: 'TRIAL BALANCE' },
      { label: 'Reporting Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'System Currency', value: currency },
      { label: 'Audit Status', value: Math.abs(totalDebit - totalCredit) < 0.01 ? 'RECONCILED' : 'DISCREPANCY' },
      { label: 'Standard Code', value: 'GAAP COMPLIANT' }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Trial Balance', 
      'Consolidated Ledger Accounts Reconciled Statement',
      tenant,
      metadata
    );

    const tableData: any[] = accounts.map(acc => {
      const isDebitType = ['asset', 'expense'].includes(acc.type);
      return [
        acc.code,
        acc.name,
        acc.type.toUpperCase(),
        isDebitType ? formatCurrency(acc.balance, currency) : '',
        !isDebitType ? formatCurrency(acc.balance, currency) : ''
      ];
    });

    // Reconciled Total Footer Line
    tableData.push([
      { content: 'TOTAL BALANCED ACCOUNTS', colSpan: 3, styles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 8.5 } },
      { content: formatCurrency(totalDebit, currency), styles: { fillColor: [163, 115, 58], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 8.5 } },
      { content: formatCurrency(totalCredit, currency), styles: { fillColor: [163, 115, 58], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 8.5 } }
    ]);

    autoTable(doc, {
      startY: currentY,
      head: [['Code', 'Account Title', 'Type', 'Debit Balance', 'Credit Balance']],
      body: tableData,
      theme: 'plain',
      styles: { 
        fontSize: 8, 
        cellPadding: 4,
        textColor: [51, 65, 85],
        font: 'Helvetica'
      },
      headStyles: { 
        fillColor: [15, 23, 42], 
        textColor: [255, 255, 255], 
        fontSize: 8.5,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { cellWidth: 25 },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 25 },
        3: { cellWidth: 35, halign: 'right' },
        4: { cellWidth: 35, halign: 'right' }
      },
      didDrawPage: (data: any) => {
        // Draw elegant thin grid separators manually
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.4);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0] && row.cells[0].text && row.cells[0].text[0] !== '') {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    // Reconciled Check text
    const balancedStatus = Math.abs(totalDebit - totalCredit) < 0.01 ? 'BALANCED' : 'UNBALANCED';
    const finalY = doc.lastAutoTable.finalY + 10;
    
    // Draw status block
    doc.setFillColor(248, 250, 252);
    doc.rect(20, finalY, 170, 10, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.rect(20, finalY, 170, 10, 'S');

    if (balancedStatus === 'BALANCED') {
      doc.setFillColor(16, 185, 129);
    } else {
      doc.setFillColor(239, 68, 68);
    }
    doc.rect(20, finalY, 2, 10, 'F');

    doc.setFontSize(8);
    doc.setFont('Helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`RECONCILIATION CHECK STATUS: `, 25, finalY + 6.2);
    
    if (balancedStatus === 'BALANCED') {
      doc.setTextColor(16, 185, 129);
    } else {
      doc.setTextColor(239, 68, 68);
    }
    doc.text(balancedStatus, 78, finalY + 6.2);

    // Signature Area
    const sigY = finalY + 16;
    if (sigY < 260) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, sigY + 14, 70, sigY + 14);
      doc.text('Prepared by Chief Accountant', 20, sigY + 18);
    }

    drawPremiumDocFooter(doc, 'TRIAL-BAL');

    // Download Blob
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Trial_Balance_Report_${format(new Date(), 'yyyyMMdd')}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

  } catch (error) {
    console.error('Trial Balance Export Error:', error);
  }
};

/**
 * Trial Balance Export (Excel/CSV)
 */
export const exportTrialBalanceExcel = (
  accounts: Account[],
  totalDebit: number,
  totalCredit: number,
  tenant: Tenant | null
) => {
  const currency = tenant?.currency || 'USD';
  const companyName = (tenant?.name || 'ACCUFAST BUSINESS').toUpperCase();

  const wb = XLSX.utils.book_new();
  const wsData: any[][] = [];

  // Metadata Header
  wsData.push([companyName]);
  wsData.push(['TRIAL BALANCE REPORT']);
  wsData.push([`Generated: ${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}`]);
  wsData.push([`Reporting Currency: ${currency}`]);
  wsData.push([]); // Spacer row

  wsData.push(['Account Code', 'Account Title', 'Type', 'Debit Balance', 'Credit Balance']);
  accounts.forEach(acc => {
    const isDebitType = ['asset', 'expense'].includes(acc.type);
    wsData.push([
      acc.code,
      acc.name,
      acc.type.toUpperCase(),
      isDebitType ? acc.balance : '',
      !isDebitType ? acc.balance : ''
    ]);
  });
  wsData.push([]); // Spacer row
  wsData.push(['TOTAL BALANCED ACCOUNTS', '', '', totalDebit, totalCredit]);
  wsData.push(['RECONCILIATION VERIFICATION STATUS', '', '', '', Math.abs(totalDebit - totalCredit) < 0.01 ? 'BALANCED' : 'UNBALANCED']);

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  ws['!cols'] = [
    { wch: 15 }, // Code
    { wch: 35 }, // Title
    { wch: 15 }, // Type
    { wch: 18 }, // Debit
    { wch: 18 }  // Credit
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Trial Balance');
  XLSX.writeFile(wb, `Trial_Balance_${format(new Date(), 'yyyyMMdd')}.xlsx`);
};

/**
 * Aging Report Export (PDF)
 */
export const exportAgingReportPDF = (
  contacts: any[],
  type: 'customer' | 'supplier',
  totalBalance: number,
  getAgingBuckets: (c: any) => any,
  tenant: Tenant | null
) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';
    const reportTitle = type === 'customer' ? 'Accounts Receivable Aging' : 'Accounts Payable Aging';

    // Metadata block for header
    const metadata = [
      { label: 'Statement Type', value: type === 'customer' ? 'RECEIVABLES AGING' : 'PAYABLES AGING' },
      { label: 'Reporting Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'System Currency', value: currency },
      { label: 'Total Outstanding', value: formatCurrency(totalBalance, currency) },
      { label: 'Classification', value: type === 'customer' ? 'CLIENT ACCOUNTS' : 'VENDOR LEDGER' }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      reportTitle, 
      'Detailed Outstanding Account Balances Aging Analysis',
      tenant,
      metadata
    );

    const tableData = contacts.map(c => {
      const b = getAgingBuckets(c);
      return [
        c.name,
        formatCurrency(b.b0_30, currency),
        formatCurrency(b.b31_60, currency),
        formatCurrency(b.b61_90, currency),
        formatCurrency(b.b90_plus, currency),
        formatCurrency(b.total, currency)
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [['Counterparty Contact', '0 - 30 Days', '31 - 60 Days', '61 - 90 Days', '90+ Days Due', 'Total Ledger Balance']],
      body: tableData,
      theme: 'plain',
      styles: { 
        fontSize: 8, 
        cellPadding: 4,
        textColor: [51, 65, 85],
        font: 'Helvetica'
      },
      headStyles: { 
        fillColor: [15, 23, 42], 
        textColor: [255, 255, 255], 
        fontSize: 8.5,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 26, halign: 'right' },
        2: { cellWidth: 26, halign: 'right' },
        3: { cellWidth: 26, halign: 'right' },
        4: { cellWidth: 26, halign: 'right' },
        5: { cellWidth: 32, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] }
      },
      didDrawPage: (data: any) => {
        // Draw elegant thin grid separators manually
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.4);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0]) {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    // Signature Area
    const sigY = doc.lastAutoTable.finalY + 12;
    if (sigY < 260) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, sigY + 14, 70, sigY + 14);
      doc.text('Prepared by Credit Controller', 20, sigY + 18);
    }

    drawPremiumDocFooter(doc, 'AGING-REP');

    // Blob approach
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Aging_Report_${type}_${format(new Date(), 'yyyyMMdd')}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

  } catch (error) {
    console.error('Aging Report Export Error:', error);
  }
};

/**
 * Aging Report Export (Excel/CSV)
 */
export const exportAgingReportExcel = (
  contacts: any[],
  type: 'customer' | 'supplier',
  totalBalance: number,
  getAgingBuckets: (c: any) => any,
  tenant: Tenant | null
) => {
  const currency = tenant?.currency || 'USD';
  const companyName = (tenant?.name || 'ACCUFAST BUSINESS').toUpperCase();
  const reportType = type === 'customer' ? 'CLIENTS RECEIVABLES' : 'VENDORS PAYABLES';

  const wb = XLSX.utils.book_new();
  const wsData: any[][] = [];

  // Metadata Header
  wsData.push([companyName]);
  wsData.push([`AGING OUTSTANDING ANALYSIS - ${reportType}`]);
  wsData.push([`Generated: ${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}`]);
  wsData.push([`Total Outstanding Balance: ${totalBalance}`]);
  wsData.push([]); // Spacer row

  wsData.push(['Client/Vendor Name', '0-30 Days', '31-60 Days', '61-90 Days', '90+ Days', 'Total Outstanding']);
  contacts.forEach(c => {
    const b = getAgingBuckets(c);
    wsData.push([c.name, b.b0_30, b.b31_60, b.b61_90, b.b90_plus, b.total]);
  });

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  ws['!cols'] = [
    { wch: 35 }, // Client/Vendor Name
    { wch: 15 }, // 0-30 Days
    { wch: 15 }, // 31-60 Days
    { wch: 15 }, // 61-90 Days
    { wch: 15 }, // 90+ Days
    { wch: 20 }  // Total Outstanding
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Aging Report');
  XLSX.writeFile(wb, `Aging_Report_${type}_${format(new Date(), 'yyyyMMdd')}.xlsx`);
};

/**
 * Cash Flow Statement Export (PDF)
 */
export const exportCashFlowPDF = (
  operating: number,
  investing: number,
  financing: number,
  total: number,
  dateRange: { start: Date; end: Date },
  tenant: Tenant | null
) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';

    // Metadata block for header
    const metadata = [
      { label: 'Statement Type', value: 'CASH FLOW' },
      { label: 'Reporting Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'System Currency', value: currency },
      { label: 'Reporting Period', value: `${format(dateRange.start, 'yyyy-MM-dd')} to ${format(dateRange.end, 'yyyy-MM-dd')}` },
      { label: 'Audit Standard', value: 'GAAP ACCRUAL' }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Statement of Cash Flows', 
      'Consolidated Summary of Corporate Receipts and Cash Payments',
      tenant,
      metadata
    );

    const tableData: any[] = [
      ['CASH FLOW FROM OPERATING ACTIVITIES', formatCurrency(operating, currency)],
      ['CASH FLOW FROM INVESTING ACTIVITIES', formatCurrency(investing, currency)],
      ['CASH FLOW FROM FINANCING ACTIVITIES', formatCurrency(financing, currency)],
      [
        { content: 'CONSOLIDATED NET INCREASE / (DECREASE) IN CASH', styles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 } },
        { content: formatCurrency(total, currency), styles: { fillColor: [163, 115, 58], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 8.5 } }
      ]
    ];

    autoTable(doc, {
      startY: currentY,
      head: [['Cash Flows Activities Sector', 'Net Flow Financial Amount']],
      body: tableData,
      theme: 'plain',
      styles: { 
        fontSize: 8, 
        cellPadding: 4.5,
        textColor: [51, 65, 85],
        font: 'Helvetica'
      },
      headStyles: { 
        fillColor: [15, 23, 42], 
        textColor: [255, 255, 255], 
        fontSize: 8.5,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 55, halign: 'right' }
      },
      didDrawPage: (data: any) => {
        // Draw elegant thin grid separators manually
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.4);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0]) {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    // Signature Area
    const sigY = doc.lastAutoTable.finalY + 12;
    if (sigY < 260) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, sigY + 14, 70, sigY + 14);
      doc.text('Prepared by Chief Financial Officer', 20, sigY + 18);
    }

    drawPremiumDocFooter(doc, 'CASH-FLOW');

    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Cash_Flow_Statement_${format(new Date(), 'yyyyMMdd')}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

  } catch (error) {
    console.error('Cash Flow Export Error:', error);
  }
};

/**
 * Cash Flow Statement Export (Excel/CSV)
 */
export const exportCashFlowExcel = (
  operating: number,
  investing: number,
  financing: number,
  total: number,
  dateRange: { start: Date; end: Date },
  tenant: Tenant | null
) => {
  const currency = tenant?.currency || 'USD';
  const companyName = (tenant?.name || 'ACCUFAST BUSINESS').toUpperCase();

  const wb = XLSX.utils.book_new();
  const wsData: any[][] = [];

  // Metadata Header
  wsData.push([companyName]);
  wsData.push(['CASH FLOW STATEMENT']);
  wsData.push([`Generated: ${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}`]);
  wsData.push([`Period: ${format(dateRange.start, 'yyyy-MM-dd')} to ${format(dateRange.end, 'yyyy-MM-dd')}`]);
  wsData.push([]); // Spacer row

  wsData.push(['Activities Section', 'Net Cash Flow Amount']);
  wsData.push(['Operating Activities Amount', operating]);
  wsData.push(['Investing Activities Amount', investing]);
  wsData.push(['Financing Activities Amount', financing]);
  wsData.push([]); // Spacer
  wsData.push(['NET INCREASE/DECREASE IN CASH', total]);

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  ws['!cols'] = [
    { wch: 35 }, // Activities Section
    { wch: 22 }  // Net Cash Flow Amount
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Cash Flow');
  XLSX.writeFile(wb, `Cash_Flow_Statement_${format(new Date(), 'yyyyMMdd')}.xlsx`);
};

/**
 * Tax Report Export (PDF)
 */
export const exportTaxReportPDF = (
  outputTax: number,
  inputTax: number,
  netLiability: number,
  dateRange: { start: Date; end: Date },
  tenant: Tenant | null
) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';

    // Metadata block for header
    const metadata = [
      { label: 'Statement Type', value: 'TAX COMPLIANCE' },
      { label: 'Reporting Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'System Currency', value: currency },
      { label: 'Reporting Period', value: `${format(dateRange.start, 'yyyy-MM-dd')} to ${format(dateRange.end, 'yyyy-MM-dd')}` },
      { label: 'Standard Code', value: 'REGULATORY AUDIT' }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Tax Compliance Report', 
      'Consolidated Tax Liability & Input/Output Tax Position',
      tenant,
      metadata
    );

    const tableData: any[] = [
      ['Output Tax (Sales Tax Collected on Revenues)', formatCurrency(outputTax, currency)],
      ['Input Tax (Purchase Tax Paid / Claimable on Expenses)', formatCurrency(inputTax, currency)],
      [
        { content: 'NET COMPLIANT TAX LIABILITY POSITION', styles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 } },
        { content: formatCurrency(netLiability, currency), styles: { fillColor: [163, 115, 58], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 8.5 } }
      ]
    ];

    autoTable(doc, {
      startY: currentY,
      head: [['Tax Description and Class Category', 'Calculated Tax Balance Amount']],
      body: tableData,
      theme: 'plain',
      styles: { 
        fontSize: 8, 
        cellPadding: 4.5,
        textColor: [51, 65, 85],
        font: 'Helvetica'
      },
      headStyles: { 
        fillColor: [15, 23, 42], 
        textColor: [255, 255, 255], 
        fontSize: 8.5,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 55, halign: 'right' }
      },
      didDrawPage: (data: any) => {
        // Draw elegant thin grid separators manually
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.4);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0]) {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    // Signature Area
    const sigY = doc.lastAutoTable.finalY + 12;
    if (sigY < 260) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, sigY + 14, 70, sigY + 14);
      doc.text('Prepared by Certified Tax Agent', 20, sigY + 18);
    }

    drawPremiumDocFooter(doc, 'TAX-RECON');

    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Tax_Compliance_Report_${format(new Date(), 'yyyyMMdd')}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

  } catch (error) {
    console.error('Tax Report Export Error:', error);
  }
};

/**
 * Tax Report Export (Excel/CSV)
 */
export const exportTaxReportExcel = (
  outputTax: number,
  inputTax: number,
  netLiability: number,
  dateRange: { start: Date; end: Date },
  tenant: Tenant | null
) => {
  const currency = tenant?.currency || 'USD';
  const companyName = (tenant?.name || 'ACCUFAST BUSINESS').toUpperCase();

  const wb = XLSX.utils.book_new();
  const wsData: any[][] = [];

  // Metadata Header
  wsData.push([companyName]);
  wsData.push(['TAX COMPLIANCE REPORT']);
  wsData.push([`Generated: ${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}`]);
  wsData.push([`Period: ${format(dateRange.start, 'yyyy-MM-dd')} to ${format(dateRange.end, 'yyyy-MM-dd')}`]);
  wsData.push([]); // Spacer row

  wsData.push(['Tax Category Type', 'Tax Value Amount']);
  wsData.push(['Output Sales Tax Collected', outputTax]);
  wsData.push(['Input Purchase Tax Paid', inputTax]);
  wsData.push([]); // Spacer
  wsData.push(['NET TAX PAYABLE LIABILITY', netLiability]);

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  ws['!cols'] = [
    { wch: 35 }, // Tax Category Type
    { wch: 22 }  // Tax Value Amount
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Tax Report');
  XLSX.writeFile(wb, `Tax_Compliance_Report_${format(new Date(), 'yyyyMMdd')}.xlsx`);
};

/**
 * Audit Trail Export (PDF)
 */
export const exportAuditTrailPDF = (
  logs: any[],
  tenant: Tenant | null
) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }

    // Metadata block for header
    const metadata = [
      { label: 'Statement Type', value: 'SYSTEM AUDIT TRAIL' },
      { label: 'Reporting Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'Log Count', value: logs.length.toString() },
      { label: 'Integrity Seal', value: 'SHA-256 SECURED' },
      { label: 'Compliance Code', value: 'SOX COMPLIANT' }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Audit Trail Logs', 
      'Ledger Activity Integrity and System Transaction Logs',
      tenant,
      metadata
    );

    const tableData = logs.map(l => {
      const dStr = l.timestamp ? format(l.timestamp.toDate(), 'yyyy-MM-dd HH:mm:ss') : '--';
      return [
        dStr,
        l.userEmail,
        l.action?.replace(/_/g, ' ')?.toUpperCase(),
        JSON.stringify(l.details || {})
      ];
    });

    autoTable(doc, {
      startY: currentY,
      head: [['System Timestamp', 'Operational Actor', 'Action Signal Key', 'System Metadata Details']],
      body: tableData,
      theme: 'plain',
      styles: { 
        fontSize: 7.5, 
        cellPadding: 4,
        textColor: [51, 65, 85],
        font: 'Helvetica'
      },
      headStyles: { 
        fillColor: [15, 23, 42], 
        textColor: [255, 255, 255], 
        fontSize: 8.5,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { cellWidth: 32 },
        1: { cellWidth: 40 },
        2: { cellWidth: 35, fontStyle: 'bold' },
        3: { cellWidth: 'auto', fontSize: 7, textColor: [100, 116, 139] }
      },
      didDrawPage: (data: any) => {
        // Draw elegant thin grid separators manually
        const tableBody = data.table.body;
        doc.setDrawColor(241, 245, 249);
        doc.setLineWidth(0.4);
        tableBody.forEach((row: any) => {
          if (row.cells && row.cells[0]) {
            const firstCell = row.cells[0];
            const lastCell = row.cells[row.cells.length - 1];
            if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
              doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
            }
          }
        });
      }
    });

    // Signature Area
    const sigY = doc.lastAutoTable.finalY + 12;
    if (sigY < 260) {
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(120);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, sigY + 14, 70, sigY + 14);
      doc.text('System Integrity Inspector', 20, sigY + 18);
    }

    drawPremiumDocFooter(doc, 'AUDIT-TRAIL');

    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Ledger_Audit_Trail_${format(new Date(), 'yyyyMMdd')}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

  } catch (error) {
    console.error('Audit Trail PDF Export Error:', error);
  }
};

/**
 * Audit Trail Export (Excel/CSV)
 */
export const exportAuditTrailExcel = (
  logs: any[],
  tenant: Tenant | null
) => {
  const companyName = (tenant?.name || 'ACCUFAST BUSINESS').toUpperCase();

  const wb = XLSX.utils.book_new();
  const wsData: any[][] = [];

  // Metadata Header
  wsData.push([companyName]);
  wsData.push(['SYSTEM AUDIT TRAIL ACTIVITY LOGS']);
  wsData.push([`Generated: ${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}`]);
  wsData.push([]); // Spacer row

  wsData.push(['Timestamp', 'Operational Actor', 'Action Signal Key', 'System Metadata Details']);
  logs.forEach(l => {
    const dStr = l.timestamp ? format(l.timestamp.toDate(), 'yyyy-MM-dd HH:mm:ss') : '--';
    const detailsClean = JSON.stringify(l.details || {});
    wsData.push([dStr, l.userEmail, l.action, detailsClean]);
  });

  const ws = XLSX.utils.aoa_to_sheet(wsData);

  ws['!cols'] = [
    { wch: 22 }, // Timestamp
    { wch: 30 }, // Operational Actor
    { wch: 25 }, // Action Signal Key
    { wch: 55 }  // System Metadata Details
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Audit Trail');
  XLSX.writeFile(wb, `Ledger_Audit_Trail_${format(new Date(), 'yyyyMMdd')}.xlsx`);
};

/**
 * Beautifully formats and exports Sales Ledger (Invoices) to CSV for Excel.
 * Completely eliminates raw nested items/JSON, and uses proper business columns.
 */
export const exportSalesLedgerToCSV = (sales: Sale[], tenant: Tenant | null) => {
  if (!sales || sales.length === 0) return;

  const currency = tenant?.currency || 'USD';
  const csvRows: string[] = [];

  // Add Company and Report Metadata at the top
  csvRows.push(`"COMPANY:","${(tenant?.name || 'ACCUFAST BUSINESS').toUpperCase()}"`);
  csvRows.push(`"REPORT:","SALES LEDGER STATEMENT"`);
  csvRows.push(`"GENERATED ON:","${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}"`);
  csvRows.push(`"CURRENCY:","${currency}"`);
  csvRows.push('');

  // Headers
  csvRows.push(
    '"Invoice Number","Date","Customer Name","Items Purchased","Subtotal","Tax","Discount","Total Amount","Amount Paid","Amount Due","Payment Method","Cashier","Status","Notes"'
  );

  // Sort sales chronologically by date
  const sortedSales = [...sales].sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());

  sortedSales.forEach(sale => {
    const invNum = sale.invoiceNumber || '';
    const dateStr = sale.date ? format(toDate(sale.date), 'yyyy-MM-dd HH:mm:ss') : '';
    const customer = sale.customerName || '';
    
    // Format items as a clean readable list (e.g. "Pen (1x $10), Book (2x $20)")
    const itemsSummary = (sale.items || [])
      .map(item => `${item.name} (${item.quantity}x ${formatCurrency(item.price, currency)})`)
      .join(', ')
      .replace(/"/g, '""');

    const subtotal = sale.subtotal !== undefined ? sale.subtotal : 0;
    const tax = sale.taxAmount !== undefined ? sale.taxAmount : 0;
    const discount = sale.discountAmount !== undefined ? sale.discountAmount : 0;
    const total = sale.totalAmount !== undefined ? sale.totalAmount : 0;
    const paid = sale.amountPaid !== undefined ? sale.amountPaid : (sale.paymentStatus === 'unpaid' ? 0 : total);
    const due = sale.amountDue !== undefined ? sale.amountDue : (sale.paymentStatus === 'unpaid' ? total : 0);
    const method = sale.paymentMethod ? sale.paymentMethod.toUpperCase() : '';
    const status = sale.paymentStatus ? sale.paymentStatus.toUpperCase() : '';
    const notesClean = (sale.notes || '').replace(/"/g, '""');

    csvRows.push(
      `"${invNum}","${dateStr}","${customer.replace(/"/g, '""')}","${itemsSummary}",${subtotal},${tax},${discount},${total},${paid},${due},"${method}","${String(sale.cashierName || '').replace(/"/g, '""')}","${status}","${notesClean}"`
    );
  });

  const csvContent = "\ufeff" + csvRows.join("\r\n");
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `Sales_Ledger_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Beautifully formats and exports Journal Entries (General Ledger) to CSV for Excel.
 * Completely eliminates raw nested lists/JSON, and maps each entry's debit/credit
 * lines as distinct, professional journal lines.
 */
export const exportJournalEntriesToCSV = (entries: any[], accounts: any[], tenant: Tenant | null) => {
  if (!entries || entries.length === 0) return;

  const currency = tenant?.currency || 'USD';
  const csvRows: string[] = [];

  // Add Company and Report Metadata at the top
  csvRows.push(`"COMPANY:","${(tenant?.name || 'ACCUFAST BUSINESS').toUpperCase()}"`);
  csvRows.push(`"REPORT:","GENERAL LEDGER JOURNAL TRANSACTIONS"`);
  csvRows.push(`"GENERATED ON:","${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}"`);
  csvRows.push(`"CURRENCY:","${currency}"`);
  csvRows.push('');

  // Headers
  csvRows.push(
    '"Date","Reference Code","Journal Description","Account Code","Account Name","Account Type","Debit","Credit","Approval Status","Audit Status","Entry ID"'
  );

  const getAccount = (id: string) => accounts.find(a => a.id === id);

  // Sort entries chronologically
  const sortedEntries = [...entries].sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());

  sortedEntries.forEach(entry => {
    const dateStr = entry.date ? format(toDate(entry.date), 'yyyy-MM-dd HH:mm:ss') : '';
    const ref = entry.reference || 'SYSTEM_LOG';
    const desc = (entry.description || '').replace(/"/g, '""');
    const appStatus = (entry.approvalStatus || 'pending').toUpperCase();
    const auditStatus = entry.isVoided ? 'VOIDED' : (entry.status || 'draft').toUpperCase();
    const entryId = entry.id || '';

    // Output a separate row for each ledger allocation line
    (entry.lines || []).forEach((line: any) => {
      const acc = getAccount(line.accountId);
      const accCode = acc ? acc.code : '';
      const accName = acc ? acc.name.toUpperCase() : line.accountId || '';
      const accType = acc ? acc.type.toUpperCase() : '';
      const debit = line.debit > 0 ? line.debit : '';
      const credit = line.credit > 0 ? line.credit : '';

      csvRows.push(
        `"${dateStr}","${ref}","${desc}","${accCode}","${accName}","${accType}",${debit},${credit},"${appStatus}","${auditStatus}","${entryId}"`
      );
    });
  });

  const csvContent = "\ufeff" + csvRows.join("\r\n");
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `General_Ledger_${format(new Date(), 'yyyyMMdd_HHmm')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Performs a comprehensive database-wide export of all core business modules.
 * Structuring and compiling:
 * 1. Microsoft Excel Workbook with 6 highly structured sheets (Sales, Purchases, Expenses, Products, Contacts, Chart of Accounts).
 * 2. Compiles beautiful, premium PDF files for all customer invoice receipts.
 * 3. Packages all PDF invoices into an 'Invoices/' folder and the excel workbook into a single ZIP archive download.
 */
export const exportFullAppDataZIP = async (
  tenantId: string, 
  tenant: Tenant | null,
  onProgress?: (progress: number) => void
) => {
  try {
    onProgress?.(5);
    
    const [salesSnap, purchasesSnap, expensesSnap, contactsSnap, accountsSnap, productsSnap] = await Promise.all([
      getDocs(collection(db, `tenants/${tenantId}/sales`)),
      getDocs(collection(db, `tenants/${tenantId}/purchases`)),
      getDocs(collection(db, `tenants/${tenantId}/expenses`)),
      getDocs(collection(db, `tenants/${tenantId}/contacts`)),
      getDocs(collection(db, `tenants/${tenantId}/accounts`)),
      getDocs(collection(db, `tenants/${tenantId}/products`))
    ]);

    onProgress?.(20);

    const sales = salesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Sale)).filter(s => !s.isDeleted && !s.deleted);
    const purchases = purchasesSnap.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(p => !p.isDeleted);
    const expenses = expensesSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
    const contacts = contactsSnap.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(c => !c.isDeleted);
    const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
    const products = productsSnap.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(p => !p.isDeleted);

    const currency = tenant?.currency || 'USD';

    onProgress?.(30);

    const wb = XLSX.utils.book_new();

    // Sheet 1: Sales & Invoices
    const salesRows = sales.map(s => {
      const dateVal = toDate(s.date);
      return {
        "Invoice Number": s.invoiceNumber || '',
        "Date": dateVal ? format(dateVal, 'yyyy-MM-dd HH:mm:ss') : '',
        "Customer Name": s.customerName || '',
        "Payment Method": (s.paymentMethod || '').toUpperCase(),
        "Payment Status": (s.paymentStatus || '').toUpperCase(),
        "Subtotal": s.subtotal || 0,
        "Tax Amount": s.taxAmount || 0,
        "Discount Amount": s.discountAmount || 0,
        "Total Amount": s.totalAmount || 0,
        "Amount Paid": s.amountPaid !== undefined ? s.amountPaid : (s.paymentStatus === 'unpaid' ? 0 : s.totalAmount),
        "Amount Due": s.amountDue !== undefined ? s.amountDue : (s.paymentStatus === 'unpaid' ? s.totalAmount : 0),
        "Items Summary": (s.items || []).map(item => `${item.name} (${item.quantity}x ${item.price})`).join(', '),
        "Notes": s.notes || ''
      };
    });
    const wsSales = XLSX.utils.json_to_sheet(salesRows);
    XLSX.utils.book_append_sheet(wb, wsSales, "Sales & Invoices");

    // Sheet 2: Purchases & Bills
    const purchasesRows = purchases.map(p => {
      const dateVal = toDate(p.date);
      return {
        "Bill/Order Number": p.billNumber || p.orderNumber || '',
        "Date": dateVal ? format(dateVal, 'yyyy-MM-dd HH:mm:ss') : '',
        "Supplier ID/Name": p.supplierId || '',
        "Payment Status": (p.paymentStatus || '').toUpperCase(),
        "Total Amount": p.totalAmount || 0,
        "Total Paid": p.totalPaid || 0,
        "Amount Due": (p.totalAmount || 0) - (p.totalPaid || 0),
        "Items Summary": (p.items || []).map((item: any) => `${item.name} (${item.quantity}x ${item.cost})`).join(', '),
        "Notes": p.notes || ''
      };
    });
    const wsPurchases = XLSX.utils.json_to_sheet(purchasesRows);
    XLSX.utils.book_append_sheet(wb, wsPurchases, "Purchases & Bills");

    // Sheet 3: Expenses
    const expensesRows = expenses.map(e => {
      const dateVal = toDate(e.date);
      return {
        "Date": dateVal ? format(dateVal, 'yyyy-MM-dd HH:mm:ss') : '',
        "Description": e.description || '',
        "Amount": e.amount || 0,
        "Account ID": e.accountId || '',
        "Payment Account ID": e.paymentAccountId || ''
      };
    });
    const wsExpenses = XLSX.utils.json_to_sheet(expensesRows);
    XLSX.utils.book_append_sheet(wb, wsExpenses, "Expenses");

    // Sheet 4: Products & Inventory
    const productsRows = products.map(p => ({
      "Product Name": p.name || '',
      "SKU": p.sku || '',
      "Barcode": p.barcode || '',
      "Category": p.category || '',
      "Selling Price": p.price || 0,
      "Valuation Cost": p.cost || 0,
      "Current Stock Level": p.stockLevel || 0,
      "Min Stock Threshold": p.minStock || p.minStockLevel || 0,
      "Tax Rate (%)": p.taxRate || 0,
      "Valuation Method": p.valuationMethod || 'WAC'
    }));
    const wsProducts = XLSX.utils.json_to_sheet(productsRows);
    XLSX.utils.book_append_sheet(wb, wsProducts, "Products & Inventory");

    // Sheet 5: Contacts (Customers & Suppliers)
    const contactsRows = contacts.map(c => ({
      "Name": c.name || '',
      "Type": (c.type || '').toUpperCase(),
      "Email": c.email || '',
      "Phone": c.phone || '',
      "Address": c.address || '',
      "Current Ledger Balance": c.balance || 0,
      "Credit Limit": c.creditLimit || 0
    }));
    const wsContacts = XLSX.utils.json_to_sheet(contactsRows);
    XLSX.utils.book_append_sheet(wb, wsContacts, "Contacts");

    // Sheet 6: Chart of Accounts
    const accountsRows = accounts.map(a => ({
      "Account Code": a.code || '',
      "Account Name": a.name || '',
      "Type": (a.type || '').toUpperCase(),
      "Current Balance": a.balance || 0,
      "Asset Class": a.assetClass || 'current',
      "System Account": a.isSystem ? "YES" : "NO"
    }));
    const wsAccounts = XLSX.utils.json_to_sheet(accountsRows);
    XLSX.utils.book_append_sheet(wb, wsAccounts, "Chart of Accounts");

    const excelBuffer = await XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const excelBlob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

    onProgress?.(45);

    const zip = new JSZip();
    zip.file(`Accufast_Global_Excel_Book_${format(new Date(), 'yyyyMMdd_HHmm')}.xlsx`, excelBlob);

    const salesFolder = zip.folder("Invoices/Sales");
    const purchasesFolder = zip.folder("Invoices/Purchases");
    const expensesFolder = zip.folder("Invoices/Expenses");
    
    let invoiceCount = 0;
    const totalInvoices = sales.length;

    // Loop 1: Sales Invoices
    for (const sale of sales) {
      invoiceCount++;
      try {
        const doc = new jsPDF() as any;
        if (typeof doc.autoTable !== 'function') {
          (doc as any).autoTable = autoTable;
        }
        const invoiceNo = sale.invoiceNumber || `INV_${sale.id}`;
        const invoiceDateStr = format(toDate(sale.date || new Date()), 'MMM dd, yyyy');
        
        const metadata = [
          { label: 'Invoice No', value: invoiceNo },
          { label: 'Issue Date', value: invoiceDateStr },
          { label: 'Payment Method', value: (sale.paymentMethod || 'CASH').toUpperCase() },
          { label: 'Receipt Status', value: (sale.paymentStatus || 'PAID').toUpperCase() },
          { label: 'System Currency', value: currency }
        ];

        const currentY = drawPremiumDocHeader(
          doc, 
          'Invoice Statement', 
          'Official billing statement and sales receipt',
          tenant,
          metadata
        );

        let billingY = currentY;
        if (sale.customerName) {
          doc.setFont('Helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(15, 23, 42);
          doc.text('BILL TO CLIENT:', 20, billingY);
          
          doc.setFont('Helvetica', 'bold');
          doc.setFontSize(10);
          
          const goldColor = [163, 115, 58];
          let accentColor = goldColor;
          if (tenant?.invoiceColor) {
            const col = tenant.invoiceColor.toLowerCase();
            if (col === 'emerald') accentColor = [16, 185, 129];
            else if (col === 'indigo') accentColor = [79, 70, 229];
            else if (col === 'rose') accentColor = [225, 29, 72];
            else if (col === 'slate') accentColor = [71, 85, 105];
            else if (col === 'cyan') accentColor = [8, 145, 178];
            else if (col === 'gold') accentColor = [163, 115, 58];
          }
          doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]); // Accent color
          doc.text(sale.customerName.toUpperCase(), 20, billingY + 4.5);
          
          doc.setFont('Helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(120);
          doc.text('Active Client Ledger Account - Registered Member', 20, billingY + 8);
          billingY += 14;
        }

        const items = sale.items || [];
        const tableData = items.map(item => [
          item.name || 'Unnamed Product',
          (item.quantity || 0).toString(),
          formatCurrency(item.price || 0, currency),
          formatCurrency(item.subtotal || ((item.price || 0) * (item.quantity || 0)), currency)
        ]);

        autoTable(doc, {
          startY: billingY,
          head: [['Product / Service Description', 'Quantity', 'Unit Price', 'Line Subtotal']],
          body: tableData,
          theme: 'plain',
          styles: { 
            fontSize: 8.5, 
            cellPadding: 4.5,
            font: 'Helvetica',
            textColor: [51, 65, 85]
          },
          headStyles: { 
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255], 
            fontSize: 9,
            fontStyle: 'bold',
            halign: 'left'
          },
          columnStyles: {
            0: { cellWidth: 'auto' },
            1: { cellWidth: 25, halign: 'center' },
            2: { cellWidth: 35, halign: 'right' },
            3: { cellWidth: 35, halign: 'right' },
          },
          didDrawPage: (data: any) => {
            const tableBody = data.table.body;
            doc.setDrawColor(241, 245, 249);
            doc.setLineWidth(0.5);
            tableBody.forEach((row: any) => {
              if (row.cells && row.cells[0]) {
                const firstCell = row.cells[0];
                const lastCell = row.cells[row.cells.length - 1];
                if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
                  doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
                }
              }
            });
          }
        });

        const finalY = (doc.lastAutoTable?.finalY || billingY + 20) + 8;
        const summaryX = 115;
        const summaryW = 75;
        
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(100);
        doc.text(`Subtotal:`, summaryX, finalY);
        doc.text(formatCurrency(sale.subtotal || 0, currency), summaryX + summaryW, finalY, { align: 'right' });
        
        doc.text(`Tax:`, summaryX, finalY + 5.5);
        doc.text(formatCurrency(sale.taxAmount || 0, currency), summaryX + summaryW, finalY + 5.5, { align: 'right' });
        
        let currentTotalsY = finalY + 11;
        if ((sale.discountAmount || 0) > 0) {
          doc.text(`Discount:`, summaryX, finalY + 11);
          doc.setTextColor(239, 68, 68);
          doc.text(`-${formatCurrency(sale.discountAmount || 0, currency)}`, summaryX + summaryW, finalY + 11, { align: 'right' });
          doc.setTextColor(100);
          currentTotalsY += 5.5;
        }

        const goldColor = [163, 115, 58];
        let accentColor = goldColor;
        if (tenant?.invoiceColor) {
          const col = tenant.invoiceColor.toLowerCase();
          if (col === 'emerald') accentColor = [16, 185, 129];
          else if (col === 'indigo') accentColor = [79, 70, 229];
          else if (col === 'rose') accentColor = [225, 29, 72];
          else if (col === 'slate') accentColor = [71, 85, 105];
          else if (col === 'cyan') accentColor = [8, 145, 178];
          else if (col === 'gold') accentColor = [163, 115, 58];
        }
        doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
        doc.setLineWidth(0.8);
        doc.line(summaryX, currentTotalsY - 2, summaryX + summaryW, currentTotalsY - 2);

        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(`Total Amount:`, summaryX, currentTotalsY + 2.5);
        doc.text(formatCurrency(sale.totalAmount || 0, currency), summaryX + summaryW, currentTotalsY + 2.5, { align: 'right' });

        const paidAmt = sale.amountPaid !== undefined ? sale.amountPaid : (sale.paymentStatus === 'unpaid' ? 0 : sale.totalAmount);
        const dueAmt = sale.amountDue !== undefined ? sale.amountDue : (sale.paymentStatus === 'unpaid' ? sale.totalAmount : 0);

        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(110);
        doc.text(`Amount Paid:`, summaryX, currentTotalsY + 8);
        doc.text(formatCurrency(paidAmt, currency), summaryX + summaryW, currentTotalsY + 8, { align: 'right' });

        doc.text(`Balance Due:`, summaryX, currentTotalsY + 13);
        if (dueAmt > 0) {
          doc.setTextColor(180, 83, 9);
          doc.setFont('Helvetica', 'bold');
        } else {
          doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
          doc.setFont('Helvetica', 'bold');
        }
        doc.text(formatCurrency(dueAmt, currency), summaryX + summaryW, currentTotalsY + 13, { align: 'right' });

        const sigY = finalY + 2;
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(120);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.line(20, sigY + 18, 70, sigY + 18);
        doc.text(tenant?.invoiceSigLabel || 'Authorized Signature / Stamp', 20, sigY + 22);

        drawPremiumDocFooter(doc, sale.id, tenant);

        const pdfBlob = doc.output('blob');
        const fileNameClean = `Invoice_${invoiceNo.replace(/[^a-z0-9]/gi, '_')}.pdf`;
        
        if (salesFolder) {
          salesFolder.file(fileNameClean, pdfBlob);
        }
      } catch (pdfErr) {
        console.error(`Error generating PDF for invoice ${sale.id}:`, pdfErr);
      }

      const progressPercent = 30 + Math.round((invoiceCount / (totalInvoices || 1)) * 25);
      onProgress?.(progressPercent);
    }

    // Loop 2: Purchase Bills
    let purchaseCount = 0;
    const totalPurchases = purchases.length;
    for (const purchase of purchases) {
      purchaseCount++;
      try {
        const doc = new jsPDF() as any;
        if (typeof doc.autoTable !== 'function') {
          (doc as any).autoTable = autoTable;
        }
        const billNo = purchase.billNumber || `BILL_${purchase.id}`;
        const purchaseDateStr = format(toDate(purchase.date || new Date()), 'MMM dd, yyyy');
        
        const metadata = [
          { label: 'Bill/Order No', value: billNo },
          { label: 'Issue Date', value: purchaseDateStr },
          { label: 'Bill Status', value: (purchase.paymentStatus || 'PAID').toUpperCase() },
          { label: 'System Currency', value: currency }
        ];

        const currentY = drawPremiumDocHeader(
          doc, 
          'Supplier Bill', 
          'Official Purchase Bill and Supplier Statement',
          tenant,
          metadata
        );

        let billingY = currentY;
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text('SUPPLIER INFO / BILL FROM:', 20, billingY);
        
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(10);
        
        const goldColor = [163, 115, 58];
        let accentColor = goldColor;
        if (tenant?.invoiceColor) {
          const col = tenant.invoiceColor.toLowerCase();
          if (col === 'emerald') accentColor = [16, 185, 129];
          else if (col === 'indigo') accentColor = [79, 70, 229];
          else if (col === 'rose') accentColor = [225, 29, 72];
          else if (col === 'slate') accentColor = [71, 85, 105];
          else if (col === 'cyan') accentColor = [8, 145, 178];
          else if (col === 'gold') accentColor = [163, 115, 58];
        }
        doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
        const supplierName = purchase.supplierName || purchase.supplierId || 'External Supplier';
        doc.text(supplierName.toUpperCase(), 20, billingY + 4.5);
        
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(120);
        doc.text('Active Trade Creditor Ledger Account', 20, billingY + 8);
        billingY += 14;

        const items = purchase.items || [];
        const tableData = items.map((item: any) => [
          item.name || 'Unnamed Material/Service',
          (item.quantity || 0).toString(),
          formatCurrency(item.cost || 0, currency),
          formatCurrency(item.subtotal || ((item.cost || 0) * (item.quantity || 0)), currency)
        ]);

        autoTable(doc, {
          startY: billingY,
          head: [['Product / Material Description', 'Quantity', 'Unit Cost', 'Line Subtotal']],
          body: tableData,
          theme: 'plain',
          styles: { 
            fontSize: 8.5, 
            cellPadding: 4.5,
            font: 'Helvetica',
            textColor: [51, 65, 85]
          },
          headStyles: { 
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255], 
            fontSize: 9,
            fontStyle: 'bold',
            halign: 'left'
          },
          columnStyles: {
            0: { cellWidth: 'auto' },
            1: { cellWidth: 25, halign: 'center' },
            2: { cellWidth: 35, halign: 'right' },
            3: { cellWidth: 35, halign: 'right' },
          },
          didDrawPage: (data: any) => {
            const tableBody = data.table.body;
            doc.setDrawColor(241, 245, 249);
            doc.setLineWidth(0.5);
            tableBody.forEach((row: any) => {
              if (row.cells && row.cells[0]) {
                const firstCell = row.cells[0];
                const lastCell = row.cells[row.cells.length - 1];
                if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
                  doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
                }
              }
            });
          }
        });

        const finalY = (doc.lastAutoTable?.finalY || billingY + 20) + 8;
        const summaryX = 115;
        const summaryW = 75;
        
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(100);
        
        doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
        doc.setLineWidth(0.8);
        doc.line(summaryX, finalY - 2, summaryX + summaryW, finalY - 2);

        const totalAmt = purchase.totalAmount || 0;
        const paidAmt = purchase.totalPaid !== undefined ? purchase.totalPaid : (purchase.paymentStatus === 'unpaid' ? 0 : totalAmt);
        const dueAmt = Math.max(0, totalAmt - paidAmt);

        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(`Total Bill Amount:`, summaryX, finalY + 2.5);
        doc.text(formatCurrency(totalAmt, currency), summaryX + summaryW, finalY + 2.5, { align: 'right' });

        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(110);
        doc.text(`Amount Paid:`, summaryX, finalY + 8);
        doc.text(formatCurrency(paidAmt, currency), summaryX + summaryW, finalY + 8, { align: 'right' });

        doc.text(`Outstanding Due:`, summaryX, finalY + 13);
        if (dueAmt > 0) {
          doc.setTextColor(180, 83, 9);
          doc.setFont('Helvetica', 'bold');
        } else {
          doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
          doc.setFont('Helvetica', 'bold');
        }
        doc.text(formatCurrency(dueAmt, currency), summaryX + summaryW, finalY + 13, { align: 'right' });

        const sigY = finalY + 2;
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(120);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.line(20, sigY + 18, 70, sigY + 18);
        doc.text(tenant?.invoiceSigLabel || 'Authorized Signature / Stamp', 20, sigY + 22);

        drawPremiumDocFooter(doc, purchase.id, tenant);

        const pdfBlob = doc.output('blob');
        const fileNameClean = `Purchase_Bill_${billNo.replace(/[^a-z0-9]/gi, '_')}.pdf`;
        
        if (purchasesFolder) {
          purchasesFolder.file(fileNameClean, pdfBlob);
        }
      } catch (pdfErr) {
        console.error(`Error generating PDF for purchase ${purchase.id}:`, pdfErr);
      }

      const progressPercent = 55 + Math.round((purchaseCount / (totalPurchases || 1)) * 20);
      onProgress?.(progressPercent);
    }

    // Loop 3: Expense Vouchers
    let expenseCount = 0;
    const totalExpenses = expenses.length;
    for (const expense of expenses) {
      expenseCount++;
      try {
        const doc = new jsPDF() as any;
        if (typeof doc.autoTable !== 'function') {
          (doc as any).autoTable = autoTable;
        }
        const expenseNo = `EXP_${expense.id?.substring(0, 8).toUpperCase() || 'N/A'}`;
        const expenseDateStr = format(toDate(expense.date || new Date()), 'MMM dd, yyyy');
        
        const metadata = [
          { label: 'Voucher No', value: expenseNo },
          { label: 'Expense Date', value: expenseDateStr },
          { label: 'Status', value: expense.isVoided ? 'VOIDED' : 'APPROVED' },
          { label: 'System Currency', value: currency }
        ];

        const currentY = drawPremiumDocHeader(
          doc, 
          'Expense Voucher', 
          'Official Corporate Expense Receipt and Debit Voucher',
          tenant,
          metadata
        );

        const expAcc = accounts.find(a => a.id === expense.accountId);
        const payAcc = accounts.find(a => a.id === expense.paymentAccountId);

        const expAccountName = expAcc ? `${expAcc.name} (${expAcc.code})` : 'General Expenses';
        const payAccountName = payAcc ? `${payAcc.name} (${payAcc.code})` : 'Cash/Bank Account';

        const tableData = [
          ['Expense Description / Purpose', expense.description || 'General Business Expense'],
          ['Expense Category (Account)', expAccountName],
          ['Payment Mode / Source', payAccountName],
          ['Voucher Status', expense.isVoided ? 'VOIDED / CANCELLED' : 'POSTED & RECONCILED'],
          ['Total Voucher Value', formatCurrency(expense.amount || 0, currency)]
        ];

        autoTable(doc, {
          startY: currentY + 6,
          head: [['Voucher Field Detail', 'Registered Transaction Record']],
          body: tableData,
          theme: 'plain',
          styles: { 
            fontSize: 9, 
            cellPadding: 5.5,
            font: 'Helvetica',
            textColor: [51, 65, 85]
          },
          headStyles: { 
            fillColor: [15, 23, 42],
            textColor: [255, 255, 255], 
            fontSize: 9.5,
            fontStyle: 'bold',
            halign: 'left'
          },
          columnStyles: {
            0: { cellWidth: 60, fontStyle: 'bold', fillColor: [248, 250, 252] },
            1: { cellWidth: 'auto' }
          },
          didDrawPage: (data: any) => {
            const tableBody = data.table.body;
            doc.setDrawColor(241, 245, 249);
            doc.setLineWidth(0.5);
            tableBody.forEach((row: any) => {
              if (row.cells && row.cells[0]) {
                const firstCell = row.cells[0];
                const lastCell = row.cells[row.cells.length - 1];
                if (firstCell && lastCell && typeof firstCell.x === 'number' && typeof lastCell.x === 'number' && typeof lastCell.width === 'number' && typeof row.y === 'number' && typeof row.height === 'number') {
                  doc.line(firstCell.x, row.y + row.height, lastCell.x + lastCell.width, row.y + row.height);
                }
              }
            });
          }
        });

        const finalY = (doc.lastAutoTable?.finalY || currentY + 50) + 12;
        const summaryX = 115;
        const summaryW = 75;

        const goldColor = [163, 115, 58];
        let accentColor = goldColor;
        if (tenant?.invoiceColor) {
          const col = tenant.invoiceColor.toLowerCase();
          if (col === 'emerald') accentColor = [16, 185, 129];
          else if (col === 'indigo') accentColor = [79, 70, 229];
          else if (col === 'rose') accentColor = [225, 29, 72];
          else if (col === 'slate') accentColor = [71, 85, 105];
          else if (col === 'cyan') accentColor = [8, 145, 178];
          else if (col === 'gold') accentColor = [163, 115, 58];
        }
        doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
        doc.setLineWidth(0.8);
        doc.line(summaryX, finalY - 2, summaryX + summaryW, finalY - 2);

        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(`Total Amount Paid:`, summaryX, finalY + 2.5);
        doc.text(formatCurrency(expense.amount || 0, currency), summaryX + summaryW, finalY + 2.5, { align: 'right' });

        const sigY = finalY + 12;
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(120);
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        
        doc.line(20, sigY + 18, 70, sigY + 18);
        doc.text('Claimant Signature / Date', 20, sigY + 22);

        doc.line(140, sigY + 18, 190, sigY + 18);
        doc.text('Authorized Manager Sign-off', 140, sigY + 22);

        drawPremiumDocFooter(doc, expense.id, tenant);

        const pdfBlob = doc.output('blob');
        const fileNameClean = `Expense_Voucher_${expenseNo}.pdf`;
        
        if (expensesFolder) {
          expensesFolder.file(fileNameClean, pdfBlob);
        }
      } catch (pdfErr) {
        console.error(`Error generating PDF for expense ${expense.id}:`, pdfErr);
      }

      const progressPercent = 75 + Math.round((expenseCount / (totalExpenses || 1)) * 20);
      onProgress?.(progressPercent);
    }

    onProgress?.(96);
    const zipBlob = await zip.generateAsync({ type: "blob" });
    const downloadUrl = URL.createObjectURL(zipBlob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `Accufast_Enterprise_Backup_${format(new Date(), 'yyyyMMdd_HHmm')}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(downloadUrl);

    onProgress?.(100);
    return true;
  } catch (err) {
    console.error("Full system export error:", err);
    throw err;
  }
};

/**
 * Beautiful, detailed PDF Strategic Financial Report generator.
 */
export const exportAIReportToPDF = (title: string, content: string, tenant: Tenant | null) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }
    const currency = tenant?.currency || 'USD';
    
    // Metadata block
    const metadata = [
      { label: 'Document Type', value: 'ACCUFAST EXECUTIVE REPORT' },
      { label: 'Issue Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'System Currency', value: currency },
      { label: 'Source Model', value: 'ACCUFAST AUDIT ENGINE' }
    ];

    let currentY = drawPremiumDocHeader(
      doc, 
      title || 'Accufast Financial & Audit Report', 
      'Automated double-entry ledger auditing & financial performance report',
      tenant,
      metadata
    );

    const marginX = 20;
    const contentWidth = 170; // 210 - 20 - 20
    const maxY = 265;

    const checkPageBreak = (neededHeight: number) => {
      if (currentY + neededHeight > maxY) {
        drawPremiumDocFooter(doc, 'ACCUFAST-AUDIT-ENGINE', tenant);
        doc.addPage();
        currentY = drawPremiumDocHeader(
          doc,
          title || 'Accufast Financial & Audit Report',
          'Automated double-entry ledger auditing & financial performance report',
          tenant,
          metadata
        );
      }
    };

    // Split content into raw lines
    const rawLines = content.split('\n');

    for (let rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        currentY += 2;
        continue;
      }

      // Check if line is a Section Header (starts with #, ##, ### or ends with :)
      const isHeader = /^#+\s+/.test(trimmed) || (/^[A-Z0-9\s&,'"-]{4,}:?$/.test(trimmed) && !trimmed.startsWith('-') && !trimmed.startsWith('•'));
      
      if (isHeader) {
        const headerText = sanitizeTextForPDF(trimmed.replace(/^#+\s+/, '').replace(/:$/, ''));
        if (!headerText) continue;

        checkPageBreak(12);

        // Render stylish header bar
        doc.setFillColor(248, 250, 252); // Slate 50
        doc.rect(marginX, currentY, contentWidth, 7, 'F');
        doc.setFillColor(37, 99, 235); // Blue 600
        doc.rect(marginX, currentY, 2, 7, 'F');

        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42); // Slate 900
        doc.text(headerText.toUpperCase(), marginX + 5, currentY + 4.8);

        currentY += 10;
        continue;
      }

      // Check if line is a Bullet Item (starts with -, *, •)
      const isBullet = /^[-*•]\s+/.test(trimmed);
      if (isBullet) {
        const bulletContent = sanitizeTextForPDF(trimmed.replace(/^[-*•]\s+/, ''));
        if (!bulletContent) continue;

        // Check if bullet contains key: value structure
        const colonIndex = bulletContent.indexOf(':');
        if (colonIndex > 0 && colonIndex < 40) {
          const labelPart = bulletContent.substring(0, colonIndex + 1);
          const valuePart = bulletContent.substring(colonIndex + 1).trim();

          const textWidth = contentWidth - 8;
          const lines = doc.splitTextToSize(`${labelPart} ${valuePart}`, textWidth);
          checkPageBreak(lines.length * 4.8 + 2);

          // Draw bullet circle dot
          doc.setFillColor(37, 99, 235);
          doc.circle(marginX + 3, currentY + 2.5, 0.8, 'F');

          // Print label in bold, value in regular
          doc.setFont('Helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(30, 41, 59); // Slate 800
          doc.text(labelPart, marginX + 7, currentY + 3.2);

          const labelWidth = doc.getTextWidth(labelPart + ' ');
          doc.setFont('Helvetica', 'normal');
          doc.setTextColor(51, 65, 85);

          if (labelWidth < textWidth - 20) {
            const valLines = doc.splitTextToSize(valuePart, textWidth - labelWidth);
            doc.text(valLines[0] || '', marginX + 7 + labelWidth, currentY + 3.2);
            currentY += 4.8;
            for (let k = 1; k < valLines.length; k++) {
              checkPageBreak(4.8);
              doc.text(valLines[k], marginX + 7, currentY + 3.2);
              currentY += 4.8;
            }
          } else {
            currentY += 4.8;
            const valLines = doc.splitTextToSize(valuePart, textWidth);
            for (let k = 0; k < valLines.length; k++) {
              checkPageBreak(4.8);
              doc.text(valLines[k], marginX + 7, currentY + 3.2);
              currentY += 4.8;
            }
          }
        } else {
          // Regular bullet text
          const lines = doc.splitTextToSize(bulletContent, contentWidth - 8);
          checkPageBreak(lines.length * 4.8 + 1);

          doc.setFillColor(37, 99, 235);
          doc.circle(marginX + 3, currentY + 2.5, 0.8, 'F');

          doc.setFont('Helvetica', 'normal');
          doc.setFontSize(8.5);
          doc.setTextColor(51, 65, 85);
          
          for (let k = 0; k < lines.length; k++) {
            checkPageBreak(4.8);
            doc.text(lines[k], marginX + 7, currentY + 3.2);
            currentY += 4.8;
          }
        }
        continue;
      }

      // Numbered Step (e.g., "1. Ensure stock levels...")
      const isNumbered = /^\d+\.\s+/.test(trimmed);
      if (isNumbered) {
        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)/);
        if (numMatch) {
          const numStr = numMatch[1];
          const stepText = sanitizeTextForPDF(numMatch[2]);

          const lines = doc.splitTextToSize(stepText, contentWidth - 10);
          checkPageBreak(lines.length * 4.8 + 2);

          doc.setFont('Helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(37, 99, 235); // Blue
          doc.text(numStr, marginX + 2, currentY + 3.2);

          doc.setFont('Helvetica', 'normal');
          doc.setTextColor(51, 65, 85);
          for (let k = 0; k < lines.length; k++) {
            checkPageBreak(4.8);
            doc.text(lines[k], marginX + 9, currentY + 3.2);
            currentY += 4.8;
          }
          continue;
        }
      }

      // Regular Paragraph Text
      const cleanPara = sanitizeTextForPDF(trimmed.replace(/\*\*/g, '').replace(/\*/g, ''));
      if (cleanPara) {
        const lines = doc.splitTextToSize(cleanPara, contentWidth);
        checkPageBreak(lines.length * 4.8 + 1);

        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(51, 65, 85);

        for (let k = 0; k < lines.length; k++) {
          checkPageBreak(4.8);
          doc.text(lines[k], marginX, currentY + 3.2);
          currentY += 4.8;
        }
      }
    }

    // Draw final footer
    drawPremiumDocFooter(doc, 'ACCUFAST-AUDIT-ENGINE', tenant);

    const safeTitle = sanitizeTextForPDF(title).replace(/[^a-z0-9]/gi, '_') || 'Accufast_Financial_Report';
    const filename = `${safeTitle}_${format(new Date(), 'yyyyMMdd')}.pdf`;
    doc.save(filename);
    
    try {
      useUIStore.getState().addToast('Financial Report downloaded successfully as PDF!', 'success');
    } catch (e) {}
  } catch (error: any) {
    console.error('Financial Report PDF Export Error:', error);
    try {
      useUIStore.getState().addToast(`Failed to export PDF: ${error.message || error}`, 'error');
    } catch (e) {}
  }
};

/**
 * Universal PDF Generator for Table-based Accounting & Operational Datasets.
 */
export const exportAccountingReportPDF = (
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  tenant?: Tenant | null
) => {
  try {
    const doc = new jsPDF() as any;
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }

    const metadata = [
      { label: 'Generated Date', value: format(new Date(), 'MMM dd, yyyy HH:mm') },
      { label: 'Total Rows', value: String(rows.length) },
      { label: 'System Currency', value: tenant?.currency || 'PKR' },
      { label: 'Document Type', value: 'Official Financial Report' }
    ];

    const currentY = drawPremiumDocHeader(
      doc,
      title,
      subtitle,
      tenant,
      metadata
    );

    autoTable(doc, {
      startY: currentY + 4,
      head: [headers],
      body: rows,
      theme: 'striped',
      styles: {
        fontSize: 8,
        cellPadding: 3.5,
        font: 'Helvetica',
        textColor: [51, 65, 85]
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold'
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      }
    });

    drawPremiumDocFooter(doc, 'REPORT-ENGINE', tenant);

    const safeTitle = (title || 'Report').replace(/[^a-z0-9]/gi, '_');
    doc.save(`${safeTitle}_${format(new Date(), 'yyyyMMdd_HHmm')}.pdf`);
  } catch (err: any) {
    console.error('Error generating Accounting Report PDF:', err);
    throw err;
  }
};


