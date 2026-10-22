import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Sale, Tenant } from '../types';
import { drawPremiumDocHeader, drawPremiumDocFooter, formatCurrency } from './export-utils';
import { format } from 'date-fns';

export { exportInvoiceToPDF } from './export-utils';

/**
 * Beautiful Sales Report PDF exporter with high-contrast corporate styling.
 */
export const exportSalesReportPDF = (sales: Sale[], tenant: Tenant | null) => {
  try {
    const doc = new jsPDF() as any;

    // Ensure autoTable is linked
    if (typeof doc.autoTable !== 'function') {
      (doc as any).autoTable = autoTable;
    }

    const currency = tenant?.currency || 'USD';
    const totalSalesAmount = sales.reduce((sum, s) => sum + s.totalAmount, 0);

    // Metadata block for header
    const metadata = [
      { label: 'Statement Type', value: 'SALES TRANSACTION LEDGER' },
      { label: 'Reporting Date', value: format(new Date(), 'MMM dd, yyyy') },
      { label: 'Total Records', value: sales.length.toString() },
      { label: 'System Currency', value: currency },
      { label: 'Reporting Scope', value: 'ALL REVENUES' }
    ];

    const currentY = drawPremiumDocHeader(
      doc, 
      'Sales Transaction Report', 
      'Consolidated Detailed Corporate Revenues Ledger Activity',
      tenant,
      metadata
    );

    const tableData: any[] = sales.map(sale => {
      const saleDate = sale.date?.toDate?.() ? sale.date.toDate() : new Date(sale.date);
      return [
        sale.invoiceNumber,
        format(saleDate, 'yyyy-MM-dd HH:mm'),
        sale.paymentMethod?.toUpperCase() || 'CASH',
        formatCurrency(sale.totalAmount, currency)
      ];
    });

    // Totals Row
    tableData.push([
      { content: 'TOTAL CONSOLIDATED SALES REVENUES', colSpan: 3, styles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 8.5 } },
      { content: formatCurrency(totalSalesAmount, currency), styles: { fillColor: [163, 115, 58], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'right', fontSize: 8.5 } }
    ]);

    autoTable(doc, {
      startY: currentY,
      head: [['Invoice Number', 'Transaction Timestamp', 'Payment Method', 'Gross Revenue Amount']],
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
        0: { cellWidth: 45 },
        1: { cellWidth: 45 },
        2: { cellWidth: 45 },
        3: { cellWidth: 'auto', halign: 'right', fontStyle: 'bold' }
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
      doc.text('Prepared by Chief Revenue Officer', 20, sigY + 18);
    }

    drawPremiumDocFooter(doc, 'SALES-LEDGER');

    // Download Blob
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Sales_Ledger_Report_${format(new Date(), 'yyyyMMdd')}.pdf`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

  } catch (error) {
    console.error('Sales Report Export Error:', error);
  }
};
