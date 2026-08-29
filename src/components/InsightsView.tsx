import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  Video,
  Instagram,
  ShoppingBag,
  Search,
  Filter,
  Plus,
  RefreshCw,
  Edit3,
  Trash2,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  DollarSign,
  Layers,
  Sparkles,
  CheckCircle2,
  Clock,
  ChevronRight,
  BarChart3,
  Calendar,
  CalendarRange,
  User,
  AlertCircle,
  FileSpreadsheet,
  LayoutGrid,
  List,
  ArrowUpDown
} from 'lucide-react';
import { InsightReport, InsightPlatformType, ClientData, UserRole, UserAccount } from '../types';
import { formatCurrencyIDR, getDirectImageUrl } from '../lib/formatters';
import { formatIndonesianDateWIB, getTodayWIB } from '../utils/dateUtils';
import { ShopeeVideoRecap } from './ShopeeVideoRecap';
import { Pagination } from './Pagination';

interface InsightsViewProps {
  insightReports: InsightReport[];
  clients: ClientData[];
  currentUser?: UserAccount | null;
  currentUserRole?: UserRole;
  currentUserName?: string;
  onEditReport: (report: InsightReport) => void;
  onDeleteReport: (id: string) => Promise<void>;
  onSyncFromSources: () => Promise<void>;
  onCreateNewReport: () => void;
}

type InsightDateFilterType = 'ALL_TIME' | 'TODAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS' | 'CUSTOM';

