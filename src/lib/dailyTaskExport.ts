import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatIndonesianDateWIB, formatTimeWIB, getTodayWIB } from '../utils/dateUtils';

export interface DailyTaskExportItem {
  no: number;
  section: string;
  title: string;
  type: string; // 'SOP' | 'Tugas Mandiri' | 'Otomatis by Sistem'
  priority?: string;
  status: string; // 'Selesai' | 'Belum Selesai'
  isCompleted: boolean;
  completedAt?: string;
  notes: string;
}

export interface DailyTaskExportPayload {
  userName: string;
  userRole: string;
  roleDisplayName: string;
  period: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  dateLabel: string;
  items: DailyTaskExportItem[];
  metrics: {
    total: number;
    completed: number;
    uncompleted: number;
    completionRate: number;
  };
}

/**
 * Export Daily Tasks to Microsoft Excel (.xlsx)
 */
export function exportDailyTasksToExcel(payload: DailyTaskExportPayload): boolean {
  try {
    const wb = XLSX.utils.book_new();

    const periodNames: Record<string, string> = {
      DAILY: 'Harian (Daily)',
      WEEKLY: 'Mingguan (Weekly)',
      MONTHLY: 'Bulanan (Monthly)'
    };

    // Metadata & Summary Rows
    const summaryRows = [
      ['LAPORAN CHECKLIST SOP & TUGAS BERKALA'],
      ['Sistem Manajemen Work Order & Creative Marketing'],
      [],
      ['Nama Petugas / PIC', payload.userName],
      ['Divisi / Peran', `${payload.roleDisplayName} (${payload.userRole})`],
      ['Periode Tugas', periodNames[payload.period] || payload.period],
      ['Tanggal / Rentang Waktu', payload.dateLabel],
      ['Waktu Ekspor', `${formatIndonesianDateWIB(getTodayWIB())} pukul ${formatTimeWIB()} WIB`],
      [],
      ['RINGKASAN PROGRES KERJA'],
      ['Total Tugas Terjadwal', payload.metrics.total],
      ['Tugas Selesai', payload.metrics.completed],
      ['Belum Selesai', payload.metrics.uncompleted],
      ['Tingkat Penyelesaian (%)', `${payload.metrics.completionRate}%`],
      [],
      ['DAFTAR RINCIAN TUGAS & SOP']
    ];

    const tableHeaders = [
      'No',
      'Kategori / Bagian',
      'Uraian Tugas / SOP',
      'Tipe Tugas',
      'Prioritas',
      'Status Pengerjaan',
      'Waktu Selesai (WIB)',
      'Catatan / Link Hasil / Tindak Lanjut'
    ];

    const dataRows = payload.items.map(item => [
      item.no,
      item.section || 'Umum',
      item.title,
      item.type,
      item.priority || 'NORMAL',
      item.status,
      item.completedAt || '-',
      item.notes || '-'
    ]);

    const fullSheetData = [...summaryRows, tableHeaders, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(fullSheetData);

    // Auto-fit column widths
    ws['!cols'] = [
      { wch: 6 },   // No
      { wch: 24 },  // Kategori
      { wch: 45 },  // Uraian Tugas
      { wch: 20 },  // Tipe Tugas
      { wch: 14 },  // Prioritas
      { wch: 18 },  // Status
      { wch: 20 },  // Waktu Selesai
      { wch: 45 }   // Catatan
    ];

    const sheetName = payload.period === 'DAILY' ? 'Checklist Harian' : payload.period === 'WEEKLY' ? 'Checklist Mingguan' : 'Checklist Bulanan';
    XLSX.utils.book_append_sheet(wb, ws, sheetName);

    const cleanUserName = payload.userName.replace(/[^a-zA-Z0-9]/g, '_');
    const cleanDate = payload.dateLabel.replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = `DailyTask_${payload.userRole}_${cleanUserName}_${payload.period}_${cleanDate}.xlsx`;

    XLSX.writeFile(wb, fileName);
    return true;
  } catch (err) {
    console.error('Gagal export Excel Daily Task:', err);
    throw err;
  }
}

/**
 * Export Daily Tasks to PDF Document (.pdf) using jsPDF & autoTable
 */
export function exportDailyTasksToPDF(payload: DailyTaskExportPayload): boolean {
  try {
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // 1. Top Decorative Header Banner
    doc.setFillColor(30, 41, 59); // Slate-800
    doc.rect(0, 0, pageWidth, 26, 'F');

    // Accent line
    doc.setFillColor(59, 130, 246); // Blue-500
    doc.rect(0, 24.5, pageWidth, 1.5, 'F');

    // Header Text
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('LAPORAN CHECKLIST SOP & TUGAS BERKALA', 14, 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225); // Slate-300
    doc.text('SISTEM MANAJEMEN WORK ORDER & CREATIVE MARKETING', 14, 18);

    doc.setFontSize(8);
    doc.text(`Waktu Cetak: ${formatIndonesianDateWIB(getTodayWIB())}, ${formatTimeWIB()} WIB`, pageWidth - 14, 18, { align: 'right' });

    // 2. Info Bar (User, Role, Period, Date)
    let currentY = 32;
    doc.setFillColor(248, 250, 252); // Slate-50
    doc.setDrawColor(226, 232, 240); // Slate-200
    doc.roundedRect(14, currentY, pageWidth - 28, 20, 2, 2, 'FD');

    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139); // Slate-500
    doc.text('Nama Petugas / PIC:', 18, currentY + 6);
    doc.text('Peran / Divisi:', 18, currentY + 14);

    doc.setTextColor(15, 23, 42); // Slate-900
    doc.setFont('helvetica', 'bold');
    doc.text(payload.userName, 58, currentY + 6);
    doc.text(`${payload.roleDisplayName} (${payload.userRole})`, 58, currentY + 14);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Periode:', 115, currentY + 6);
    doc.text('Tanggal / Rentang:', 115, currentY + 14);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    const periodLabel = payload.period === 'DAILY' ? 'Harian (Daily)' : payload.period === 'WEEKLY' ? 'Mingguan (Weekly)' : 'Bulanan (Monthly)';
    doc.text(periodLabel, 150, currentY + 6);
    doc.text(payload.dateLabel, 150, currentY + 14);

    // 3. Metric KPI Cards (4 Cards)
    currentY += 24;
    const cardWidth = (pageWidth - 28 - 9) / 4;
    const cardHeight = 16;

    // Card 1: Total
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, currentY, cardWidth, cardHeight, 1.5, 1.5, 'FD');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('TOTAL TUGAS', 14 + cardWidth / 2, currentY + 5.5, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(String(payload.metrics.total), 14 + cardWidth / 2, currentY + 12.5, { align: 'center' });

    // Card 2: Selesai
    const card2X = 14 + cardWidth + 3;
    doc.setFillColor(236, 253, 245); // Emerald-50
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(card2X, currentY, cardWidth, cardHeight, 1.5, 1.5, 'FD');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(5, 150, 105);
    doc.text('SELESAI', card2X + cardWidth / 2, currentY + 5.5, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(4, 120, 87);
    doc.text(String(payload.metrics.completed), card2X + cardWidth / 2, currentY + 12.5, { align: 'center' });

    // Card 3: Belum Selesai
    const card3X = card2X + cardWidth + 3;
    doc.setFillColor(254, 242, 242); // Rose-50
    doc.setDrawColor(254, 202, 202);
    doc.roundedRect(card3X, currentY, cardWidth, cardHeight, 1.5, 1.5, 'FD');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(225, 29, 72);
    doc.text('BELUM SELESAI', card3X + cardWidth / 2, currentY + 5.5, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(190, 18, 60);
    doc.text(String(payload.metrics.uncompleted), card3X + cardWidth / 2, currentY + 12.5, { align: 'center' });

    // Card 4: Completion Rate
    const card4X = card3X + cardWidth + 3;
    doc.setFillColor(238, 242, 255); // Indigo-50
    doc.setDrawColor(199, 210, 254);
    doc.roundedRect(card4X, currentY, cardWidth, cardHeight, 1.5, 1.5, 'FD');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(79, 70, 229);
    doc.text('PROGRES SELESAI', card4X + cardWidth / 2, currentY + 5.5, { align: 'center' });
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(67, 56, 202);
    doc.text(`${payload.metrics.completionRate}%`, card4X + cardWidth / 2, currentY + 12.5, { align: 'center' });

    // 4. Data Table with autoTable
    currentY += cardHeight + 6;

    const tableBody = payload.items.map(item => [
      String(item.no),
      item.section,
      item.title,
      item.priority ? `${item.priority}\n(${item.type})` : item.type,
      item.isCompleted ? `[v] Selesai\n${item.completedAt ? item.completedAt : ''}`.trim() : '[ ] Belum Selesai',
      item.notes || '-'
    ]);

    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14, bottom: 18 },
      head: [['No', 'Kategori', 'Uraian Tugas / SOP', 'Tipe / Prioritas', 'Status', 'Catatan / Hasil']],
      body: tableBody,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        valign: 'middle',
        overflow: 'linebreak'
      },
      headStyles: {
        fillColor: [30, 41, 59], // Slate-800
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
        halign: 'left'
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 32, fontStyle: 'bold' },
        2: { cellWidth: 'auto' },
        3: { cellWidth: 26, halign: 'center' },
        4: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
        5: { cellWidth: 42 }
      },
      didParseCell: (data) => {
        // Highlight completed vs uncompleted rows
        if (data.section === 'body') {
          const item = payload.items[data.row.index];
          if (item?.isCompleted) {
            if (data.column.index === 4) {
              data.cell.styles.textColor = [5, 150, 105]; // Emerald-600
            }
          } else {
            if (data.column.index === 4) {
              data.cell.styles.textColor = [225, 29, 72]; // Rose-600
            }
          }
        }
      },
      didDrawPage: (data) => {
        // Footer on every page
        const pageCount = (doc as any).internal.getNumberOfPages();
        const currentPage = data.pageNumber;

        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(148, 163, 184); // Slate-400
        doc.text(
          `Dokumen dicetak otomatis dari Sistem Work Order & Creative Marketing - Halaman ${currentPage} dari ${pageCount}`,
          14,
          pageHeight - 8
        );
        doc.text(
          `Status: ${payload.metrics.completed}/${payload.metrics.total} (${payload.metrics.completionRate}%) Selesai`,
          pageWidth - 14,
          pageHeight - 8,
          { align: 'right' }
        );
      }
    });

    const cleanUserName = payload.userName.replace(/[^a-zA-Z0-9]/g, '_');
    const cleanDate = payload.dateLabel.replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = `DailyTask_${payload.userRole}_${cleanUserName}_${payload.period}_${cleanDate}.pdf`;

    doc.save(fileName);
    return true;
  } catch (err) {
    console.error('Gagal export PDF Daily Task:', err);
    throw err;
  }
}

