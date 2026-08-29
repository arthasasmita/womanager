import React, { useState, useMemo } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ShoppingBag,
  Calendar,
  Filter,
  Download,
  Copy,
  Check,
  Printer,
  ChevronDown,
  TrendingUp,
  DollarSign,
  Layers,
  ArrowUpDown,
  FileSpreadsheet,
  FileText,
  Plus
} from 'lucide-react';
import { InsightReport, ClientData } from '../types';
import { formatCurrencyIDR } from '../lib/formatters';
import { formatIndonesianDateWIB, formatTimeWIB, getTodayWIB } from '../utils/dateUtils';

interface ShopeeVideoRecapProps {
  insightReports: InsightReport[];
  clients: ClientData[];
  onOpenReportModal?: (report?: InsightReport) => void;
}

export const ShopeeVideoRecap: React.FC<ShopeeVideoRecapProps> = ({
  insightReports,
  clients,
  onOpenReportModal
}) => {
  // Preset or custom date range
  const [periodPreset, setPeriodPreset] = useState<string>('all-time');
  const [startDate, setStartDate] = useState<string>('2020-01-01');
  const [endDate, setEndDate] = useState<string>('2030-12-31');
  const [customTitle, setCustomTitle] = useState<string>('REKAP SHOPEE VIDEO SEMUA WAKTU');

  // Selected brands (empty array means ALL brands)
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [copiedFeedback, setCopiedFeedback] = useState(false);

  // Quick preset changes
  const handlePresetChange = (preset: string) => {
    setPeriodPreset(preset);
    const now = new Date();
    const monthNames = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];

    if (preset === 'this-month') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
      setStartDate(firstDay);
      setEndDate(lastDay);
      setCustomTitle(`REKAP SHOPEE VIDEO BULAN BERJALAN (${monthNames[now.getMonth()]} ${now.getFullYear()})`);
    } else if (preset === '2-months') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(start.toISOString().split('T')[0]);
      setEndDate(end.toISOString().split('T')[0]);
      setCustomTitle(`REKAP SHOPEE VIDEO 2 BULAN (${monthNames[start.getMonth()]} - ${monthNames[end.getMonth()]} ${end.getFullYear()})`);
    } else if (preset === '3-months') {
      const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(start.toISOString().split('T')[0]);
      setEndDate(end.toISOString().split('T')[0]);
      setCustomTitle(`REKAP SHOPEE VIDEO 3 BULAN (${monthNames[start.getMonth()]} - ${monthNames[end.getMonth()]} ${end.getFullYear()})`);
    } else if (preset === '4-months') {
      const start = new Date(now.getFullYear(), now.getMonth() - 3, 1);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setStartDate(start.toISOString().split('T')[0]);
      setEndDate(end.toISOString().split('T')[0]);
      setCustomTitle(`REKAP SHOPEE VIDEO 4 BULAN (${monthNames[start.getMonth()]} - ${monthNames[end.getMonth()]} ${end.getFullYear()})`);
    } else if (preset === 'all-time') {
      setStartDate('2020-01-01');
      setEndDate('2030-12-31');
      setCustomTitle('REKAP SHOPEE VIDEO SEMUA WAKTU');
    } else if (preset === 'custom') {
      setCustomTitle('REKAP SHOPEE VIDEO KUSTOM RENTANG WAKTU');
    }
  };

  // Get list of all known unique brands from clients + reports
  const allBrands = useMemo(() => {
    const brandSet = new Set<string>();
    clients.forEach(c => {
      if (c.name && c.name.trim()) brandSet.add(c.name.trim().toUpperCase());
    });
    insightReports.forEach(r => {
      if (r.platformType === 'SHOPEE_VIDEO' && r.clientName && r.clientName.trim()) {
        brandSet.add(r.clientName.trim().toUpperCase());
      }
    });
    return Array.from(brandSet).sort();
  }, [clients, insightReports]);

  // Toggle brand selection
  const toggleBrand = (brand: string) => {
    setSelectedBrands(prev => {
      if (prev.includes(brand)) {
        return prev.filter(b => b !== brand);
      } else {
        return [...prev, brand];
      }
    });
  };

  const selectAllBrands = () => {
    setSelectedBrands([]);
  };

  // Filter shopee reports by date and brand
  const filteredShopeeReports = useMemo(() => {
    return insightReports.filter(r => {
      if (r.platformType !== 'SHOPEE_VIDEO') return false;

      const reportDate = r.publishedDate || r.createdAt?.split('T')[0] || '';
      if (startDate && reportDate && reportDate < startDate) return false;
      if (endDate && reportDate && reportDate > endDate) return false;

      const brandUpper = (r.clientName || 'UNKNOWN').trim().toUpperCase();
      if (selectedBrands.length > 0 && !selectedBrands.includes(brandUpper)) {
        return false;
      }

      return true;
    });
  }, [insightReports, startDate, endDate, selectedBrands]);

  // Aggregate by Brand for Table 1
  const brandSummaryList = useMemo(() => {
    // Collect stats per brand
    const map = new Map<string, { reach: number; salesCount: number; gmv: number }>();

    // Determine brands to display: either all selected brands, or all known brands if no filter
    const displayBrands = selectedBrands.length > 0 ? selectedBrands : allBrands;

    displayBrands.forEach(b => {
      map.set(b, { reach: 0, salesCount: 0, gmv: 0 });
    });

    filteredShopeeReports.forEach(r => {
      const b = (r.clientName || 'LAINNYA').trim().toUpperCase();
      if (!map.has(b)) {
        map.set(b, { reach: 0, salesCount: 0, gmv: 0 });
      }
      const item = map.get(b)!;
      // Prioritize reach (Jangkauan Akun / Unique Users) if entered, fallback to views if reach is unset
      const rReach = (r.reach !== undefined && r.reach !== null) ? Number(r.reach) : undefined;
      const rViews = (r.views !== undefined && r.views !== null) ? Number(r.views) : undefined;
      const recordReach = (rReach !== undefined && rReach > 0)
        ? rReach
        : (rViews !== undefined && rViews > 0 ? rViews : (rReach !== undefined ? rReach : (rViews || 0)));

      item.reach += recordReach;
      item.salesCount += (Number(r.shopeeOrders) || 0);
      item.gmv += (Number(r.shopeeGmv) || 0);
    });

    const list = Array.from(map.entries()).map(([brand, stats]) => ({
      brand,
      reach: stats.reach,
      salesCount: stats.salesCount,
      gmv: stats.gmv
    }));

    // Sort alphabetically by brand
    return list.sort((a, b) => a.brand.localeCompare(b.brand));
  }, [allBrands, selectedBrands, filteredShopeeReports]);

  // Grand Total for Table 1
  const grandTotal = useMemo(() => {
    return brandSummaryList.reduce(
      (acc, item) => {
        acc.reach += item.reach;
        acc.salesCount += item.salesCount;
        acc.gmv += item.gmv;
        return acc;
      },
      { reach: 0, salesCount: 0, gmv: 0 }
    );
  }, [brandSummaryList]);

  // Table 2: Breakdown Tanggal Mana Saat Terjadi Penjualan
  // Only items where GMV > 0 or salesCount > 0
  const salesDateBreakdown = useMemo(() => {
    const list: Array<{
      id: string;
      brand: string;
      dateStr: string;
      formattedLabel: string;
      gmv: number;
      orders: number;
      titleTopic: string;
      dateRaw: string;
    }> = [];

    // Helper for Indonesian Month Name
    const formatIndoDate = (dateVal: string) => {
      if (!dateVal) return 'TANGGAL TIDAK DIKETAHUI';
      const parts = dateVal.split('-');
      if (parts.length < 3) return dateVal.toUpperCase();
      const day = parseInt(parts[2], 10);
      const monthIdx = parseInt(parts[1], 10) - 1;
      const months = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
      return `${day} ${months[monthIdx] || parts[1]}`;
    };

    filteredShopeeReports.forEach(r => {
      const gmv = r.shopeeGmv || 0;
      const orders = r.shopeeOrders || 0;
      // Include if there was a sale
      if (gmv > 0 || orders > 0) {
        const brand = (r.clientName || 'UNKNOWN').trim().toUpperCase();
        const dateRaw = r.publishedDate || r.createdAt?.split('T')[0] || '';
        const indoDate = formatIndoDate(dateRaw);
        const formattedLabel = `${brand} ${indoDate}`;

        list.push({
          id: r.id,
          brand,
          dateStr: indoDate,
          formattedLabel,
          gmv,
          orders,
          titleTopic: r.titleTopic,
          dateRaw
        });
      }
    });

    // Sort by Date ascending then brand
    return list.sort((a, b) => {
      if (a.dateRaw && b.dateRaw) {
        return a.dateRaw.localeCompare(b.dateRaw);
      }
      return a.brand.localeCompare(b.brand);
    });
  }, [filteredShopeeReports]);

  // Total GMV for Table 2
  const totalSalesBreakdownGmv = useMemo(() => {
    return salesDateBreakdown.reduce((acc, item) => acc + item.gmv, 0);
  }, [salesDateBreakdown]);

  // Copy report as formatted text / table for WhatsApp / Email
  const handleCopyTextReport = () => {
    let text = `*${customTitle}*\n\n`;
    text += `*REKAP PER BRAND:*\n`;
    text += `BRAND | REACH | PENJUALAN | NOMINAL\n`;
    text += `-------------------------------------------\n`;
    brandSummaryList.forEach(item => {
      text += `${item.brand} | ${item.reach} | ${item.salesCount} | ${formatCurrencyIDR(item.gmv)}\n`;
    });
    text += `-------------------------------------------\n`;
    text += `*Grand Total* | *${grandTotal.reach}* | *${grandTotal.salesCount}* | *${formatCurrencyIDR(grandTotal.gmv)}*\n\n`;

    text += `*DETAIL TANGGAL PENJUALAN:*\n`;
    text += `-------------------------------------------\n`;
    salesDateBreakdown.forEach(item => {
      text += `${item.formattedLabel} : ${formatCurrencyIDR(item.gmv)}\n`;
    });
    text += `-------------------------------------------\n`;
    text += `*TOTAL : ${formatCurrencyIDR(totalSalesBreakdownGmv)}*\n`;

    navigator.clipboard.writeText(text);
    setCopiedFeedback(true);
    setTimeout(() => setCopiedFeedback(false), 3000);
  };

  // Export to CSV
  const handleExportCSV = () => {
    let csv = `"${customTitle}"\n\n`;
    csv += `"BRAND","REACH","PENJUALAN","NOMINAL"\n`;
    brandSummaryList.forEach(item => {
      csv += `"${item.brand}","${item.reach}","${item.salesCount}","${item.gmv}"\n`;
    });
    csv += `"Grand Total","${grandTotal.reach}","${grandTotal.salesCount}","${grandTotal.gmv}"\n\n`;

    csv += `"DETAIL TANGGAL PENJUALAN","NOMINAL"\n`;
    salesDateBreakdown.forEach(item => {
      csv += `"${item.formattedLabel}","${item.gmv}"\n`;
    });
    csv += `"TOTAL","${totalSalesBreakdownGmv}"\n`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${customTitle.replace(/[^a-zA-Z0-9]/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Direct PDF Export using jsPDF & autoTable
  const handleDownloadPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      // 1. Top Header Banner
      doc.setFillColor(30, 41, 59); // Slate-800
      doc.rect(0, 0, pageWidth, 24, 'F');

      // Amber accent line
      doc.setFillColor(245, 158, 11); // Amber-500
      doc.rect(0, 22.5, pageWidth, 1.5, 'F');

      // Title & Subtitle
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.text(customTitle, 14, 11);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(203, 213, 225); // Slate-300
      doc.text(
        `Periode: ${startDate} s/d ${endDate}  |  Brand: ${selectedBrands.length > 0 ? selectedBrands.join(', ') : 'Semua Brand'}  |  Total: ${filteredShopeeReports.length} Video`,
        14,
        18
      );
      doc.text(`Dicetak: ${formatIndonesianDateWIB(getTodayWIB())}, ${formatTimeWIB()} WIB`, pageWidth - 14, 18, { align: 'right' });

      let currentY = 32;

      // 2. Section 1 Title
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('1. REKAP PERFORMA BRAND (REACH & PENJUALAN)', 14, currentY);

      currentY += 4;

      // Table 1: Brand Summary Table
      const table1Data = brandSummaryList.map(item => [
        item.brand,
        item.reach.toLocaleString('id-ID'),
        item.salesCount.toString(),
        item.gmv === 0 ? 'Rp0' : formatCurrencyIDR(item.gmv)
      ]);

      autoTable(doc, {
        startY: currentY,
        head: [['', 'REACH', 'PENJUALAN', 'NOMINAL']],
        body: table1Data.length > 0 ? table1Data : [['Tidak ada data Shopee Video untuk periode ini.', '-', '-', 'Rp0']],
        foot: [
          [
            'Grand Total',
            grandTotal.reach.toLocaleString('id-ID'),
            grandTotal.salesCount.toString(),
            formatCurrencyIDR(grandTotal.gmv)
          ]
        ],
        theme: 'grid',
        headStyles: {
          fillColor: [139, 156, 181], // #8B9CB5
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 9,
          cellPadding: 3
        },
        columnStyles: {
          0: { fontStyle: 'bold', halign: 'left', cellWidth: 70 },
          1: { halign: 'center', cellWidth: 35 },
          2: { halign: 'center', cellWidth: 35 },
          3: { halign: 'right', fontStyle: 'bold', cellWidth: 42 }
        },
        footStyles: {
          fillColor: [226, 232, 240], // Slate-200
          textColor: [15, 23, 42], // Slate-900
          fontStyle: 'bold',
          fontSize: 9.5,
          cellPadding: 3.5
        },
        styles: {
          fontSize: 8.5,
          cellPadding: 2.8,
          lineColor: [203, 213, 225],
          lineWidth: 0.2
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252] // Slate-50
        },
        margin: { left: 14, right: 14 }
      });

      currentY = (doc as any).lastAutoTable.finalY + 10;

      // Check if we need a new page for Table 2
      if (currentY + 50 > pageHeight) {
        doc.addPage();
        currentY = 20;
      }

      // 3. Section 2 Title
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('2. TANGGAL MANA TERJADI PENJUALAN (LOG TRANSAKSI)', 14, currentY);

      currentY += 4;

      // Table 2: Sales Date Breakdown Table
      const table2Data = salesDateBreakdown.length === 0
        ? [['Belum ada catatan transaksi penjualan (GMV > 0) pada periode ini.', 'Rp0']]
        : salesDateBreakdown.map(item => [
            item.formattedLabel,
            formatCurrencyIDR(item.gmv)
          ]);

      autoTable(doc, {
        startY: currentY,
        head: [['DETAIL TANGGAL PENJUALAN', 'NOMINAL']],
        body: table2Data,
        foot: [
          ['TOTAL', formatCurrencyIDR(totalSalesBreakdownGmv)]
        ],
        theme: 'grid',
        headStyles: {
          fillColor: [71, 85, 105], // Slate-600
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'left',
          fontSize: 9,
          cellPadding: 3
        },
        columnStyles: {
          0: { fontStyle: 'bold', halign: 'left', cellWidth: 110 },
          1: { halign: 'right', fontStyle: 'bold', cellWidth: 72 }
        },
        footStyles: {
          fillColor: [255, 255, 255],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
          fontSize: 9.5,
          cellPadding: 3.5,
          lineColor: [15, 23, 42],
          lineWidth: 0.3
        },
        styles: {
          fontSize: 8.5,
          cellPadding: 2.8,
          lineColor: [203, 213, 225],
          lineWidth: 0.2
        },
        alternateRowStyles: {
          fillColor: [254, 252, 232] // Amber-50 / light tint
        },
        margin: { left: 14, right: 14 }
      });

      currentY = (doc as any).lastAutoTable.finalY + 10;

      // Footer Info
      if (currentY + 15 > pageHeight) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(14, currentY, pageWidth - 28, 11, 1.5, 1.5, 'FD');

      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(5, 150, 105); // Emerald-600
      doc.text('VERIFIED DOCUMENT', 18, currentY + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text('Data bersumber dari input metrik Shopee Video tim digital marketing & work order.', 50, currentY + 6.5);

      // Save PDF File
      const cleanFileName = customTitle.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
      doc.save(`${cleanFileName}.pdf`);
    } catch (error) {
      console.error('Gagal generate PDF:', error);
      alert('Terjadi kesalahan saat memproses file PDF.');
    }
  };

  // Dedicated Print Document Window / Direct Print
  const handlePrintDocument = () => {
    const printWindow = window.open('', '_blank', 'width=900,height=800');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>${customTitle}</title>
          <style>
            body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; color: #0f172a; margin: 0; }
            .header { text-align: center; margin-bottom: 24px; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; }
            h1 { margin: 0 0 6px 0; font-size: 20px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; }
            .subtitle { font-size: 11px; color: #64748b; margin: 0; }
            .section-title { font-size: 12px; font-weight: 800; text-transform: uppercase; margin: 20px 0 8px 0; color: #334155; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px; }
            th, td { padding: 8px 12px; border: 1px solid #cbd5e1; }
            th { background-color: #8b9cb5; color: white; font-weight: 800; text-align: center; }
            th.brand-col { text-align: left; }
            .text-left { text-align: left; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .font-bold { font-weight: bold; }
            .grand-total { background-color: #e2e8f0; font-weight: 900; }
            .table-sales { max-width: 500px; }
            .table-sales th { background-color: #475569; }
            .footer-note { margin-top: 24px; padding: 10px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; font-size: 10px; color: #64748b; }
            @media print {
              body { padding: 0; }
              @page { margin: 1.2cm; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${customTitle}</h1>
            <p class="subtitle">Periode: ${startDate} s/d ${endDate} &bull; ${selectedBrands.length > 0 ? `Brand: ${selectedBrands.join(', ')}` : 'Semua Brand'} &bull; Total ${filteredShopeeReports.length} Video Shopee</p>
          </div>

          <div class="section-title">1. Rekap Performa Brand (Reach & Penjualan)</div>
          <table>
            <thead>
              <tr>
                <th class="brand-col" style="width: 40%;"></th>
                <th style="width: 20%;">REACH</th>
                <th style="width: 20%;">PENJUALAN</th>
                <th class="text-right" style="width: 20%;">NOMINAL</th>
              </tr>
            </thead>
            <tbody>
              ${brandSummaryList.map(item => `
                <tr>
                  <td class="font-bold text-left">${item.brand}</td>
                  <td class="text-center">${item.reach.toLocaleString('id-ID')}</td>
                  <td class="text-center">${item.salesCount}</td>
                  <td class="text-right font-bold">${item.gmv === 0 ? 'Rp0' : formatCurrencyIDR(item.gmv)}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr class="grand-total">
                <td class="text-left font-bold">Grand Total</td>
                <td class="text-center">${grandTotal.reach.toLocaleString('id-ID')}</td>
                <td class="text-center">${grandTotal.salesCount}</td>
                <td class="text-right font-bold">${formatCurrencyIDR(grandTotal.gmv)}</td>
              </tr>
            </tfoot>
          </table>

          <div class="section-title">2. Tanggal Mana Terjadi Penjualan (Log Transaksi)</div>
          <table class="table-sales">
            <thead>
              <tr>
                <th class="text-left">DETAIL TANGGAL PENJUALAN</th>
                <th class="text-right">NOMINAL</th>
              </tr>
            </thead>
            <tbody>
              ${salesDateBreakdown.length === 0 ? `
                <tr><td colspan="2" class="text-center">Belum ada catatan transaksi penjualan.</td></tr>
              ` : salesDateBreakdown.map(item => `
                <tr>
                  <td class="text-left font-bold">${item.formattedLabel}</td>
                  <td class="text-right font-bold">${formatCurrencyIDR(item.gmv)}</td>
                </tr>
              `).join('')}
              <tr class="grand-total">
                <td class="text-left font-bold">TOTAL</td>
                <td class="text-right font-bold">${formatCurrencyIDR(totalSalesBreakdownGmv)}</td>
              </tr>
            </tbody>
          </table>

          <div class="footer-note">
            <strong>VERIFIED DOCUMENT:</strong> Data bersumber dari input metrik Shopee Video tim digital marketing & work order. Dicetak pada ${formatIndonesianDateWIB(getTodayWIB())}, ${formatTimeWIB()} WIB.
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
        </html>
      `);
      printWindow.document.close();
    } else {
      window.print();
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Panel: Filters & Presets */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500 text-white shadow-md shadow-amber-500/20">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Rangkuman Rekap Shopee Video</h2>
              <p className="text-xs text-slate-500">
                Laporan agregat Reach, Jumlah Penjualan, Nominal GMV, serta tanggal spesifik terjadinya transaksi.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center flex-wrap gap-2">
            <button
              onClick={handleCopyTextReport}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl border border-slate-300 flex items-center gap-1.5 transition cursor-pointer"
              title="Salin tabel ke clipboard (WA/Email)"
            >
              {copiedFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-bold">Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Salin Rekap Teks</span>
                </>
              )}
            </button>

            <button
              onClick={handleExportCSV}
              className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-xl border border-emerald-300 flex items-center gap-1.5 transition cursor-pointer"
              title="Download format Excel/CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={handleDownloadPDF}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shadow-xs flex items-center gap-1.5 transition cursor-pointer"
              title="Unduh file PDF resmi (.pdf)"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Unduh PDF</span>
            </button>

            <button
              onClick={handlePrintDocument}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl shadow-xs flex items-center gap-1.5 transition cursor-pointer"
              title="Cetak dokumen atau print dialog browser"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak</span>
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Quick Preset Selector */}
          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-bold text-slate-600 block">Pilihan Periode Waktu:</label>
            <select
              value={periodPreset}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="w-full text-xs font-semibold border border-slate-300 rounded-xl px-3 py-2 bg-slate-50 outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="this-month">Bulan Berjalan</option>
              <option value="2-months">2 Bulan</option>
              <option value="3-months">3 Bulan</option>
              <option value="4-months">4 Bulan</option>
              <option value="all-time">Semua Waktu</option>
              <option value="custom">Custom Rentang Waktu</option>
            </select>
          </div>

          {/* Custom Date Pickers */}
          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-bold text-slate-600 block">Rentang Tanggal:</label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPeriodPreset('custom');
                }}
                className="w-full text-xs border border-slate-300 rounded-xl px-2.5 py-1.5 bg-white outline-none focus:ring-2 focus:ring-amber-500"
              />
              <span className="text-xs text-slate-400 font-bold">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPeriodPreset('custom');
                }}
                className="w-full text-xs border border-slate-300 rounded-xl px-2.5 py-1.5 bg-white outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Judul Laporan Custom */}
          <div className="md:col-span-4 space-y-1">
            <label className="text-[11px] font-bold text-slate-600 block">Judul Header Tabel:</label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value.toUpperCase())}
              placeholder="Contoh: REKAP SHOPEE VIDEO JANUARI - APRIL 2026"
              className="w-full text-xs font-bold border border-slate-300 rounded-xl px-3 py-1.5 bg-white outline-none focus:ring-2 focus:ring-amber-500 uppercase tracking-wide"
            />
          </div>
        </div>

        {/* Brand Multi-Filter Chips */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-slate-700">Filter Brand (Pilih Satu / Beberapa / Semua):</span>
            <button
              onClick={selectAllBrands}
              className={`font-semibold hover:underline ${selectedBrands.length === 0 ? 'text-amber-600 font-bold' : 'text-slate-500'}`}
            >
              {selectedBrands.length === 0 ? '✓ Menampilkan Semua Brand' : 'Reset ke Semua Brand'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={selectAllBrands}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                selectedBrands.length === 0
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Semua Brand ({allBrands.length})
            </button>
            {allBrands.map(brand => {
              const isSelected = selectedBrands.includes(brand);
              return (
                <button
                  key={brand}
                  onClick={() => toggleBrand(brand)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition border ${
                    isSelected
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'bg-white text-slate-700 hover:bg-amber-50/60 border-slate-300'
                  }`}
                >
                  {isSelected ? `✓ ${brand}` : brand}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RENDER REPORT SHEETS EXACTLY MATCHING USER'S IMAGE */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-300 shadow-md space-y-8 max-w-4xl mx-auto font-sans print:shadow-none print:border-none print:p-0">
        {/* Main Document Header */}
        <div className="text-center space-y-1 border-b pb-4 border-slate-200">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-wider">
            {customTitle}
          </h1>
          <p className="text-xs text-slate-500 font-medium print:text-[10px]">
            Periode: {startDate} s/d {endDate} • {selectedBrands.length > 0 ? `Brand: ${selectedBrands.join(', ')}` : 'Semua Brand'} • Total {filteredShopeeReports.length} Video Shopee
          </p>
        </div>

        {/* 1. TABEL UTAMA: REKAP PER BRAND */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              1. Rekap Performa Brand (Reach & Penjualan)
            </h2>
            <span className="text-[11px] text-slate-400 font-medium">
              {brandSummaryList.length} Brand
            </span>
          </div>

          <div className="overflow-x-auto border-2 border-slate-300 rounded-lg shadow-xs">
            <table className="w-full text-left border-collapse font-sans">
              <thead>
                <tr className="bg-[#8b9cb5] text-white border-b-2 border-slate-400 text-xs font-extrabold uppercase tracking-wider">
                  <th className="py-2.5 px-4 w-2/5 border-r border-[#7a8da7]"></th>
                  <th className="py-2.5 px-4 text-center border-r border-[#7a8da7] w-1/5">REACH</th>
                  <th className="py-2.5 px-4 text-center border-r border-[#7a8da7] w-1/5">PENJUALAN</th>
                  <th className="py-2.5 px-4 text-right w-1/5">NOMINAL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs text-slate-800">
                {brandSummaryList.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-400 italic">
                      Tidak ada data Shopee Video untuk brand dan periode yang dipilih.
                    </td>
                  </tr>
                ) : (
                  brandSummaryList.map((item, idx) => (
                    <tr
                      key={item.brand}
                      className={idx % 2 === 0 ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/70 hover:bg-slate-100'}
                    >
                      <td className="py-2.5 px-4 font-bold text-slate-900 border-r border-slate-200">
                        {item.brand}
                      </td>
                      <td className="py-2.5 px-4 text-center font-semibold text-slate-700 border-r border-slate-200">
                        {item.reach.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-center font-semibold text-slate-700 border-r border-slate-200">
                        {item.salesCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                        {item.gmv === 0 ? 'Rp0' : formatCurrencyIDR(item.gmv)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200/90 text-slate-900 font-extrabold text-xs border-t-2 border-slate-400">
                  <td className="py-2.5 px-4 border-r border-slate-300">
                    Grand Total
                  </td>
                  <td className="py-2.5 px-4 text-center border-r border-slate-300">
                    {grandTotal.reach.toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-center border-r border-slate-300">
                    {grandTotal.salesCount}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-950 font-black">
                    {formatCurrencyIDR(grandTotal.gmv)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* 2. TABEL KEDUA: RINCIAN TANGGAL MANA TERJADI PENJUALAN */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              2. Tanggal Mana Terjadi Penjualan (Log Transaksi)
            </h2>
            <span className="text-[11px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              {salesDateBreakdown.length} Transaksi Terjadi
            </span>
          </div>

          <div className="overflow-x-auto border-2 border-slate-400 rounded-lg shadow-xs max-w-lg">
            <table className="w-full text-left border-collapse font-sans text-xs">
              <tbody className="divide-y divide-slate-400">
                {salesDateBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-slate-400 italic">
                      Belum ada catatan transaksi penjualan (GMV &gt; 0) pada periode ini.
                    </td>
                  </tr>
                ) : (
                  salesDateBreakdown.map((item) => (
                    <tr key={item.id} className="hover:bg-amber-50/40">
                      <td className="py-2 px-3 font-bold text-slate-900 border-r-2 border-slate-400 w-3/5">
                        {item.formattedLabel}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900 w-2/5">
                        {formatCurrencyIDR(item.gmv)}
                      </td>
                    </tr>
                  ))
                )}
                {/* TOTAL FOOTER ROW */}
                <tr className="bg-white border-t-2 border-slate-400 font-black text-xs text-slate-950">
                  <td className="py-2.5 px-3 border-r-2 border-slate-400 uppercase tracking-wider">
                    TOTAL
                  </td>
                  <td className="py-2.5 px-3 text-right font-black">
                    {formatCurrencyIDR(totalSalesBreakdownGmv)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Insight Footnote / Verification Status */}
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <span className="p-1 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">VERIFIED</span>
            <span>Data bersumber dari input metrik Shopee Video tim digital marketing &amp; work order.</span>
          </div>
          {onOpenReportModal && (
            <button
              onClick={() => onOpenReportModal()}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah / Update Data Penjualan Video
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
