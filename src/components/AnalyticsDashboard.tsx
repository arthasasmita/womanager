import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  WorkOrder,
  ContentPlanItem,
  UserAccount,
  UserRole,
  DailyTaskRecord,
  WorkOrderStatus
} from '../types';
import {
  CheckCircle2,
  Clock,
  RotateCcw,
  User,
  Users,
  Layers,
  Calendar,
  Filter,
  BarChart3,
  TrendingUp,
  Download,
  Printer,
  ChevronRight,
  Eye,
  AlertCircle,
  FileSpreadsheet,
  Search,
  Sparkles,
  ClipboardList,
  Video,
  Palette,
  Megaphone,
  ShieldCheck,
  CheckCheck,
  Award,
  ArrowUpRight,
  X,
  ExternalLink,
  FileText
} from 'lucide-react';
import { fetchDailyTasks } from '../services/api';
import { ROLE_CHECKLIST_TEMPLATES } from './DailyTaskView';
import { getTodayWIB, formatIndonesianDateWIB, formatTimeWIB } from '../utils/dateUtils';
import { Pagination } from './Pagination';

export interface AnalyticsDashboardProps {
  workOrders: WorkOrder[];
  contentPlans?: ContentPlanItem[];
  usersList?: UserAccount[];
  currentUser: UserAccount | null;
  onSelectWorkOrder?: (wo: WorkOrder) => void;
}