/**
 * Open Browser Print Dialog for Daily Tasks
 */
export function printDailyTasks(payload: DailyTaskExportPayload) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Jendela cetak terblokir oleh browser. Silakan izinkan pop-up.');
    return;
  }

  const periodLabel = payload.period === 'DAILY' ? 'Harian (Daily)' : payload.period === 'WEEKLY' ? 'Mingguan (Weekly)' : 'Bulanan (Monthly)';

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Daily Task - ${payload.userName} (${payload.dateLabel})</title>
        <meta charset="utf-8" />
        <style>
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #1e293b;
            margin: 0;
            padding: 10px;
            font-size: 11px;
            line-height: 1.4;
          }
          .header-banner {
            border-bottom: 2px solid #2563eb;
            padding-bottom: 10px;
            margin-bottom: 14px;
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
          }
          .header-title {
            font-size: 16px;
            font-weight: 800;
            color: #0f172a;
            margin: 0 0 4px 0;
          }
          .header-sub {
            font-size: 10px;
            color: #64748b;
            margin: 0;
          }
          .meta-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 8px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            padding: 10px 14px;
            border-radius: 6px;
            margin-bottom: 14px;
          }
          .meta-item {
            font-size: 11px;
          }
          .meta-label {
            color: #64748b;
            font-weight: 600;
            display: inline-block;
            width: 140px;
          }
          .meta-val {
            color: #0f172a;
            font-weight: 700;
          }
          .kpi-row {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 10px;
            margin-bottom: 16px;
          }
          .kpi-card {
            padding: 8px 12px;
            border-radius: 6px;
            text-align: center;
            border: 1px solid #cbd5e1;
            background: #f1f5f9;
          }
          .kpi-card.success {
            background: #ecfdf5;
            border-color: #a7f3d0;
            color: #065f46;
          }
          .kpi-card.danger {
            background: #fef2f2;
            border-color: #fecaca;
            color: #991b1b;
          }
          .kpi-card.info {
            background: #eef2ff;
            border-color: #c7d2fe;
            color: #3730a3;
          }
          .kpi-label {
            font-size: 9px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 2px;
          }
          .kpi-num {
            font-size: 16px;
            font-weight: 800;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 8px;
          }
          th {
            background: #1e293b;
            color: #ffffff;
            font-weight: 700;
            text-align: left;
            padding: 6px 8px;
            font-size: 10px;
            border: 1px solid #1e293b;
          }
          td {
            padding: 6px 8px;
            border: 1px solid #e2e8f0;
            font-size: 10px;
            vertical-align: top;
          }
          tr:nth-child(even) {
            background: #f8fafc;
          }
          tr.completed {
            background: #f0fdf4;
          }
          .badge {
            display: inline-block;
            padding: 2px 6px;
            border-radius: 4px;
            font-size: 9px;
            font-weight: 700;
          }
          .badge-success {
            background: #d1fae5;
            color: #065f46;
          }
          .badge-danger {
            background: #fee2e2;
            color: #991b1b;
          }
          .footer {
            margin-top: 20px;
            padding-top: 10px;
            border-top: 1px solid #e2e8f0;
            display: flex;
            justify-content: space-between;
            font-size: 9px;
            color: #94a3b8;
          }
          @media print {
            body { padding: 0; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header-banner">
          <div>
            <h1 class="header-title">LAPORAN CHECKLIST SOP & TUGAS BERKALA</h1>
            <p class="header-sub">SISTEM MANAJEMEN WORK ORDER & CREATIVE MARKETING</p>
          </div>
          <div style="text-align: right;">
            <p class="header-sub">Waktu Cetak:</p>
            <p style="font-weight: 700; margin: 0;">${formatIndonesianDateWIB(getTodayWIB())} ${formatTimeWIB()} WIB</p>
          </div>
        </div>

        <div class="meta-grid">
          <div class="meta-item"><span class="meta-label">Nama Petugas / PIC:</span><span class="meta-val">${payload.userName}</span></div>
          <div class="meta-item"><span class="meta-label">Periode:</span><span class="meta-val">${periodLabel}</span></div>
          <div class="meta-item"><span class="meta-label">Divisi / Peran:</span><span class="meta-val">${payload.roleDisplayName} (${payload.userRole})</span></div>
          <div class="meta-item"><span class="meta-label">Tanggal / Rentang:</span><span class="meta-val">${payload.dateLabel}</span></div>
        </div>

        <div class="kpi-row">
          <div class="kpi-card">
            <div class="kpi-label">Total Tugas</div>
            <div class="kpi-num">${payload.metrics.total}</div>
          </div>
          <div class="kpi-card success">
            <div class="kpi-label">Selesai</div>
            <div class="kpi-num">${payload.metrics.completed}</div>
          </div>
          <div class="kpi-card danger">
            <div class="kpi-label">Belum Selesai</div>
            <div class="kpi-num">${payload.metrics.uncompleted}</div>
          </div>
          <div class="kpi-card info">
            <div class="kpi-label">Progres (%)</div>
            <div class="kpi-num">${payload.metrics.completionRate}%</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 25px; text-align: center;">No</th>
              <th style="width: 140px;">Kategori / Bagian</th>
              <th>Uraian Tugas / SOP</th>
              <th style="width: 100px; text-align: center;">Tipe</th>
              <th style="width: 90px; text-align: center;">Status</th>
              <th style="width: 160px;">Catatan / Link Hasil</th>
            </tr>
          </thead>
          <tbody>
            ${payload.items.map(item => `
              <tr class="${item.isCompleted ? 'completed' : ''}">
                <td style="text-align: center; font-weight: 700;">${item.no}</td>
                <td style="font-weight: 700; color: #334155;">${item.section}</td>
                <td>
                  <strong>${item.title}</strong>
                  ${item.priority ? `<div style="font-size: 8.5px; color: #64748b; margin-top: 2px;">Prioritas: ${item.priority}</div>` : ''}
                </td>
                <td style="text-align: center; font-size: 9px; color: #64748b;">${item.type}</td>
                <td style="text-align: center;">
                  <span class="badge ${item.isCompleted ? 'badge-success' : 'badge-danger'}">
                    ${item.isCompleted ? `[v] Selesai ${item.completedAt ? `(${item.completedAt})` : ''}` : '[ ] Belum Selesai'}
                  </span>
                </td>
                <td style="font-size: 9px; color: #475569;">${item.notes || '-'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="footer">
          <div>Dicetak secara otomatis oleh Sistem Work Order & Creative Marketing</div>
          <div>Status: ${payload.metrics.completed}/${payload.metrics.total} (${payload.metrics.completionRate}%) Selesai</div>
        </div>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 300);
          }
        </script>
      </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
}