export const InsightsView: React.FC<InsightsViewProps> = ({
  insightReports,
  clients,
  currentUser,
  currentUserRole = currentUser?.role || 'MARKETING',
  currentUserName = currentUser?.fullName || '',
  onEditReport,
  onDeleteReport,
  onSyncFromSources,
  onCreateNewReport
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'individual' | 'shopee_recap'>('individual');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');
  const [selectedPlatform, setSelectedPlatform] = useState<'ALL' | InsightPlatformType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'FILLED'>('ALL');
  const [selectedClient, setSelectedClient] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Date Range Filter States
  const [dateFilterType, setDateFilterType] = useState<InsightDateFilterType>('ALL_TIME');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState<string>(getTodayWIB());

  // Pagination State
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 20;

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState('');

  // Reset pagination to page 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedPlatform, statusFilter, selectedClient, searchQuery, dateFilterType, customStartDate, customEndDate, activeSubTab]);

  // Compute date boundaries
  const dateRangeBounds = useMemo(() => {
    const todayStr = getTodayWIB();
    const todayDate = new Date();

    if (dateFilterType === 'TODAY') {
      return {
        startDate: todayStr,
        endDate: todayStr,
        label: `Hari Ini (${formatIndonesianDateWIB(todayStr, { includeDay: false })})`
      };
    }

    if (dateFilterType === 'LAST_7_DAYS') {
      const d = new Date(todayDate);
      d.setDate(todayDate.getDate() - 7);
      const startStr = d.toISOString().slice(0, 10);
      return {
        startDate: startStr,
        endDate: todayStr,
        label: `7 Hari Terakhir (${formatIndonesianDateWIB(startStr, { includeDay: false })} - ${formatIndonesianDateWIB(todayStr, { includeDay: false })})`
      };
    }

    if (dateFilterType === 'LAST_30_DAYS') {
      const d = new Date(todayDate);
      d.setDate(todayDate.getDate() - 30);
      const startStr = d.toISOString().slice(0, 10);
      return {
        startDate: startStr,
        endDate: todayStr,
        label: `30 Hari Terakhir (${formatIndonesianDateWIB(startStr, { includeDay: false })} - ${formatIndonesianDateWIB(todayStr, { includeDay: false })})`
      };
    }

    if (dateFilterType === 'CUSTOM') {
      return {
        startDate: customStartDate,
        endDate: customEndDate,
        label: `Rentang Kustom: ${formatIndonesianDateWIB(customStartDate, { includeDay: false })} s/d ${formatIndonesianDateWIB(customEndDate, { includeDay: false })}`
      };
    }

    return {
      startDate: null,
      endDate: null,
      label: 'Semua Waktu'
    };
  }, [dateFilterType, customStartDate, customEndDate]);

  // Filtered reports
  const filteredReports = useMemo(() => {
    return insightReports.filter(report => {
      // Platform filter
      if (selectedPlatform !== 'ALL' && report.platformType !== selectedPlatform) {
        return false;
      }
      // Status filter
      if (statusFilter !== 'ALL' && report.status !== statusFilter) {
        return false;
      }
      // Client filter
      if (selectedClient !== 'ALL' && report.clientName !== selectedClient) {
        return false;
      }

      // Date filter
      if (dateFilterType !== 'ALL_TIME') {
        const reportDate = report.publishedDate || (report.createdAt ? report.createdAt.slice(0, 10) : '');
        if (!reportDate) {
          return false;
        }

        if (dateRangeBounds.startDate && reportDate < dateRangeBounds.startDate) {
          return false;
        }
        if (dateRangeBounds.endDate && reportDate > dateRangeBounds.endDate) {
          return false;
        }
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (report.titleTopic || '').toLowerCase().includes(q);
        const matchClient = (report.clientName || '').toLowerCase().includes(q);
        const matchDesigner = (report.designerName || '').toLowerCase().includes(q);
        const matchFormat = (report.categoryOrFormat || '').toLowerCase().includes(q);
        const matchId = (report.id || '').toLowerCase().includes(q);
        const matchNotes = (report.notes || '').toLowerCase().includes(q);
        if (!matchTitle && !matchClient && !matchDesigner && !matchFormat && !matchId && !matchNotes) {
          return false;
        }
      }
      return true;
    });
  }, [insightReports, selectedPlatform, statusFilter, selectedClient, searchQuery, dateFilterType, dateRangeBounds]);

  // Paginated Reports
  const paginatedReports = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredReports.slice(startIdx, startIdx + pageSize);
  }, [filteredReports, currentPage, pageSize]);

  // Aggregate Metrics for KPI Cards
  const stats = useMemo(() => {
    let totalShopeeGmv = 0;
    let totalShopeeOrders = 0;
    let totalShopeeViews = 0;

    let totalTiktokViews = 0;
    let totalTiktokSaves = 0;
    let totalTiktokLikes = 0;

    let totalStoryViews = 0;
    let totalStoryReplies = 0;
    let totalStorySlides = 0;

    let pendingCount = 0;
    let filledCount = 0;

    filteredReports.forEach(r => {
      if (r.status === 'FILLED') filledCount++;
      else pendingCount++;

      if (r.platformType === 'SHOPEE_VIDEO') {
        totalShopeeGmv += r.shopeeGmv || 0;
        totalShopeeOrders += r.shopeeOrders || 0;
        totalShopeeViews += r.views || 0;
      } else if (r.platformType === 'TIKTOK') {
        totalTiktokViews += r.views || 0;
        totalTiktokSaves += r.saves || 0;
        totalTiktokLikes += r.likes || 0;
      } else if (r.platformType === 'INSTAGRAM_STORY') {
        totalStoryViews += r.views || 0;
        totalStoryReplies += r.storyReplies || 0;
        totalStorySlides += r.storySlideCount || (r.storySlides?.length || 1);
      }
    });

    return {
      totalShopeeGmv,
      totalShopeeOrders,
      totalShopeeViews,
      totalTiktokViews,
      totalTiktokSaves,
      totalTiktokLikes,
      totalStoryViews,
      totalStoryReplies,
      totalStorySlides,
      pendingCount,
      filledCount,
      totalReports: filteredReports.length
    };
  }, [filteredReports]);

  const handleSyncClick = async () => {
    setIsSyncing(true);
    setSyncFeedback('');
    try {
      await onSyncFromSources();
      setSyncFeedback('Sinkronisasi data berhasil! Laporan baru dibuat otomatis.');
      setTimeout(() => setSyncFeedback(''), 4000);
    } catch (err: any) {
      setSyncFeedback('Gagal sinkronisasi: ' + err.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const getPlatformBadge = (type: InsightPlatformType) => {
    switch (type) {
      case 'SHOPEE_VIDEO':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200 shadow-2xs whitespace-nowrap">
            <ShoppingBag className="w-3.5 h-3.5 text-amber-700" /> Shopee Video
          </span>
        );
      case 'TIKTOK':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-900 text-white border border-slate-700 shadow-2xs whitespace-nowrap">
            <Video className="w-3.5 h-3.5 text-rose-400" /> TikTok Video
          </span>
        );
      case 'INSTAGRAM_STORY':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-fuchsia-100 text-fuchsia-900 border border-fuchsia-200 shadow-2xs whitespace-nowrap">
            <Instagram className="w-3.5 h-3.5 text-fuchsia-700" /> Instagram Story
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Action Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
                <BarChart3 className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">Laporan & Evaluasi Insight Konten</h1>
                <p className="text-xs text-slate-500">
                  Tracking performa Shopee Video, TikTok Video, dan Instagram Story harian berbasis hasil desain.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2.5">
            <button
              onClick={handleSyncClick}
              disabled={isSyncing}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 flex items-center gap-2 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Mensinkronkan...' : 'Sinkronkan dari Hasil Desain'}
            </button>

            {currentUserRole !== 'CLIENT' && (
              <button
                onClick={onCreateNewReport}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-indigo-600/30 flex items-center gap-2 transition"
              >
                <Plus className="w-4 h-4" /> Buat Laporan Insight Baru
              </button>
            )}
          </div>
        </div>

        {syncFeedback && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{syncFeedback}</span>
          </div>
        )}

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 pt-2 pb-0">
          <button
            onClick={() => setActiveSubTab('individual')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
              activeSubTab === 'individual'
                ? 'border-indigo-600 text-indigo-600 bg-indigo-50/50 rounded-t-xl'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>Semua Laporan Konten Video & Story</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold">
              {filteredReports.length} / {insightReports.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('shopee_recap')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
              activeSubTab === 'shopee_recap'
                ? 'border-amber-600 text-amber-900 bg-amber-50 rounded-t-xl shadow-xs'
                : 'border-transparent text-slate-500 hover:text-amber-700'
            }`}
          >
            <ShoppingBag className="w-4 h-4 text-amber-600" />
            <span>Rekap Shopee Video</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900 font-extrabold">
              Shopee GMV & Log Tanggal
            </span>
          </button>
        </div>

        {/* KPI Overview Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          {/* Shopee Video KPI */}
          <div
            onClick={() => setActiveSubTab('shopee_recap')}
            className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-1.5 cursor-pointer hover:bg-amber-100/60 hover:shadow-sm transition"
            title="Klik untuk melihat Rekap Shopee Video Lengkap"
          >
            <div className="flex items-center justify-between text-xs font-bold text-amber-900">
              <span className="flex items-center gap-1.5">
                <ShoppingBag className="w-4 h-4 text-amber-600" /> Shopee Video
              </span>
              <span className="text-[10px] bg-amber-200/80 px-2 py-0.5 rounded-full font-bold">
                Lihat Rekap ➜
              </span>
            </div>
            <div className="text-xl font-extrabold text-amber-950">
              {formatCurrencyIDR(stats.totalShopeeGmv)}
            </div>
            <div className="text-[11px] text-amber-800 flex items-center justify-between font-medium">
              <span>Pesanan: <b>{stats.totalShopeeOrders} order</b></span>
              <span>Views: <b>{stats.totalShopeeViews.toLocaleString()}</b></span>
            </div>
          </div>

          {/* TikTok KPI */}
          <div className="p-4 rounded-xl border border-slate-300 bg-slate-900 text-white space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-200">
              <span className="flex items-center gap-1.5">
                <Video className="w-4 h-4 text-rose-400" /> TikTok Video
              </span>
              <span className="text-[10px] bg-slate-800 border border-slate-700 px-2 py-0.5 rounded-full text-slate-300">
                {filteredReports.filter(r => r.platformType === 'TIKTOK').length} Video
              </span>
            </div>
            <div className="text-xl font-extrabold text-white">
              {stats.totalTiktokViews.toLocaleString()} <span className="text-xs font-normal text-slate-400">Views</span>
            </div>
            <div className="text-[11px] text-slate-300 flex items-center justify-between font-medium">
              <span>Bookmark/Saves: <b>{stats.totalTiktokSaves.toLocaleString()}</b></span>
              <span>Likes: <b>{stats.totalTiktokLikes.toLocaleString()}</b></span>
            </div>
          </div>

          {/* Instagram Story KPI */}
          <div className="p-4 rounded-xl border border-fuchsia-200 bg-fuchsia-50/50 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-fuchsia-900">
              <span className="flex items-center gap-1.5">
                <Instagram className="w-4 h-4 text-fuchsia-600" /> Instagram Story
              </span>
              <span className="text-[10px] bg-fuchsia-200/80 px-2 py-0.5 rounded-full">
                {filteredReports.filter(r => r.platformType === 'INSTAGRAM_STORY').length} Batch ({stats.totalStorySlides} Slide)
              </span>
            </div>
            <div className="text-xl font-extrabold text-fuchsia-950">
              {stats.totalStoryViews.toLocaleString()} <span className="text-xs font-normal text-fuchsia-700">Views</span>
            </div>
            <div className="text-[11px] text-fuchsia-800 flex items-center justify-between font-medium">
              <span>Balasan DM: <b>{stats.totalStoryReplies}</b></span>
              <span>Total Slide: <b>{stats.totalStorySlides}</b></span>
            </div>
          </div>

          {/* Status & Kelengkapan KPI */}
          <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-indigo-600" /> Status Pengisian
              </span>
              <span className="text-[10px] bg-indigo-200/80 px-2 py-0.5 rounded-full">
                {stats.totalReports} Laporan
              </span>
            </div>
            <div className="text-xl font-extrabold text-indigo-950">
              {stats.filledCount} <span className="text-xs font-normal text-indigo-700">/ {stats.totalReports} Terisi</span>
            </div>
            <div className="text-[11px] text-indigo-800 flex items-center justify-between font-medium">
              <span>Butuh Diisi: <b className="text-amber-700">{stats.pendingCount} laporan</b></span>
              <span>Kelengkapan: <b>{stats.totalReports > 0 ? Math.round((stats.filledCount / stats.totalReports) * 100) : 0}%</b></span>
            </div>
          </div>
        </div>
      </div>

      {/* Tab 2: REKAP SHOPEE VIDEO KHUSUS SESUAI GAMBAR */}
      {activeSubTab === 'shopee_recap' && (
        <ShopeeVideoRecap
          insightReports={insightReports}
          clients={clients}
          onOpenReportModal={onCreateNewReport}
        />
      )}

      {/* Tab 1: DAFTAR SEMUA LAPORAN INDIVIDUAL */}
      {activeSubTab === 'individual' && (
        <>
          {/* Filter Tabs, Date Range Picker & View Mode Toggle */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3.5">
            {/* Top Row: Platform Tabs & View Mode Switch */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Platform Tab Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  onClick={() => setSelectedPlatform('ALL')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                    selectedPlatform === 'ALL'
                      ? 'bg-slate-900 text-white shadow-md'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Semua Platform ({insightReports.length})
                </button>
                <button
                  onClick={() => setSelectedPlatform('SHOPEE_VIDEO')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                    selectedPlatform === 'SHOPEE_VIDEO'
                      ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" /> Shopee Video ({insightReports.filter(r => r.platformType === 'SHOPEE_VIDEO').length})
                </button>
                <button
                  onClick={() => setSelectedPlatform('TIKTOK')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                    selectedPlatform === 'TIKTOK'
                      ? 'bg-slate-900 text-white shadow-md'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300'
                  }`}
                >
                  <Video className="w-3.5 h-3.5 text-rose-500" /> TikTok ({insightReports.filter(r => r.platformType === 'TIKTOK').length})
                </button>
                <button
                  onClick={() => setSelectedPlatform('INSTAGRAM_STORY')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                    selectedPlatform === 'INSTAGRAM_STORY'
                      ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/30'
                      : 'bg-fuchsia-50 text-fuchsia-800 hover:bg-fuchsia-100 border border-fuchsia-200'
                  }`}
                >
                  <Instagram className="w-3.5 h-3.5" /> Instagram Story ({insightReports.filter(r => r.platformType === 'INSTAGRAM_STORY').length})
                </button>
              </div>

              {/* View Mode Toggle: Tabel Rincian vs Grid Kartu */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0 self-start lg:self-auto">
                <button
                  onClick={() => setViewMode('table')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                    viewMode === 'table'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Tampilkan dalam bentuk Tabel Rincian"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Tabel Rincian</span>
                </button>
                <button
                  onClick={() => setViewMode('grid')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                    viewMode === 'grid'
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Tampilkan dalam bentuk Kartu / Grid"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Grid Kartu</span>
                </button>
              </div>
            </div>

            {/* Second Row: Date Filter & Search / Status Filters */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-1 border-t border-slate-100">
              {/* Date Range Selector */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto scrollbar-none">
                  <button
                    onClick={() => setDateFilterType('ALL_TIME')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      dateFilterType === 'ALL_TIME'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua Waktu
                  </button>
                  <button
                    onClick={() => setDateFilterType('TODAY')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      dateFilterType === 'TODAY'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Hari Ini
                  </button>
                  <button
                    onClick={() => setDateFilterType('LAST_7_DAYS')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      dateFilterType === 'LAST_7_DAYS'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    7 Hari
                  </button>
                  <button
                    onClick={() => setDateFilterType('LAST_30_DAYS')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                      dateFilterType === 'LAST_30_DAYS'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    30 Hari
                  </button>
                  <button
                    onClick={() => setDateFilterType('CUSTOM')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 whitespace-nowrap ${
                      dateFilterType === 'CUSTOM'
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Rentang Kustom</span>
                  </button>
                </div>

                {/* Custom Date Pickers */}
                {dateFilterType === 'CUSTOM' && (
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
              </div>

              {/* Status, Client, and Search Filters */}
              <div className="flex items-center flex-wrap gap-2.5">
                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="PENDING">⚠️ Butuh Diisi (Pending)</option>
                  <option value="FILLED">✓ Sudah Terisi (Filled)</option>
                </select>

                {/* Client Filter */}
                <select
                  value={selectedClient}
                  onChange={(e) => setSelectedClient(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-indigo-500 font-medium max-w-44 truncate"
                >
                  <option value="ALL">Semua Klien</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>

                {/* Search Box */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Cari judul, klien, desainer..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 w-44 sm:w-52"
                  />
                </div>
              </div>
            </div>

            {/* Active Filter Info Banner */}
            <div className="px-3.5 py-2 bg-indigo-50/60 border border-indigo-100 rounded-xl flex items-center justify-between text-xs text-indigo-900 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
                <span className="font-semibold">Rentang Waktu:</span>
                <span className="font-bold bg-white px-2.5 py-0.5 rounded-md border border-indigo-200 text-indigo-700 shadow-2xs">
                  {dateRangeBounds.label}
                </span>
              </div>
              <span className="text-[11px] text-indigo-700 font-medium">
                Ditemukan <b>{filteredReports.length}</b> laporan insight (Halaman {currentPage} dari {Math.max(1, Math.ceil(filteredReports.length / pageSize))})
              </span>
            </div>
          </div>

          {/* Reports Display: Empty State */}
          {filteredReports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3 shadow-sm">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                <BarChart3 className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-800">Belum Ada Laporan Insight yang Sesuai</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Silakan sesuaikan filter pencarian atau rentang waktu di atas, atau klik tombol sinkronkan untuk menarik data dari hasil desain.
              </p>
              <div className="pt-2 flex justify-center gap-2">
                <button
                  onClick={handleSyncClick}
                  className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-xl border border-indigo-200 transition"
                >
                  Tarik Dari Hasil Desain
                </button>
              </div>
            </div>
          ) : viewMode === 'table' ? (
            /* TABEL RINCIAN (Detail Table View) */
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      <th className="py-3.5 px-3 text-center w-12">No.</th>
                      <th className="py-3.5 px-3 w-16 text-center">Preview</th>
                      <th className="py-3.5 px-4 min-w-52">Judul & Format Konten</th>
                      <th className="py-3.5 px-3">Platform</th>
                      <th className="py-3.5 px-3">Klien</th>
                      <th className="py-3.5 px-3 whitespace-nowrap">Tanggal Tayang</th>
                      <th className="py-3.5 px-3">Desainer</th>
                      <th className="py-3.5 px-3 text-center">Status Data</th>
                      <th className="py-3.5 px-4 min-w-64">Metrik Utama & Performa</th>
                      <th className="py-3.5 px-3 min-w-44">Catatan / Evaluasi</th>
                      <th className="py-3.5 px-3 text-center w-28">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedReports.map((report, idx) => {
                      const globalIndex = (currentPage - 1) * pageSize + idx + 1;
                      const hasStorySlides = report.storySlides && report.storySlides.length > 0;
                      const isStory = report.platformType === 'INSTAGRAM_STORY';
                      const isShopee = report.platformType === 'SHOPEE_VIDEO';
                      const isTiktok = report.platformType === 'TIKTOK';

                      return (
                        <tr
                          key={report.id}
                          className="hover:bg-slate-50/80 transition-colors group"
                        >
                          {/* No */}
                          <td className="py-3 px-3 text-center font-bold text-slate-500">
                            {globalIndex}
                          </td>

                          {/* Thumbnail Preview */}
                          <td className="py-3 px-3">
                            <div className="w-12 h-14 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 relative shrink-0 shadow-2xs mx-auto">
                              {report.previewUrl ? (
                                <img
                                  src={getDirectImageUrl(report.previewUrl)}
                                  alt="Preview"
                                  className="w-full h-full object-cover group-hover:scale-105 transition"
                                  onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = 'https://via.placeholder.com/80?text=Preview';
                                  }}
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-0.5 text-center">
                                  <Video className="w-4 h-4 opacity-50" />
                                </div>
                              )}
                              {isStory && hasStorySlides && (
                                <div className="absolute bottom-0.5 right-0.5 bg-fuchsia-900/90 text-white text-[8px] font-extrabold px-1 rounded">
                                  {report.storySlides!.length}S
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Judul & Format */}
                          <td className="py-3 px-4">
                            <div className="space-y-1">
                              <span className="font-bold text-slate-900 line-clamp-2 leading-snug">
                                {report.titleTopic}
                              </span>
                              {report.categoryOrFormat && (
                                <span className="inline-block text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium border border-slate-200">
                                  {report.categoryOrFormat}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Platform Badge */}
                          <td className="py-3 px-3">
                            {getPlatformBadge(report.platformType)}
                          </td>

                          {/* Klien */}
                          <td className="py-3 px-3">
                            <span className="font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 whitespace-nowrap">
                              {report.clientName}
                            </span>
                          </td>

                          {/* Tanggal Tayang */}
                          <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                            <div className="flex items-center gap-1 text-[11px] font-medium">
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{report.publishedDate ? formatIndonesianDateWIB(report.publishedDate, { includeDay: false }) : '-'}</span>
                            </div>
                          </td>

                          {/* Desainer */}
                          <td className="py-3 px-3 text-slate-700">
                            {report.designerName ? (
                              <span className="font-medium text-[11px] truncate block max-w-28" title={report.designerName}>
                                🎨 {report.designerName}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">-</span>
                            )}
                          </td>

                          {/* Status Data */}
                          <td className="py-3 px-3 text-center">
                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                              report.status === 'FILLED'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-100 text-amber-800 border border-amber-200 animate-pulse'
                            }`}>
                              {report.status === 'FILLED' ? '✓ Terisi' : '⚠️ Butuh Data'}
                            </span>
                          </td>

                          {/* Metrik Utama & Performa */}
                          <td className="py-3 px-4">
                            <div className="space-y-1.5">
                              {/* Platform Specific Highlight */}
                              {isShopee && (
                                <div className="flex items-center justify-between gap-2 p-1.5 bg-amber-50 rounded-lg border border-amber-200 text-[11px]">
                                  <span className="font-extrabold text-amber-950">
                                    GMV: {formatCurrencyIDR(report.shopeeGmv || 0)}
                                  </span>
                                  <span className="font-bold text-amber-800">
                                    {report.shopeeOrders || 0} order
                                  </span>
                                </div>
                              )}

                              {isTiktok && (
                                <div className="flex items-center justify-between gap-2 p-1.5 bg-slate-900 text-white rounded-lg text-[11px]">
                                  <span className="font-bold text-slate-200">
                                    Retention: {report.fullWatchRatePercent ? `${report.fullWatchRatePercent}%` : '0%'}
                                  </span>
                                  <span className="font-bold text-rose-300">
                                    {report.saves?.toLocaleString() || 0} saves
                                  </span>
                                </div>
                              )}

                              {isStory && (
                                <div className="flex items-center justify-between gap-2 p-1.5 bg-fuchsia-50 text-fuchsia-950 rounded-lg border border-fuchsia-200 text-[11px]">
                                  <span className="font-bold text-fuchsia-900">
                                    Balasan: {report.storyReplies || 0}
                                  </span>
                                  <span className="font-bold text-fuchsia-800">
                                    {report.storyLinkClicks || 0} klik link
                                  </span>
                                </div>
                              )}

                              {/* Traffic Counters */}
                              <div className="flex items-center gap-3 text-[10px] text-slate-500 font-medium">
                                <span title="Views">👁️ <b>{report.views?.toLocaleString() || 0}</b></span>
                                <span title="Likes">❤️ <b>{report.likes?.toLocaleString() || 0}</b></span>
                                <span title="Engagement Rate" className="text-indigo-600 font-bold">
                                  📊 {report.engagementRate ? `${report.engagementRate}%` : '0%'}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Catatan / Evaluasi */}
                          <td className="py-3 px-3 text-slate-600">
                            {report.notes ? (
                              <p className="text-[11px] italic line-clamp-2 max-w-48 bg-slate-50 p-1.5 rounded border border-slate-100" title={report.notes}>
                                "{report.notes}"
                              </p>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">-</span>
                            )}
                          </td>

                          {/* Aksi */}
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                onClick={() => onEditReport(report)}
                                className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg border border-indigo-200 transition"
                                title={report.status === 'FILLED' ? 'Ubah Data Insight' : 'Masukkan Data Insight'}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {report.fileLink && (
                                <a
                                  href={report.fileLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Buka File Master Desain"
                                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg border border-slate-200 transition"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}

                              {currentUserRole !== 'CLIENT' && (
                                <button
                                  onClick={() => {
                                    if (confirm(`Hapus laporan insight "${report.titleTopic}"?`)) {
                                      onDeleteReport(report.id);
                                    }
                                  }}
                                  title="Hapus Laporan"
                                  className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg border border-rose-200 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Bar */}
              <div className="p-4 border-t border-slate-200 bg-slate-50/50">
                <Pagination
                  currentPage={currentPage}
                  totalItems={filteredReports.length}
                  pageSize={pageSize}
                  onPageChange={setCurrentPage}
                  itemLabel="laporan insight"
                />
              </div>
            </div>
          ) : (
            /* GRID KARTU (Card Grid View) */
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {paginatedReports.map((report) => {
                  const hasStorySlides = report.storySlides && report.storySlides.length > 0;
                  const isStory = report.platformType === 'INSTAGRAM_STORY';
                  const isShopee = report.platformType === 'SHOPEE_VIDEO';
                  const isTiktok = report.platformType === 'TIKTOK';

                  return (
                    <div
                      key={report.id}
                      className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition overflow-hidden flex flex-col group"
                    >
                      {/* Card Top / Thumbnail Header */}
                      <div className="p-4 pb-3 flex items-start gap-3.5 border-b border-slate-100 bg-slate-50/50">
                        {/* Design Deliverable Thumbnail */}
                        <div className="w-20 h-24 bg-slate-200 rounded-xl overflow-hidden shrink-0 border border-slate-300 relative shadow-sm">
                          {report.previewUrl ? (
                            <img
                              src={getDirectImageUrl(report.previewUrl)}
                              alt="Hasil Desain"
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = 'https://via.placeholder.com/120?text=Preview';
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-1 text-center">
                              <Video className="w-5 h-5 mb-1 opacity-50" />
                              <span className="text-[9px] font-bold">No Preview</span>
                            </div>
                          )}

                          {isStory && hasStorySlides && (
                            <div className="absolute bottom-1 right-1 bg-fuchsia-900/90 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded shadow">
                              {report.storySlides!.length} Slide
                            </div>
                          )}
                        </div>

                        {/* Title & Platform Header */}
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            {getPlatformBadge(report.platformType)}
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              report.status === 'FILLED'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-100 text-amber-800 border border-amber-200'
                            }`}>
                              {report.status === 'FILLED' ? '✓ Terisi' : '⚠️ Butuh Data'}
                            </span>
                          </div>

                          <h3 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">
                            {report.titleTopic}
                          </h3>

                          <div className="text-[11px] text-slate-500 truncate">
                            Klien: <b className="text-slate-700">{report.clientName}</b>
                          </div>

                          <div className="flex items-center gap-2 text-[10px] text-slate-400 pt-0.5">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" /> {report.publishedDate ? formatIndonesianDateWIB(report.publishedDate, { includeDay: false }) : 'Tanggal Tayang'}
                            </span>
                            {report.designerName && (
                              <span className="truncate">🎨 {report.designerName}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Multi-Slide Instagram Story Mini Thumbnails */}
                      {isStory && hasStorySlides && (
                        <div className="px-4 py-2 bg-fuchsia-50/40 border-b border-fuchsia-100 flex items-center gap-1.5 overflow-x-auto">
                          <span className="text-[10px] font-bold text-fuchsia-900 whitespace-nowrap shrink-0">
                            Slide Harian ({report.storySlides!.length}):
                          </span>
                          <div className="flex items-center gap-1">
                            {report.storySlides!.map((slide, sIdx) => (
                              <div
                                key={sIdx}
                                title={slide.title || `Slide ${slide.slideNumber}`}
                                className="w-7 h-9 rounded bg-white border border-fuchsia-200 overflow-hidden shrink-0 shadow-xs"
                              >
                                {slide.url ? (
                                  <img
                                    src={getDirectImageUrl(slide.url)}
                                    alt={`S${slide.slideNumber}`}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-[8px] font-bold text-fuchsia-400">
                                    {slide.slideNumber}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Key Metrics Display */}
                      <div className="p-4 space-y-3 flex-1">
                        {/* Platform-specific primary highlight */}
                        {isShopee && (
                          <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between">
                            <div>
                              <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">Omset Penjualan (GMV)</div>
                              <div className="text-sm font-extrabold text-amber-950">
                                {formatCurrencyIDR(report.shopeeGmv || 0)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-medium text-amber-700">Pesanan / Orders</div>
                              <div className="text-xs font-bold text-amber-900">{report.shopeeOrders || 0} order</div>
                            </div>
                          </div>
                        )}

                        {isTiktok && (
                          <div className="p-2.5 bg-slate-900 text-white rounded-xl flex items-center justify-between">
                            <div>
                              <div className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Retention Tuntas</div>
                              <div className="text-sm font-extrabold text-white">
                                {report.fullWatchRatePercent ? `${report.fullWatchRatePercent}%` : '0%'}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-medium text-slate-400">Bookmark / Saves</div>
                              <div className="text-xs font-bold text-rose-400">{report.saves?.toLocaleString() || 0}</div>
                            </div>
                          </div>
                        )}

                        {isStory && (
                          <div className="p-2.5 bg-fuchsia-50/70 border border-fuchsia-200 rounded-xl flex items-center justify-between">
                            <div>
                              <div className="text-[10px] font-bold text-fuchsia-800 uppercase tracking-wider">Total Balasan DM</div>
                              <div className="text-sm font-extrabold text-fuchsia-950">
                                {report.storyReplies || 0} balasan
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-medium text-fuchsia-700">Stiker Link Clicks</div>
                              <div className="text-xs font-bold text-fuchsia-900">{report.storyLinkClicks || 0} klik</div>
                            </div>
                          </div>
                        )}

                        {/* Standard Traffic Counters */}
                        <div className="grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                            <div className="text-[10px] text-slate-400 font-medium">Views</div>
                            <div className="font-bold text-slate-800 truncate">{report.views?.toLocaleString() || 0}</div>
                          </div>
                          <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                            <div className="text-[10px] text-slate-400 font-medium">Likes</div>
                            <div className="font-bold text-slate-800 truncate">{report.likes?.toLocaleString() || 0}</div>
                          </div>
                          <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                            <div className="text-[10px] text-slate-400 font-medium">Engagement</div>
                            <div className="font-bold text-indigo-600 truncate">{report.engagementRate ? `${report.engagementRate}%` : '0%'}</div>
                          </div>
                        </div>

                        {/* Evaluasi Notes if filled */}
                        {report.notes && (
                          <p className="text-[11px] text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100 line-clamp-2 italic">
                            "{report.notes}"
                          </p>
                        )}
                      </div>

                      {/* Action Footer */}
                      <div className="p-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {report.fileLink && (
                            <a
                              href={report.fileLink}
                              target="_blank"
                              rel="noreferrer"
                              title="Buka File Master Desain"
                              className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-white rounded-lg transition"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {currentUserRole !== 'CLIENT' && (
                            <button
                              onClick={() => {
                                if (confirm(`Hapus laporan insight "${report.titleTopic}"?`)) {
                                  onDeleteReport(report.id);
                                }
                              }}
                              title="Hapus Laporan"
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-white rounded-lg transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <button
                          onClick={() => onEditReport(report)}
                          className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {report.status === 'FILLED' ? 'Ubah Data Insight' : 'Masukkan Data Insight'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination Bar for Grid */}
              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <Pagination
                  currentPage={currentPage}
                  totalItems={filteredReports.length}
                  pageSize={pageSize}
                  onPageChange={setCurrentPage}
                  itemLabel="laporan insight"
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