type PeriodType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM' | 'ALL_TIME';

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  workOrders,
  contentPlans = [],
  usersList = [],
  currentUser,
  onSelectWorkOrder
}) => {
  // Period filter state
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodType>('MONTHLY');
  const [customDate, setCustomDate] = useState<string>(getTodayWIB());
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState<string>(getTodayWIB());
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('ALL');
  const [searchUserQuery, setSearchUserQuery] = useState('');
  const [accountsPage, setAccountsPage] = useState(1);
  const accountsPageSize = 20;

  // Pagination for user drill-down modal tabs
  const [detailWOsPage, setDetailWOsPage] = useState(1);
  const [detailDailyTasksPage, setDetailDailyTasksPage] = useState(1);
  const [detailContentPlansPage, setDetailContentPlansPage] = useState(1);
  const detailModalPageSize = 20;
  
  // Selected user for drill-down modal
  const [selectedUserDetail, setSelectedUserDetail] = useState<UserAccount | null>(null);
  const [detailActiveTab, setDetailActiveTab] = useState<'WORK_ORDERS' | 'DAILY_TASKS' | 'CONTENT_PLANS'>('WORK_ORDERS');

  // Reset drill-down pages when selected user or tab changes
  useEffect(() => {
    setDetailWOsPage(1);
    setDetailDailyTasksPage(1);
    setDetailContentPlansPage(1);
  }, [selectedUserDetail?.id, detailActiveTab]);

  // Daily Tasks state from backend
  const [dailyTaskRecords, setDailyTaskRecords] = useState<DailyTaskRecord[]>([]);
  const [isLoadingDailyTasks, setIsLoadingDailyTasks] = useState(false);

  // Fetch daily task records on mount and when period changes
  useEffect(() => {
    let isMounted = true;
    setIsLoadingDailyTasks(true);
    fetchDailyTasks()
      .then(records => {
        if (isMounted) {
          setDailyTaskRecords(records);
        }
      })
      .catch(err => console.warn('Could not fetch daily tasks in analytics:', err))
      .finally(() => {
        if (isMounted) setIsLoadingDailyTasks(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Compute date boundaries based on selected period
  const dateRange = useMemo(() => {
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    if (selectedPeriod === 'DAILY') {
      const start = new Date(customDate + 'T00:00:00+07:00');
      const end = new Date(customDate + 'T23:59:59+07:00');
      return { start, end, label: `Harian: ${formatIndonesianDateWIB(customDate)}` };
    }

    if (selectedPeriod === 'WEEKLY') {
      const start = new Date(today);
      start.setDate(today.getDate() - 7);
      start.setHours(0, 0, 0, 0);
      return { start, end: today, label: '7 Hari Terakhir (Mingguan)' };
    }

    if (selectedPeriod === 'MONTHLY') {
      const start = new Date(today);
      start.setDate(today.getDate() - 30);
      start.setHours(0, 0, 0, 0);
      return { start, end: today, label: '30 Hari Terakhir (Bulanan)' };
    }

    if (selectedPeriod === 'CUSTOM') {
      const start = new Date(customStartDate + 'T00:00:00+07:00');
      const end = new Date(customEndDate + 'T23:59:59+07:00');
      return {
        start,
        end,
        label: `Rentang Kustom: ${formatIndonesianDateWIB(customStartDate, { includeDay: false })} s/d ${formatIndonesianDateWIB(customEndDate, { includeDay: false })}`
      };
    }

    // ALL_TIME
    return { start: new Date('2020-01-01'), end: today, label: 'Semua Waktu (Kumulatif)' };
  }, [selectedPeriod, customDate, customStartDate, customEndDate]);

  // Filter Work Orders by Period
  const periodWorkOrders = useMemo(() => {
    return workOrders.filter(wo => {
      const created = new Date(wo.createdAt);
      return created >= dateRange.start && created <= dateRange.end;
    });
  }, [workOrders, dateRange]);

  // Filter Content Plans by Period
  const periodContentPlans = useMemo(() => {
    return contentPlans.filter(cp => {
      const planDate = cp.publishDate ? new Date(cp.publishDate) : new Date(cp.createdAt);
      return planDate >= dateRange.start && planDate <= dateRange.end;
    });
  }, [contentPlans, dateRange]);

  // Filter Daily Task records by Period
  const periodDailyTasks = useMemo(() => {
    return dailyTaskRecords.filter(dt => {
      const taskDate = new Date(dt.date + 'T12:00:00');
      return taskDate >= dateRange.start && taskDate <= dateRange.end;
    });
  }, [dailyTaskRecords, dateRange]);

  // Executive KPI summary calculations
  const totalWO = periodWorkOrders.length;
  const approvedWO = periodWorkOrders.filter(w => w.status === 'APPROVED').length;
  const activeWO = periodWorkOrders.filter(w => w.status === 'IN_PROGRESS' || w.status === 'IN_REVIEW' || w.status === 'REVISION').length;
  const inProgressWO = periodWorkOrders.filter(w => w.status === 'IN_PROGRESS').length;
  const inReviewWO = periodWorkOrders.filter(w => w.status === 'IN_REVIEW').length;
  const revisionWO = periodWorkOrders.filter(w => w.status === 'REVISION').length;
  const queueWO = periodWorkOrders.filter(w => w.status === 'QUEUE').length;

  const completionRate = totalWO > 0 ? Math.round((approvedWO / totalWO) * 100) : 0;

  // On-time completion rate
  const onTimeCount = periodWorkOrders.filter(w => {
    if (w.status !== 'APPROVED' || !w.completedAt || !w.targetDeadline) return false;
    return new Date(w.completedAt).getTime() <= new Date(w.targetDeadline).getTime();
  }).length;
  const onTimeRate = approvedWO > 0 ? Math.round((onTimeCount / approvedWO) * 100) : 100;

  // Team average daily task compliance rate
  const avgTeamCompliance = useMemo(() => {
    if (periodDailyTasks.length === 0) return 0;
    const sum = periodDailyTasks.reduce((acc, dt) => acc + (dt.complianceRate || 0), 0);
    return Math.round(sum / periodDailyTasks.length);
  }, [periodDailyTasks]);

  // Build complete account workload & performance matrix for each user
  const accountPerformanceList = useMemo(() => {
    return usersList.map(user => {
      const userWorkOrders = periodWorkOrders.filter(wo => {
        const isDesigner = wo.designerName && (wo.designerName.toLowerCase() === user.name.toLowerCase() || wo.designerName.toLowerCase() === user.username.toLowerCase());
        const isMarketing = wo.marketingName && (wo.marketingName.toLowerCase() === user.name.toLowerCase() || wo.marketingName.toLowerCase() === user.username.toLowerCase());
        return isDesigner || isMarketing;
      });

      const assignedCount = userWorkOrders.length;
      const doneCount = userWorkOrders.filter(w => w.status === 'APPROVED').length;
      const activeCount = userWorkOrders.filter(w => w.status === 'IN_PROGRESS' || w.status === 'IN_REVIEW' || w.status === 'REVISION').length;
      const revisionCount = userWorkOrders.filter(w => w.status === 'REVISION').length;

      // User's Daily Tasks in this period
      const userDailyTasks = periodDailyTasks.filter(dt => 
        dt.userId === user.id || 
        dt.userName.toLowerCase() === user.name.toLowerCase() || 
        dt.userName.toLowerCase() === user.username.toLowerCase()
      );

      const totalDaysLogged = userDailyTasks.length;
      const avgCompliance = totalDaysLogged > 0
        ? Math.round(userDailyTasks.reduce((acc, dt) => acc + (dt.complianceRate || 0), 0) / totalDaysLogged)
        : 0;
      const totalSopCompleted = userDailyTasks.reduce((acc, dt) => acc + (dt.completedCount || 0), 0);

      // User's Content Plans in this period
      const userContentPlans = periodContentPlans.filter(cp => 
        (cp.designerOrCreator && (cp.designerOrCreator.toLowerCase() === user.name.toLowerCase() || cp.designerOrCreator.toLowerCase() === user.username.toLowerCase())) ||
        (cp.createdByName && (cp.createdByName.toLowerCase() === user.name.toLowerCase() || cp.createdByName.toLowerCase() === user.username.toLowerCase()))
      );

      // Workload Level Categorization
      // 0-1 task aktif: Ringan
      // 2-4 task aktif: Optimal
      // 5-7 task aktif: Padat
      // 8+ task aktif: Overload
      let workloadLevel: 'LIGHT' | 'OPTIMAL' | 'HEAVY' | 'OVERLOAD' = 'LIGHT';
      let workloadLabel = 'Ringan';
      let workloadColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
      let workloadBadgeBg = 'bg-emerald-500';

      if (activeCount >= 8) {
        workloadLevel = 'OVERLOAD';
        workloadLabel = 'Overload (Tinggi)';
        workloadColor = 'bg-rose-50 text-rose-700 border-rose-200';
        workloadBadgeBg = 'bg-rose-500';
      } else if (activeCount >= 5) {
        workloadLevel = 'HEAVY';
        workloadLabel = 'Padat';
        workloadColor = 'bg-amber-50 text-amber-700 border-amber-200';
        workloadBadgeBg = 'bg-amber-500';
      } else if (activeCount >= 2) {
        workloadLevel = 'OPTIMAL';
        workloadLabel = 'Optimal';
        workloadColor = 'bg-blue-50 text-blue-700 border-blue-200';
        workloadBadgeBg = 'bg-blue-500';
      }

      return {
        user,
        assignedCount,
        doneCount,
        activeCount,
        revisionCount,
        completionRate: assignedCount > 0 ? Math.round((doneCount / assignedCount) * 100) : 0,
        workloadLevel,
        workloadLabel,
        workloadColor,
        workloadBadgeBg,
        userDailyTasks,
        totalDaysLogged,
        avgCompliance,
        totalSopCompleted,
        userContentPlans,
        contentPlansCount: userContentPlans.length,
        userWorkOrders
      };
    });
  }, [usersList, periodWorkOrders, periodDailyTasks, periodContentPlans]);

  // Filtered account matrix based on search query and role filter
  const filteredAccounts = useMemo(() => {
    return accountPerformanceList.filter(item => {
      if (selectedRoleFilter !== 'ALL' && item.user.role !== selectedRoleFilter) {
        return false;
      }
      if (searchUserQuery.trim()) {
        const q = searchUserQuery.toLowerCase();
        const matchesName = item.user.name.toLowerCase().includes(q);
        const matchesUser = item.user.username.toLowerCase().includes(q);
        const matchesRole = item.user.role.toLowerCase().includes(q);
        const matchesTitle = (item.user.title || '').toLowerCase().includes(q);
        if (!matchesName && !matchesUser && !matchesRole && !matchesTitle) return false;
      }
      return true;
    });
  }, [accountPerformanceList, selectedRoleFilter, searchUserQuery]);

  // Category distribution
  const categoryBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    periodWorkOrders.forEach(wo => {
      counts[wo.category] = (counts[wo.category] || 0) + 1;
    });
    return counts;
  }, [periodWorkOrders]);

  // Export Excel (.xlsx) Handler with Multi-sheet support
  const handleExportExcel = () => {
    try {
      const todayDate = getTodayWIB();
      const wb = XLSX.utils.book_new();

      // Sheet 1: Matriks Kinerja & Beban Kerja Akun
      const matrixData = filteredAccounts.map((item, idx) => ({
        'No': idx + 1,
        'Nama Lengkap': item.user.name,
        'Username': `@${item.user.username}`,
        'Peran (Role)': item.user.role,
        'Jabatan / Title': item.user.title || '-',
        'Status Beban Kerja': item.workloadLabel,
        'Total WO Ditugaskan': item.assignedCount,
        'WO Selesai (Approved)': item.doneCount,
        'WO Sedang Aktif': item.activeCount,
        'WO Revisi': item.revisionCount,
        'Tingkat Penyelesaian (%)': `${item.completionRate}%`,
        'Hari Input Daily Task': item.totalDaysLogged,
        'Kepatuhan SOP (%)': `${item.avgCompliance}%`,
        'Total Checklist Selesai': item.totalSopCompleted,
        'Total Rencana Konten': item.contentPlansCount
      }));
      const wsMatrix = XLSX.utils.json_to_sheet(matrixData);
      wsMatrix['!cols'] = [
        { wch: 5 }, { wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 20 },
        { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 12 },
        { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 22 }, { wch: 18 }
      ];
      XLSX.utils.book_append_sheet(wb, wsMatrix, 'Kinerja Tim');

      // Sheet 2: Rincian Work Orders pada Periode
      const woData = periodWorkOrders.map((wo, idx) => ({
        'No': idx + 1,
        'Nomor WO': wo.orderNumber,
        'Judul Proyek': wo.title,
        'Kategori': wo.category,
        'Klien': wo.clientName,
        'Desainer': wo.designerName || 'Belum Diambil',
        'Marketing': wo.marketingName || '-',
        'Status': wo.status,
        'Prioritas': wo.priority,
        'Target Deadline': wo.targetDeadline,
        'Tanggal Dibuat': wo.createdAt,
        'Tanggal Selesai': wo.completedAt || '-'
      }));
      const wsWO = XLSX.utils.json_to_sheet(woData);
      wsWO['!cols'] = [
        { wch: 5 }, { wch: 15 }, { wch: 26 }, { wch: 18 }, { wch: 20 },
        { wch: 20 }, { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 18 },
        { wch: 20 }, { wch: 20 }
      ];
      XLSX.utils.book_append_sheet(wb, wsWO, 'Daftar Work Orders');

      // Sheet 3: Riwayat Daily Tasks pada Periode
      const dtData = periodDailyTasks.map((dt, idx) => ({
        'No': idx + 1,
        'Tanggal': dt.date,
        'Nama Akun': dt.userName,
        'Peran': dt.userRole,
        'Tugas Dicentang': dt.completedCount,
        'Total SOP': dt.totalCount,
        'Tingkat Kepatuhan (%)': `${dt.complianceRate}%`,
        'Waktu Rekam': dt.updatedAt
      }));
      const wsDT = XLSX.utils.json_to_sheet(dtData);
      wsDT['!cols'] = [
        { wch: 5 }, { wch: 14 }, { wch: 22 }, { wch: 16 },
        { wch: 16 }, { wch: 12 }, { wch: 20 }, { wch: 22 }
      ];
      XLSX.utils.book_append_sheet(wb, wsDT, 'Riwayat Daily Tasks');

      // Write file
      XLSX.writeFile(wb, `Laporan_Kinerja_Tim_${selectedPeriod}_${todayDate}.xlsx`);
    } catch (err) {
      console.error('Gagal mengekspor file Excel:', err);
      alert('Gagal mengekspor file Excel. Silakan coba lagi.');
    }
  };

  // Export CSV Handler with UTF-8 BOM (Byte Order Mark) to prevent file corruption
  const handleExportCSV = () => {
    try {
      const headers = [
        'ID Akun',
        'Nama Lengkap',
        'Username',
        'Peran (Role)',
        'Jabatan/Title',
        'Periode Laporan',
        'Total WO Ditugaskan',
        'WO Selesai (Approved)',
        'WO Sedang Aktif',
        'WO Revisi',
        'Tingkat Penyelesaian WO (%)',
        'Status Beban Kerja',
        'Hari Input Daily Task',
        'Rata-rata Kepatuhan SOP (%)',
        'Total Checklist SOP Dikerjakan',
        'Total Rencana Konten'
      ];

      const escapeCSV = (str: string | number) => {
        const val = String(str ?? '');
        if (val.includes(',') || val.includes('"') || val.includes('\n')) {
          return `"${val.replace(/"/g, '""')}"`;
        }
        return `"${val}"`;
      };

      const rows = filteredAccounts.map(item => [
        escapeCSV(item.user.id),
        escapeCSV(item.user.name),
        escapeCSV(`@${item.user.username}`),
        escapeCSV(item.user.role),
        escapeCSV(item.user.title || '-'),
        escapeCSV(dateRange.label),
        item.assignedCount,
        item.doneCount,
        item.activeCount,
        item.revisionCount,
        escapeCSV(`${item.completionRate}%`),
        escapeCSV(item.workloadLabel),
        item.totalDaysLogged,
        escapeCSV(`${item.avgCompliance}%`),
        item.totalSopCompleted,
        item.contentPlansCount
      ]);

      // Prepend UTF-8 BOM (\uFEFF) to make Excel recognize encoding properly
      const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Laporan_Kinerja_Tim_${selectedPeriod}_${getTodayWIB()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Gagal mengekspor CSV:', err);
      alert('Gagal mengekspor file CSV. Silakan coba lagi.');
    }
  };

  // Export PDF Report Handler using jsPDF and autoTable
  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
      });

      const todayDateStr = getTodayWIB();
      const formattedDate = formatIndonesianDateWIB(todayDateStr);
      const formattedTime = formatTimeWIB();

      // Page background and header decorative banner
      doc.setFillColor(30, 27, 75); // Dark Indigo
      doc.rect(0, 0, 297, 24, 'F');

      // Header Text
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('WORK ORDER & CREATIVE MARKETING MANAGEMENT SYSTEM', 14, 11);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(199, 210, 254);
      doc.text('Laporan Resmi Kinerja Tim, Beban Kerja (Workload), dan Kepatuhan SOP Harian (WIB)', 14, 18);

      // Report Info Bar (Right aligned)
      doc.setFontSize(8);
      doc.setTextColor(224, 231, 255);
      doc.text(`Periode: ${dateRange.label}`, 283, 11, { align: 'right' });
      doc.text(`Dicetak: ${formattedDate} (${formattedTime}) | Oleh: ${currentUser?.name || 'Administrator'}`, 283, 18, { align: 'right' });

      // Summary KPI Boxes
      const startY = 28;
      const boxWidth = 64;
      const boxHeight = 16;
      const spacing = 5;

      const kpis = [
        { label: 'TOTAL WORK ORDER', val: `${totalWO} Order`, sub: `${approvedWO} Selesai (${completionRate}%)`, color: [238, 242, 255], border: [199, 210, 254], text: [49, 46, 129] },
        { label: 'BEBAN KERJA AKTIF', val: `${activeWO} Order`, sub: `${inProgressWO} Dikerjakan • ${inReviewWO} Review`, color: [238, 242, 255], border: [199, 210, 254], text: [79, 70, 229] },
        { label: 'DALAM REVISI', val: `${revisionWO} Order`, sub: 'Memerlukan Penyesuaian', color: [255, 241, 242], border: [254, 205, 211], text: [225, 29, 72] },
        { label: 'RATA-RATA KEPATUHAN SOP', val: `${avgTeamCompliance}%`, sub: `${periodDailyTasks.length} Catatan Checklist`, color: [236, 253, 245], border: [167, 243, 208], text: [5, 150, 105] },
      ];

      kpis.forEach((kpi, idx) => {
        const x = 14 + idx * (boxWidth + spacing);
        doc.setFillColor(kpi.color[0], kpi.color[1], kpi.color[2]);
        doc.setDrawColor(kpi.border[0], kpi.border[1], kpi.border[2]);
        doc.roundedRect(x, startY, boxWidth, boxHeight, 2, 2, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(kpi.label, x + 4, startY + 4.5);

        doc.setFontSize(11);
        doc.setTextColor(kpi.text[0], kpi.text[1], kpi.text[2]);
        doc.text(kpi.val, x + 4, startY + 10);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(kpi.sub, x + 4, startY + 14);
      });

      // Prepare Table Data for autoTable
      const tableHeaders = [
        'No',
        'Nama Anggota',
        'Username & Peran',
        'Status Beban',
        'Total WO',
        'Selesai',
        'Aktif',
        'Revisi',
        'Selesai (%)',
        'Kepatuhan SOP',
        'Total SOP',
        'Konten'
      ];

      const tableRows = filteredAccounts.map((item, idx) => [
        idx + 1,
        item.user.name,
        `@${item.user.username}\n(${item.user.role})`,
        item.workloadLabel,
        item.assignedCount,
        item.doneCount,
        item.activeCount,
        item.revisionCount,
        `${item.completionRate}%`,
        `${item.avgCompliance}%`,
        `${item.totalSopCompleted} tugas`,
        item.contentPlansCount
      ]);

      // Draw AutoTable
      autoTable(doc, {
        head: [tableHeaders],
        body: tableRows,
        startY: startY + boxHeight + 6,
        theme: 'grid',
        headStyles: {
          fillColor: [49, 46, 129],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'center',
          valign: 'middle',
          cellPadding: 2.5
        },
        bodyStyles: {
          fontSize: 7.5,
          textColor: [30, 41, 59],
          cellPadding: 2.2,
          valign: 'middle'
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 10 },
          1: { halign: 'left', fontStyle: 'bold', cellWidth: 40 },
          2: { halign: 'left', cellWidth: 32 },
          3: { halign: 'center', cellWidth: 26 },
          4: { halign: 'center', fontStyle: 'bold', cellWidth: 18 },
          5: { halign: 'center', fontStyle: 'bold', textColor: [5, 150, 105], cellWidth: 18 },
          6: { halign: 'center', fontStyle: 'bold', textColor: [79, 70, 229], cellWidth: 16 },
          7: { halign: 'center', fontStyle: 'bold', textColor: [225, 29, 72], cellWidth: 16 },
          8: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
          9: { halign: 'center', fontStyle: 'bold', textColor: [5, 150, 105], cellWidth: 26 },
          10: { halign: 'center', cellWidth: 22 },
          11: { halign: 'center', cellWidth: 18 }
        },
        didDrawPage: (data) => {
          // Footer
          const pageCount = (doc as any).internal.getNumberOfPages();
          const pageCurrent = data.pageNumber;
          doc.setFontSize(7.5);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `Dokumen ini dibuat otomatis oleh Sistem Manajemen Work Order & Kreatif • Halaman ${pageCurrent} dari ${pageCount}`,
            14,
            205
          );
          doc.text(
            `Kerahasiaan Internal Perusahaan • ${dateRange.label}`,
            283,
            205,
            { align: 'right' }
          );
        }
      });

      // Save PDF file
      const dateStr = new Date().toISOString().split('T')[0];
      doc.save(`Laporan_Kinerja_Tim_${selectedPeriod}_${dateStr}.pdf`);
    } catch (err) {
      console.error('Gagal mencetak/mengunduh PDF:', err);
      alert('Terjadi kesalahan saat memproses laporan PDF. Silakan coba lagi.');
    }
  };

  // Drill-down selected user stats
  const selectedUserStats = useMemo(() => {
    if (!selectedUserDetail) return null;
    return accountPerformanceList.find(a => a.user.id === selectedUserDetail.id) || null;
  }, [selectedUserDetail, accountPerformanceList]);

  return (
    <div className="space-y-6">
      {/* Top Controls & Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <BarChart3 className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-bold text-slate-900">
              Laporan Kinerja & Beban Kerja Akun
            </h2>
            <span className="px-2.5 py-0.5 bg-indigo-100 text-indigo-800 text-[11px] font-bold rounded-full">
              Super Admin & Supervisor
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Monitoring rekapitulasi tugas harian/mingguan/bulanan, kepatuhan SOP checklist, dan beban kerja seluruh anggota tim.
          </p>
        </div>

        {/* Action Buttons: PDF, Excel, and CSV */}
        <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition active:scale-95"
            title="Unduh laporan lengkap dalam format dokumen PDF resmi"
          >
            <FileText className="w-4 h-4" />
            <span>Cetak / Unduh PDF</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-300 transition active:scale-95"
            title="Unduh seluruh data tabel & rincian order dalam format Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 transition active:scale-95"
            title="Unduh format CSV (UTF-8) yang kompatibel dengan semua spreadsheet"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </div>

      {/* Filter & Period Selector Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Period Selector Buttons */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto scrollbar-none">
          <button
            onClick={() => setSelectedPeriod('DAILY')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              selectedPeriod === 'DAILY'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Harian (Daily)</span>
          </button>

          <button
            onClick={() => setSelectedPeriod('WEEKLY')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              selectedPeriod === 'WEEKLY'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Mingguan (7 Hari)</span>
          </button>

          <button
            onClick={() => setSelectedPeriod('MONTHLY')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              selectedPeriod === 'MONTHLY'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Bulanan (30 Hari)</span>
          </button>

          <button
            onClick={() => setSelectedPeriod('CUSTOM')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              selectedPeriod === 'CUSTOM'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Rentang Kustom</span>
          </button>

          <button
            onClick={() => setSelectedPeriod('ALL_TIME')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              selectedPeriod === 'ALL_TIME'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Semua Waktu</span>
          </button>
        </div>

        {/* Date Picker (if Daily or Custom) or Search & Role Filter */}
        <div className="flex items-center gap-2 flex-wrap">
          {selectedPeriod === 'DAILY' && (
            <div className="flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-xl">
              <span className="text-[11px] font-bold text-indigo-800">Tanggal:</span>
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="bg-white border border-indigo-200 rounded-lg text-xs px-2 py-1 text-slate-800 font-semibold outline-none"
              />
            </div>
          )}

          {selectedPeriod === 'CUSTOM' && (
            <div className="flex items-center gap-1.5 bg-indigo-50/80 border border-indigo-200 px-2.5 py-1 rounded-xl flex-wrap">
              <span className="text-[11px] font-bold text-indigo-900">Dari:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-white border border-indigo-200 rounded-lg text-xs px-2 py-1 text-slate-800 font-semibold outline-none"
              />
              <span className="text-[11px] font-bold text-indigo-900">s/d:</span>
              <input
                type="date"
                value={customEndDate}
                min={customStartDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-white border border-indigo-200 rounded-lg text-xs px-2 py-1 text-slate-800 font-semibold outline-none"
              />
            </div>
          )}

          {/* Role Filter Dropdown */}
          <div className="flex items-center gap-1">
            <select
              value={selectedRoleFilter}
              onChange={(e) => setSelectedRoleFilter(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 outline-none hover:border-slate-400"
            >
              <option value="ALL">Semua Peran (All Roles)</option>
              <option value="MARKETING">Marketing</option>
              <option value="DESIGNER">Desainer Grafis</option>
              <option value="CONTENT_CREATOR">Konten Kreator</option>
              <option value="SUPERVISOR">Supervisor</option>
              <option value="CLIENT">Klien</option>
            </select>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama akun / username..."
              value={searchUserQuery}
              onChange={(e) => setSearchUserQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:border-indigo-400 w-48"
            />
          </div>
        </div>
      </div>

      {/* Active Period Banner */}
      <div className="px-4 py-2.5 bg-indigo-50/60 border border-indigo-100 rounded-xl flex items-center justify-between text-xs text-indigo-900">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
          <span className="font-semibold">Rentang Data Terpilih:</span>
          <span className="font-bold bg-white px-2.5 py-0.5 rounded-md border border-indigo-200 text-indigo-700 shadow-2xs">
            {dateRange.label}
          </span>
        </div>
        <span className="text-[11px] text-indigo-600 font-medium hidden sm:inline">
          Menampilkan {filteredAccounts.length} Akun Tim & {periodWorkOrders.length} Work Order
        </span>
      </div>

      {/* Executive Metric Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Work Orders */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Work Order</span>
            <div className="text-2xl font-black text-slate-900 mt-1">{totalWO}</div>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">{approvedWO} Disetujui ({completionRate}%)</span>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        {/* Beban Kerja Aktif */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Beban Kerja Aktif</span>
            <div className="text-2xl font-black text-indigo-600 mt-1">{activeWO}</div>
            <span className="text-[11px] text-slate-500 font-medium mt-0.5 block">{inProgressWO} Dikerjakan • {inReviewWO} Review</span>
          </div>
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Perlu Revisi */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Dalam Revisi</span>
            <div className="text-2xl font-black text-rose-600 mt-1">{revisionWO}</div>
            <span className="text-[11px] text-rose-500 font-semibold mt-0.5 block">Butuh Penyesuaian</span>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>

        {/* Kepatuhan Daily Task */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Kepatuhan Daily Task</span>
            <div className="text-2xl font-black text-emerald-600 mt-1">{avgTeamCompliance}%</div>
            <span className="text-[11px] text-emerald-600 font-semibold mt-0.5 block">Rata-rata Checklist SOP</span>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
            <ClipboardList className="w-5 h-5" />
          </div>
        </div>

        {/* Antrian Menunggu */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between col-span-2 lg:col-span-1">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Antrian (Queue)</span>
            <div className="text-2xl font-black text-amber-600 mt-1">{queueWO}</div>
            <span className="text-[11px] text-amber-600 font-semibold mt-0.5 block">Siap Diambil Tim</span>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Account Workload & Performance Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Matriks Beban Kerja & Kinerja Setiap Akun ({filteredAccounts.length} Akun)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Analisis beban kerja aktif, status penyelesaian order, checklist SOP harian, dan rekomendasi kapasitas tim.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                <th className="py-3.5 px-4">Nama Akun & Peran</th>
                <th className="py-3.5 px-4 text-center">Status Beban Kerja</th>
                <th className="py-3.5 px-4 text-center">WO Ditugaskan</th>
                <th className="py-3.5 px-4 text-center">Selesai (Done)</th>
                <th className="py-3.5 px-4 text-center">Sedang Aktif</th>
                <th className="py-3.5 px-4 text-center">Revisi</th>
                <th className="py-3.5 px-4 text-center">Daily Task SOP</th>
                <th className="py-3.5 px-4 text-center">Content Plan</th>
                <th className="py-3.5 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-10 text-slate-400 font-medium">
                    Tidak ada data akun yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                (() => {
                  const maxAccountPages = Math.max(1, Math.ceil(filteredAccounts.length / accountsPageSize));
                  const safeAccountPage = Math.min(accountsPage, maxAccountPages);
                  const startIndex = (safeAccountPage - 1) * accountsPageSize;
                  const paginatedAccounts = filteredAccounts.slice(startIndex, startIndex + accountsPageSize);

                  return paginatedAccounts.map(item => (
                  <tr key={item.user.id} className="hover:bg-slate-50/70 transition">
                    {/* User Identity */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-xs shrink-0 border border-indigo-200">
                          {item.user.avatar || item.user.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{item.user.name}</span>
                            {item.user.isSuperAdmin && (
                              <span className="px-1.5 py-0.2 bg-purple-100 text-purple-700 font-black text-[9px] rounded">
                                SUPER ADMIN
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[11px] text-slate-400">@{item.user.username}</span>
                            <span className="text-slate-300">•</span>
                            <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded">
                              {item.user.role}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Workload Status Badge */}
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${item.workloadColor}`}>
                        <span className={`w-2 h-2 rounded-full ${item.workloadBadgeBg}`} />
                        {item.workloadLabel}
                      </span>
                    </td>

                    {/* Assigned WO */}
                    <td className="py-3 px-4 text-center">
                      <span className="font-bold text-slate-800 text-xs">{item.assignedCount}</span>
                      <span className="text-[10px] text-slate-400 block">order</span>
                    </td>

                    {/* Completed WO */}
                    <td className="py-3 px-4 text-center">
                      <span className="font-bold text-emerald-600 text-xs">{item.doneCount}</span>
                      {item.assignedCount > 0 && (
                        <span className="text-[10px] text-emerald-700 font-medium block">
                          {item.completionRate}%
                        </span>
                      )}
                    </td>

                    {/* Active WO */}
                    <td className="py-3 px-4 text-center">
                      <span className={`font-bold text-xs ${item.activeCount > 0 ? 'text-indigo-600' : 'text-slate-400'}`}>
                        {item.activeCount}
                      </span>
                      <span className="text-[10px] text-slate-400 block">aktif</span>
                    </td>

                    {/* Revision WO */}
                    <td className="py-3 px-4 text-center">
                      <span className={`font-bold text-xs ${item.revisionCount > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                        {item.revisionCount}
                      </span>
                      {item.revisionCount > 0 && (
                        <span className="text-[10px] text-rose-500 font-semibold block">perlu aksi</span>
                      )}
                    </td>

                    {/* Daily Task SOP Stats */}
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex flex-col items-center">
                        <div className="flex items-center gap-1 text-slate-800 font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{item.avgCompliance}%</span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {item.totalSopCompleted} tugas ({item.totalDaysLogged} hari)
                        </span>
                      </div>
                    </td>

                    {/* Content Plan */}
                    <td className="py-3 px-4 text-center">
                      <span className="font-bold text-purple-700 text-xs">{item.contentPlansCount}</span>
                      <span className="text-[10px] text-slate-400 block">konten</span>
                    </td>

                    {/* Action Drill Down Button */}
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => setSelectedUserDetail(item.user)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] rounded-lg transition"
                        title="Buka rincian lengkap tugas dan performa akun ini"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Rincian</span>
                      </button>
                    </td>
                  </tr>
                ));
                })()
              )}
            </tbody>
          </table>
        </div>

        {/* Matrix Table Pagination */}
        <Pagination
          currentPage={accountsPage}
          totalItems={filteredAccounts.length}
          pageSize={accountsPageSize}
          onPageChange={setAccountsPage}
          itemLabel="akun"
        />
      </div>

      {/* Visual Workload Distribution & Categories Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Workload Distribution Chart */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <User className="w-4 h-4 text-indigo-600" />
              Perbandingan Beban Kerja Tim (Selesai vs Aktif)
            </h3>
            <span className="text-xs text-slate-400">Periode Terpilih</span>
          </div>

          <div className="space-y-3.5">
            {filteredAccounts.filter(a => a.assignedCount > 0 || a.user.role === 'DESIGNER' || a.user.role === 'CONTENT_CREATOR').map(item => {
              const donePct = item.assignedCount > 0 ? Math.round((item.doneCount / item.assignedCount) * 100) : 0;
              const activePct = 100 - donePct;

              return (
                <div key={item.user.id} className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-800 font-bold">{item.user.name}</span>
                      <span className="text-[10px] text-slate-400">({item.user.role})</span>
                    </div>
                    <span className="text-slate-500 font-mono text-[11px]">
                      <strong className="text-emerald-600">{item.doneCount} Selesai</strong> / <strong className="text-indigo-600">{item.activeCount} Aktif</strong> ({item.assignedCount} Total)
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${donePct}%` }}
                      title={`Selesai: ${item.doneCount} (${donePct}%)`}
                    />
                    <div
                      className="h-full bg-indigo-500 transition-all duration-500"
                      style={{ width: `${activePct}%` }}
                      title={`Aktif: ${item.activeCount} (${activePct}%)`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-purple-600" />
              Distribusi Kategori Desain & Proyek
            </h3>
            <span className="text-xs text-slate-400">Persentase Pekerjaan</span>
          </div>

          <div className="space-y-3">
            {Object.entries(categoryBreakdown).length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-xs">
                Belum ada data kategori work order pada periode ini.
              </div>
            ) : (
              Object.entries(categoryBreakdown).map(([category, countVal]) => {
                const count = Number(countVal) || 0;
                const pct = totalWO > 0 ? Math.round((count / totalWO) * 100) : 0;
                return (
                  <div key={category} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-700">{category}</span>
                      <span className="text-purple-700 font-bold font-mono">{count} WO ({pct}%)</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-purple-600 transition-all duration-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* DRILL DOWN MODAL FOR SELECTED USER */}
      {selectedUserDetail && selectedUserStats && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-6 bg-slate-900 text-white flex items-start justify-between shrink-0">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-black text-xl flex items-center justify-center shadow-inner border border-indigo-400">
                  {selectedUserDetail.avatar || selectedUserDetail.name.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold">{selectedUserDetail.name}</h2>
                    {selectedUserDetail.isSuperAdmin && (
                      <span className="px-2 py-0.5 bg-purple-600/60 text-purple-200 text-[10px] font-bold rounded-full">
                        Super Admin
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-300 mt-1">
                    <span>@{selectedUserDetail.username}</span>
                    <span>•</span>
                    <span className="text-indigo-300 font-semibold">{selectedUserDetail.role}</span>
                    <span>•</span>
                    <span>{selectedUserDetail.title || 'Staff Anggota'}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setSelectedUserDetail(null)}
                className="p-2 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Metrics Header inside Modal */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0 text-xs">
              <div className="bg-white p-3 rounded-xl border border-slate-200">
                <span className="text-slate-400 font-semibold text-[10px] uppercase">Beban Kerja</span>
                <div className="font-bold text-slate-900 mt-0.5 text-sm">{selectedUserStats.workloadLabel}</div>
                <span className="text-slate-500 text-[10px]">{selectedUserStats.activeCount} order aktif</span>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200">
                <span className="text-slate-400 font-semibold text-[10px] uppercase">WO Selesai</span>
                <div className="font-bold text-emerald-600 mt-0.5 text-sm">{selectedUserStats.doneCount} / {selectedUserStats.assignedCount}</div>
                <span className="text-emerald-700 text-[10px]">{selectedUserStats.completionRate}% completion</span>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200">
                <span className="text-slate-400 font-semibold text-[10px] uppercase">Kepatuhan Daily SOP</span>
                <div className="font-bold text-indigo-600 mt-0.5 text-sm">{selectedUserStats.avgCompliance}%</div>
                <span className="text-indigo-700 text-[10px]">{selectedUserStats.totalSopCompleted} tugas tercentang</span>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200">
                <span className="text-slate-400 font-semibold text-[10px] uppercase">Content Plan</span>
                <div className="font-bold text-purple-700 mt-0.5 text-sm">{selectedUserStats.contentPlansCount} Konten</div>
                <span className="text-purple-600 text-[10px]">periode terpilih</span>
              </div>
            </div>

            {/* Modal Tabs */}
            <div className="px-6 border-b border-slate-200 flex items-center gap-4 shrink-0">
              <button
                onClick={() => setDetailActiveTab('WORK_ORDERS')}
                className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                  detailActiveTab === 'WORK_ORDERS'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Work Orders ({selectedUserStats.userWorkOrders.length})</span>
              </button>

              <button
                onClick={() => setDetailActiveTab('DAILY_TASKS')}
                className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                  detailActiveTab === 'DAILY_TASKS'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Riwayat Daily Tasks ({selectedUserStats.userDailyTasks.length} Hari)</span>
              </button>

              <button
                onClick={() => setDetailActiveTab('CONTENT_PLANS')}
                className={`py-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                  detailActiveTab === 'CONTENT_PLANS'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Content Plan ({selectedUserStats.userContentPlans.length})</span>
              </button>
            </div>

            {/* Modal Content Scroll Area */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {/* TAB 1: WORK ORDERS */}
              {detailActiveTab === 'WORK_ORDERS' && (() => {
                const totalWOs = selectedUserStats.userWorkOrders.length;
                const maxWOPages = Math.max(1, Math.ceil(totalWOs / detailModalPageSize));
                const safeWOPage = Math.min(detailWOsPage, maxWOPages);
                const startWO = (safeWOPage - 1) * detailModalPageSize;
                const paginatedWOs = selectedUserStats.userWorkOrders.slice(startWO, startWO + detailModalPageSize);

                return (
                  <div className="space-y-3">
                    {paginatedWOs.length === 0 ? (
                      <div className="text-center py-12 text-slate-400 text-xs">
                        Tidak ada Work Order yang ditugaskan kepada akun ini pada periode {dateRange.label}.
                      </div>
                    ) : (
                      paginatedWOs.map(wo => (
                        <div
                          key={wo.id}
                          onClick={() => {
                            if (onSelectWorkOrder) {
                              setSelectedUserDetail(null);
                              onSelectWorkOrder(wo);
                            }
                          }}
                          className="p-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer flex items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-indigo-600 text-xs">{wo.id}</span>
                              <span className="font-bold text-slate-900 text-xs">{wo.projectName}</span>
                              <span className="text-slate-400 text-[11px]">({wo.clientName})</span>
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-slate-500">
                              <span>Kategori: <strong>{wo.category}</strong></span>
                              <span>•</span>
                              <span>Deadline: <strong>{new Date(wo.targetDeadline).toLocaleDateString('id-ID')}</strong></span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              wo.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' :
                              wo.status === 'REVISION' ? 'bg-rose-100 text-rose-800' :
                              wo.status === 'IN_REVIEW' ? 'bg-purple-100 text-purple-800' :
                              'bg-blue-100 text-blue-800'
                            }`}>
                              {wo.status}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </div>
                        </div>
                      ))
                    )}

                    <Pagination
                      currentPage={safeWOPage}
                      totalItems={totalWOs}
                      pageSize={detailModalPageSize}
                      onPageChange={setDetailWOsPage}
                      itemLabel="order"
                    />
                  </div>
                );
              })()}

              {/* TAB 2: DAILY TASKS HISTORY */}
              {detailActiveTab === 'DAILY_TASKS' && (() => {
                const totalDTs = selectedUserStats.userDailyTasks.length;
                const maxDTPages = Math.max(1, Math.ceil(totalDTs / detailModalPageSize));
                const safeDTPage = Math.min(detailDailyTasksPage, maxDTPages);
                const startDT = (safeDTPage - 1) * detailModalPageSize;
                const paginatedDTs = selectedUserStats.userDailyTasks.slice(startDT, startDT + detailModalPageSize);

                return (
                  <div className="space-y-4">
                    {paginatedDTs.length === 0 ? (
                      <div className="text-center py-12 text-slate-400 text-xs">
                        Belum ada catatan daily tasks tersimpan untuk akun ini pada periode {dateRange.label}.
                      </div>
                    ) : (
                      paginatedDTs.map(dt => (
                        <div key={dt.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-indigo-600" />
                              <span className="font-bold text-slate-900 text-xs">
                                {new Date(dt.date + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                              </span>
                              <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.2 rounded-full font-bold">
                                {dt.userRole}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-700">
                                Kepatuhan: <span className="text-emerald-600">{dt.complianceRate}%</span> ({dt.completedCount}/{dt.totalCount})
                              </span>
                            </div>
                          </div>

                          {/* List completed tasks */}
                          <div className="space-y-1.5 text-xs">
                            {Object.entries(dt.templateTasks || {}).map(([idxStr, taskStateVal]) => {
                              const idx = Number(idxStr);
                              const taskState = (taskStateVal || {}) as { completed?: boolean; notes?: string; completedAt?: string };
                              const template = ROLE_CHECKLIST_TEMPLATES[dt.userRole] || ROLE_CHECKLIST_TEMPLATES.MARKETING;
                              const taskTitle = template.tasks[idx] || `Tugas #${idx + 1}`;

                              return (
                                <div
                                  key={idxStr}
                                  className={`p-2 rounded-lg flex items-start gap-2 ${
                                    taskState.completed ? 'bg-emerald-50/60 border border-emerald-200/50' : 'bg-white border border-slate-200'
                                  }`}
                                >
                                  {taskState.completed ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                  ) : (
                                    <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0 mt-0.5" />
                                  )}
                                  <div className="flex-1">
                                    <div className="flex items-center justify-between">
                                      <span className={`font-semibold ${taskState.completed ? 'text-emerald-900' : 'text-slate-700'}`}>
                                        {taskTitle}
                                      </span>
                                      {taskState.completedAt && (
                                        <span className="text-[10px] text-slate-400 font-mono">
                                          Pukul {taskState.completedAt}
                                        </span>
                                      )}
                                    </div>
                                    {taskState.notes && (
                                      <div className="text-[11px] text-slate-600 mt-1 italic bg-white/70 px-2 py-1 rounded border border-slate-200">
                                        Catatan: {taskState.notes}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}

                            {/* Custom tasks */}
                            {(dt.customTasks || []).map(ct => (
                              <div
                                key={ct.id}
                                className={`p-2 rounded-lg flex items-start gap-2 ${
                                  ct.completed ? 'bg-emerald-50/60 border border-emerald-200/50' : 'bg-white border border-slate-200'
                                }`}
                              >
                                {ct.completed ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                ) : (
                                  <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0 mt-0.5" />
                                )}
                                <div className="flex-1">
                                  <div className="flex items-center justify-between">
                                    <span className={`font-semibold ${ct.completed ? 'text-emerald-900' : 'text-slate-700'}`}>
                                      {ct.title} <span className="text-[10px] text-indigo-600">(Tugas Mandiri)</span>
                                    </span>
                                    {ct.completedAt && (
                                      <span className="text-[10px] text-slate-400 font-mono">
                                        Pukul {ct.completedAt}
                                      </span>
                                    )}
                                  </div>
                                  {ct.notes && (
                                    <div className="text-[11px] text-slate-600 mt-1 italic bg-white/70 px-2 py-1 rounded border border-slate-200">
                                      Catatan: {ct.notes}
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    )}

                    <Pagination
                      currentPage={safeDTPage}
                      totalItems={totalDTs}
                      pageSize={detailModalPageSize}
                      onPageChange={setDetailDailyTasksPage}
                      itemLabel="catatan"
                    />
                  </div>
                );
              })()}

              {/* TAB 3: CONTENT PLANS */}
              {detailActiveTab === 'CONTENT_PLANS' && (() => {
                const totalCPs = selectedUserStats.userContentPlans.length;
                const maxCPPages = Math.max(1, Math.ceil(totalCPs / detailModalPageSize));
                const safeCPPage = Math.min(detailContentPlansPage, maxCPPages);
                const startCP = (safeCPPage - 1) * detailModalPageSize;
                const paginatedCPs = selectedUserStats.userContentPlans.slice(startCP, startCP + detailModalPageSize);

                return (
                  <div className="space-y-3">
                    {paginatedCPs.length === 0 ? (
                      <div className="text-center py-12 text-slate-400 text-xs">
                        Tidak ada rencana konten yang terkait dengan akun ini pada periode {dateRange.label}.
                      </div>
                    ) : (
                      paginatedCPs.map(cp => (
                        <div key={cp.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-purple-600">{cp.id}</span>
                              <span className="font-bold text-slate-900">{cp.titleTopic}</span>
                            </div>
                            <span className="px-2 py-0.5 bg-purple-100 text-purple-800 font-bold rounded text-[10px]">
                              {cp.status}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-500">
                            <span>Platform: <strong>{cp.platform}</strong></span>
                            <span>•</span>
                            <span>Format: <strong>{cp.format}</strong></span>
                            <span>•</span>
                            <span>Klien: <strong>{cp.clientName}</strong></span>
                            {cp.publishDate && (
                              <>
                                <span>•</span>
                                <span>Tayang: <strong>{new Date(cp.publishDate).toLocaleDateString('id-ID')}</strong></span>
                              </>
                            )}
                          </div>
                        </div>
                      ))
                    )}

                    <Pagination
                      currentPage={safeCPPage}
                      totalItems={totalCPs}
                      pageSize={detailModalPageSize}
                      onPageChange={setDetailContentPlansPage}
                      itemLabel="konten"
                    />
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-100 border-t border-slate-200 flex justify-end shrink-0">
              <button
                onClick={() => setSelectedUserDetail(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

