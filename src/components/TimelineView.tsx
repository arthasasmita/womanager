import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  WorkOrder, 
  UserRole, 
  UserAccount, 
  PriorityLevel, 
  WorkOrderStatus 
} from '../types';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  Filter, 
  Layers, 
  User, 
  Building2, 
  Search, 
  Sparkles, 
  Eye, 
  ExternalLink, 
  Zap, 
  Flame, 
  ArrowRight,
  Maximize2,
  CalendarDays,
  SlidersHorizontal,
  Link as LinkIcon
} from 'lucide-react';
import { formatDateIndonesian, getPriorityBadge, getStatusBadge } from '../lib/formatters';

interface TimelineViewProps {
  workOrders: WorkOrder[];
  currentRole: UserRole;
  currentUser: UserAccount | null;
  usersList?: UserAccount[];
  onOpenDetails: (wo: WorkOrder) => void;
  onOpenApprovalModal?: (wo: WorkOrder) => void;
  onOpenSubmitDesignModal?: (wo: WorkOrder) => void;
  onClaimSingleQueue?: (wo: WorkOrder) => void;
}

type GroupByOption = 'DESIGNER' | 'CLIENT' | 'CATEGORY' | 'STATUS' | 'NONE';
type ZoomLevel = 'DAY' | 'WEEK' | 'MONTH';

export const TimelineView: React.FC<TimelineViewProps> = ({
  workOrders,
  currentRole,
  currentUser,
  usersList = [],
  onOpenDetails,
  onOpenApprovalModal,
  onOpenSubmitDesignModal,
  onClaimSingleQueue
}) => {
  // State
  const [groupBy, setGroupBy] = useState<GroupByOption>('DESIGNER');
  const [zoomLevel, setZoomLevel] = useState<ZoomLevel>('DAY');
  const [rangeDays, setRangeDays] = useState<number>(30); // default 30 days window
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [hoveredWoId, setHoveredWoId] = useState<string | null>(null);

  // Timeline base anchor date (defaults to 3 days ago to show recent context and forward looking schedule)
  const [startDate, setStartDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 3);
    d.setHours(0, 0, 0, 0);
    return d;
  });

  const timelineContainerRef = useRef<HTMLDivElement>(null);

  // Calculate timeline end date
  const endDate = useMemo(() => {
    const end = new Date(startDate);
    end.setDate(end.getDate() + rangeDays);
    end.setHours(23, 59, 59, 999);
    return end;
  }, [startDate, rangeDays]);

  // Navigate timeline window
  const handlePrevWindow = () => {
    const shift = zoomLevel === 'DAY' ? 7 : zoomLevel === 'WEEK' ? 14 : 30;
    setStartDate(prev => {
      const d = new Date(prev);
      d.setDate(d.getDate() - shift);
      return d;
    });
  };

  const handleNextWindow = () => {
    const shift = zoomLevel === 'DAY' ? 7 : zoomLevel === 'WEEK' ? 14 : 30;
    setStartDate(prev => {
      const d = new Date(prev);
      d.setDate(d.getDate() + shift);
      return d;
    });
  };

  const handleJumpToToday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 3);
    d.setHours(0, 0, 0, 0);
    setStartDate(d);
  };

  // Generate array of days for timeline header
  const timelineDays = useMemo(() => {
    const days: { date: Date; dateStr: string; dayNum: number; dayName: string; isToday: boolean; isWeekend: boolean }[] = [];
    const todayStr = new Date().toISOString().split('T')[0];
    const curr = new Date(startDate);

    for (let i = 0; i < rangeDays; i++) {
      const dateCopy = new Date(curr);
      const isoStr = dateCopy.toISOString().split('T')[0];
      const dayOfWeek = dateCopy.getDay();
      days.push({
        date: dateCopy,
        dateStr: isoStr,
        dayNum: dateCopy.getDate(),
        dayName: dateCopy.toLocaleDateString('id-ID', { weekday: 'narrow' }),
        isToday: isoStr === todayStr,
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6
      });
      curr.setDate(curr.getDate() + 1);
    }
    return days;
  }, [startDate, rangeDays]);

  // Filter work orders
  const filteredWorkOrders = useMemo(() => {
    return workOrders.filter(wo => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        wo.projectName.toLowerCase().includes(q) ||
        wo.clientName.toLowerCase().includes(q) ||
        wo.id.toLowerCase().includes(q) ||
        (wo.designerName && wo.designerName.toLowerCase().includes(q)) ||
        wo.category.toLowerCase().includes(q);

      const matchesStatus = statusFilter === 'ALL' || wo.status === statusFilter;
      const matchesPriority = priorityFilter === 'ALL' || wo.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [workOrders, searchQuery, statusFilter, priorityFilter]);

  // Metrics for the top bar
  const metrics = useMemo(() => {
    const now = new Date();
    const todayIso = now.toISOString().split('T')[0];
    let overdueCount = 0;
    let dueSoonCount = 0;
    let inProgressCount = 0;
    let approvedCount = 0;

    filteredWorkOrders.forEach(wo => {
      if (wo.status === 'APPROVED') {
        approvedCount++;
      } else {
        if (wo.status === 'IN_PROGRESS') inProgressCount++;
        if (wo.targetDeadline) {
          const deadline = new Date(wo.targetDeadline);
          const diffDays = (deadline.getTime() - now.getTime()) / (1000 * 3600 * 24);
          if (diffDays < 0) {
            overdueCount++;
          } else if (diffDays <= 2) {
            dueSoonCount++;
          }
        }
      }
    });

    return {
      total: filteredWorkOrders.length,
      overdueCount,
      dueSoonCount,
      inProgressCount,
      approvedCount
    };
  }, [filteredWorkOrders]);

  // Group work orders into rows / swimlanes
  const groupedSections = useMemo(() => {
    const groups: { [key: string]: { id: string; title: string; subtitle?: string; avatar?: string; items: WorkOrder[] } } = {};

    if (groupBy === 'NONE') {
      return [{
        id: 'all',
        title: 'Semua Work Order',
        subtitle: `${filteredWorkOrders.length} Proyek`,
        items: filteredWorkOrders
      }];
    }

    if (groupBy === 'DESIGNER') {
      // Gather all distinct designers and unassigned queue
      const unassigned: WorkOrder[] = [];
      filteredWorkOrders.forEach(wo => {
        const designer = wo.designerName?.trim() || 'Belum Diambil (Antrian)';
        if (!wo.designerName) {
          unassigned.push(wo);
        } else {
          if (!groups[designer]) {
            const userAcc = usersList.find(u => u.name.toLowerCase() === designer.toLowerCase());
            groups[designer] = {
              id: designer,
              title: designer,
              subtitle: userAcc?.title || 'Desainer Grafis',
              avatar: designer.slice(0, 2).toUpperCase(),
              items: []
            };
          }
          groups[designer].items.push(wo);
        }
      });

      const result = Object.values(groups).sort((a, b) => a.title.localeCompare(b.title));
      if (unassigned.length > 0) {
        result.unshift({
          id: 'unassigned',
          title: '📥 Antrian Terbuka (Belum Ada Desainer)',
          subtitle: `${unassigned.length} Work Order menunggu klaim`,
          avatar: '⚡',
          items: unassigned
        });
      }
      return result;
    }

    if (groupBy === 'CLIENT') {
      filteredWorkOrders.forEach(wo => {
        const client = wo.clientName?.trim() || 'Klien Umum';
        if (!groups[client]) {
          groups[client] = {
            id: client,
            title: client,
            subtitle: 'Klien',
            avatar: client.slice(0, 2).toUpperCase(),
            items: []
          };
        }
        groups[client].items.push(wo);
      });
      return Object.values(groups).sort((a, b) => a.title.localeCompare(b.title));
    }

    if (groupBy === 'CATEGORY') {
      filteredWorkOrders.forEach(wo => {
        const cat = wo.category || 'Lainnya';
        if (!groups[cat]) {
          groups[cat] = {
            id: cat,
            title: cat,
            subtitle: 'Kategori Desain',
            items: []
          };
        }
        groups[cat].items.push(wo);
      });
      return Object.values(groups).sort((a, b) => a.title.localeCompare(b.title));
    }

    if (groupBy === 'STATUS') {
      const statusTitles: Record<WorkOrderStatus, string> = {
        QUEUE: '📥 Antrian (QUEUE)',
        IN_PROGRESS: '⚙️ Dalam Pengerjaan (IN_PROGRESS)',
        IN_REVIEW: '🔍 Menunggu Review (IN_REVIEW)',
        REVISION: '🔄 Permintaan Revisi (REVISION)',
        APPROVED: '✅ Disetujui / Selesai (APPROVED)'
      };
      
      const order: WorkOrderStatus[] = ['QUEUE', 'IN_PROGRESS', 'IN_REVIEW', 'REVISION', 'APPROVED'];
      order.forEach(st => {
        const items = filteredWorkOrders.filter(w => w.status === st);
        if (items.length > 0) {
          groups[st] = {
            id: st,
            title: statusTitles[st],
            subtitle: `${items.length} Order`,
            items
          };
        }
      });
      return Object.values(groups);
    }

    return [];
  }, [filteredWorkOrders, groupBy, usersList]);

  // Helper to compute horizontal positioning (% of timeline width)
  const calculateBarPosition = (wo: WorkOrder) => {
    const timelineStart = startDate.getTime();
    const timelineEnd = endDate.getTime();
    const totalDuration = timelineEnd - timelineStart;

    // Start time: if startedAt exists, use that; else createdAt; fallback to startDate
    let itemStart = wo.startedAt ? new Date(wo.startedAt).getTime() : new Date(wo.createdAt).getTime();
    if (isNaN(itemStart)) itemStart = timelineStart;

    // End time: targetDeadline or completedAt
    let itemEnd = wo.targetDeadline ? new Date(wo.targetDeadline).getTime() : itemStart + (2 * 24 * 3600 * 1000);
    if (isNaN(itemEnd)) itemEnd = itemStart + (2 * 24 * 3600 * 1000);

    // Make sure bar has at least 1 day width
    if (itemEnd - itemStart < 24 * 3600 * 1000) {
      itemEnd = itemStart + (24 * 3600 * 1000);
    }

    // Clamp or calculate percentage
    const leftPercent = Math.max(0, Math.min(100, ((itemStart - timelineStart) / totalDuration) * 100));
    const rightPercent = Math.max(0, Math.min(100, ((itemEnd - timelineStart) / totalDuration) * 100));
    const widthPercent = Math.max(1.5, rightPercent - leftPercent);

    const isBeforeWindow = itemEnd < timelineStart;
    const isAfterWindow = itemStart > timelineEnd;

    return {
      leftPercent,
      widthPercent,
      isVisible: !(isBeforeWindow || isAfterWindow),
      itemStart: new Date(itemStart),
      itemEnd: new Date(itemEnd)
    };
  };

  // Helper to check if task is blocked by unfinished dependencies
  const checkIsBlocked = (wo: WorkOrder) => {
    if (!wo.dependencies || wo.dependencies.length === 0) return false;
    return wo.dependencies.some(depId => {
      const prereq = workOrders.find(w => w.id === depId);
      return prereq && prereq.status !== 'APPROVED';
    });
  };

  // Color styles based on status
  const getStatusBarColors = (wo: WorkOrder) => {
    const isBlocked = checkIsBlocked(wo);
    if (isBlocked && wo.status !== 'APPROVED') {
      return {
        bg: 'bg-amber-600/90 hover:bg-amber-600',
        border: 'border-amber-400',
        text: 'text-white',
        progressBg: 'bg-amber-400/40'
      };
    }

    switch (wo.status) {
      case 'APPROVED':
        return {
          bg: 'bg-emerald-600 hover:bg-emerald-500',
          border: 'border-emerald-400',
          text: 'text-white',
          progressBg: 'bg-emerald-400/40'
        };
      case 'REVISION':
        return {
          bg: 'bg-rose-600 hover:bg-rose-500',
          border: 'border-rose-400',
          text: 'text-white',
          progressBg: 'bg-rose-400/40'
        };
      case 'IN_REVIEW':
        return {
          bg: 'bg-indigo-600 hover:bg-indigo-500',
          border: 'border-indigo-400',
          text: 'text-white',
          progressBg: 'bg-indigo-400/40'
        };
      case 'IN_PROGRESS':
        return {
          bg: 'bg-blue-600 hover:bg-blue-500',
          border: 'border-blue-400',
          text: 'text-white',
          progressBg: 'bg-blue-400/40'
        };
      case 'QUEUE':
      default:
        return {
          bg: 'bg-slate-600 hover:bg-slate-500',
          border: 'border-slate-400',
          text: 'text-white',
          progressBg: 'bg-slate-400/40'
        };
    }
  };

  // Position of today marker
  const todayPositionPercent = useMemo(() => {
    const now = new Date().getTime();
    const timelineStart = startDate.getTime();
    const timelineEnd = endDate.getTime();
    if (now < timelineStart || now > timelineEnd) return null;
    return ((now - timelineStart) / (timelineEnd - timelineStart)) * 100;
  }, [startDate, endDate]);

  return (
    <div className="space-y-4 text-xs animate-in fade-in duration-200">
      {/* Top Banner KPI Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Total Terjadwal</span>
            <span className="text-xl font-bold text-slate-900">{metrics.total} WO</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 font-bold">
            <CalendarDays className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-blue-500">
          <div>
            <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider block">Pengerjaan Aktif</span>
            <span className="text-xl font-bold text-blue-700">{metrics.inProgressCount}</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-amber-500">
          <div>
            <span className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider block">Mendesak (&le; 2 Hari)</span>
            <span className="text-xl font-bold text-amber-700">{metrics.dueSoonCount}</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
            <Zap className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-rose-500">
          <div>
            <span className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider block">Lewat Deadline</span>
            <span className="text-xl font-bold text-rose-700">{metrics.overdueCount}</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
            <Flame className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-emerald-500">
          <div>
            <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider block">Selesai (Approved)</span>
            <span className="text-xl font-bold text-emerald-700">{metrics.approvedCount}</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Controls & Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Navigation and Date window */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                onClick={handlePrevWindow}
                className="p-1.5 hover:bg-white rounded-md text-slate-700 transition shadow-2xs"
                title="Mundur Timeline"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleJumpToToday}
                className="px-2.5 py-1 text-[11px] font-bold text-blue-600 hover:bg-white rounded-md transition shadow-2xs"
              >
                Hari Ini
              </button>
              <button
                onClick={handleNextWindow}
                className="p-1.5 hover:bg-white rounded-md text-slate-700 transition shadow-2xs"
                title="Maju Timeline"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Date Window Indicator */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-900 border border-blue-200 rounded-lg text-xs font-semibold">
              <CalendarIcon className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {startDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} &mdash;{' '}
                {endDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>

            {/* Range Presets */}
            <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200 text-[11px]">
              {[
                { label: '14 Hari', val: 14 },
                { label: '30 Hari', val: 30 },
                { label: '60 Hari', val: 60 }
              ].map(preset => (
                <button
                  key={preset.val}
                  onClick={() => setRangeDays(preset.val)}
                  className={`px-2 py-1 rounded font-medium transition ${
                    rangeDays === preset.val
                      ? 'bg-blue-600 text-white font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grouping Selector & Zoom */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <span>Kelompokkan:</span>
            </div>
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as GroupByOption)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-700 outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="DESIGNER">👤 Per Desainer (Swimlane Tim)</option>
              <option value="CLIENT">🏢 Per Klien (Brand)</option>
              <option value="CATEGORY">🎨 Per Kategori Desain</option>
              <option value="STATUS">📊 Per Status Pipeline</option>
              <option value="NONE">📄 Semua Order (Flat Gantt)</option>
            </select>
          </div>
        </div>

        {/* Second row: Search & Quick Filters */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari WO di Timeline..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none"
            >
              <option value="ALL">Semua Status</option>
              <option value="QUEUE">Antrian (Queue)</option>
              <option value="IN_PROGRESS">Dalam Pengerjaan</option>
              <option value="IN_REVIEW">Menunggu Approval</option>
              <option value="REVISION">Perlu Revisi</option>
              <option value="APPROVED">Disetujui (Approved)</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none"
            >
              <option value="ALL">Semua Prioritas</option>
              <option value="URGENT">URGENT 🔥</option>
              <option value="HIGH">Tinggi (High)</option>
              <option value="MEDIUM">Sedang (Medium)</option>
              <option value="LOW">Rendah (Low)</option>
            </select>

            {(searchQuery || statusFilter !== 'ALL' || priorityFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                  setPriorityFilter('ALL');
                }}
                className="text-xs text-rose-600 hover:underline font-semibold whitespace-nowrap px-1.5"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Gantt / Timeline Matrix Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto" ref={timelineContainerRef}>
          <div className="min-w-[1000px]">
            {/* Timeline Header Row (Days & Dates) */}
            <div className="flex border-b border-slate-200 bg-slate-50 sticky top-0 z-20">
              {/* Left Group Column Header */}
              <div className="w-64 sm:w-72 shrink-0 p-3 font-bold text-slate-700 uppercase tracking-wider text-[11px] border-r border-slate-200 flex items-center justify-between">
                <span>{groupBy === 'DESIGNER' ? 'Desainer & Tugas' : groupBy === 'CLIENT' ? 'Klien & Brand' : 'Kategori / Jalur'}</span>
                <span className="text-[10px] font-normal text-slate-400">{groupedSections.length} Grup</span>
              </div>

              {/* Day Grid Header */}
              <div className="flex-1 flex relative">
                {timelineDays.map((day, idx) => (
                  <div
                    key={day.dateStr}
                    className={`flex-1 min-w-[28px] text-center py-2 border-r border-slate-200/70 select-none ${
                      day.isToday
                        ? 'bg-blue-100/90 text-blue-900 font-bold ring-1 ring-blue-400 ring-inset'
                        : day.isWeekend
                        ? 'bg-slate-100/70 text-slate-400'
                        : 'text-slate-600'
                    }`}
                  >
                    <div className="text-[10px] font-medium leading-none">{day.dayName}</div>
                    <div className={`text-xs mt-0.5 ${day.isToday ? 'font-black text-blue-700' : 'font-semibold'}`}>
                      {day.dayNum}
                    </div>
                  </div>
                ))}

                {/* Today Red Vertical Marker on Header */}
                {todayPositionPercent !== null && (
                  <div 
                    className="absolute top-0 bottom-0 w-0.5 bg-rose-500 z-30 pointer-events-none"
                    style={{ left: `${todayPositionPercent}%` }}
                  >
                    <div className="absolute -top-1 -translate-x-1/2 bg-rose-500 text-white text-[8px] font-black px-1 rounded-sm uppercase tracking-tighter shadow-xs">
                      Hari Ini
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Timeline Swimlane Rows */}
            {groupedSections.length === 0 ? (
              <div className="p-12 text-center text-slate-500">
                <CalendarIcon className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <p className="font-semibold text-slate-700 text-sm">Tidak ada Work Order yang cocok dengan filter timeline.</p>
                <p className="text-xs text-slate-400 mt-1">Coba sesuaikan tanggal rentang waktu atau reset filter pencarian.</p>
              </div>
            ) : (
              groupedSections.map((section) => (
                <div key={section.id} className="border-b border-slate-200 last:border-b-0">
                  {/* Section Title Header Bar */}
                  <div className="bg-slate-100/80 px-4 py-2 flex items-center justify-between border-b border-slate-200/60">
                    <div className="flex items-center gap-2">
                      {section.avatar ? (
                        <div className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center font-bold text-[10px]">
                          {section.avatar}
                        </div>
                      ) : (
                        <Building2 className="w-4 h-4 text-slate-500" />
                      )}
                      <div>
                        <span className="font-bold text-slate-800 text-xs">{section.title}</span>
                        {section.subtitle && (
                          <span className="text-[10px] text-slate-500 ml-2 font-normal">({section.subtitle})</span>
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                      {section.items.length} Order
                    </span>
                  </div>

                  {/* Work Order Rows inside this section */}
                  <div className="divide-y divide-slate-100">
                    {section.items.map((wo) => {
                      const pos = calculateBarPosition(wo);
                      const colors = getStatusBarColors(wo);
                      const isHovered = hoveredWoId === wo.id;
                      const isBlocked = checkIsBlocked(wo);

                      return (
                        <div
                          key={wo.id}
                          className={`flex items-center transition-colors group ${
                            isHovered ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                          }`}
                          onMouseEnter={() => setHoveredWoId(wo.id)}
                          onMouseLeave={() => setHoveredWoId(null)}
                        >
                          {/* Left Column: Work Order Info */}
                          <div className="w-64 sm:w-72 shrink-0 p-2.5 border-r border-slate-200 flex flex-col justify-center">
                            <div className="flex items-center justify-between gap-1 mb-0.5">
                              <span className="font-mono font-bold text-[11px] text-blue-600 truncate">{wo.id}</span>
                              <div className="flex items-center gap-1">
                                {wo.priority === 'URGENT' && (
                                  <span className="bg-rose-100 text-rose-700 text-[9px] font-black px-1.5 py-0.2 rounded border border-rose-200 animate-pulse">
                                    URGENT
                                  </span>
                                )}
                                {wo.priority === 'HIGH' && (
                                  <span className="bg-amber-100 text-amber-800 text-[9px] font-bold px-1.5 py-0.2 rounded border border-amber-200">
                                    HIGH
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="font-semibold text-slate-800 text-xs truncate" title={wo.projectName}>
                              {wo.projectName}
                            </div>

                            <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                              <span className="truncate max-w-[120px] font-medium text-slate-600">{wo.clientName}</span>
                              <span className="font-mono">DL: {new Date(wo.targetDeadline).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</span>
                            </div>
                          </div>

                          {/* Right Column: Timeline Bar Canvas Area */}
                          <div className="flex-1 h-14 relative flex items-center px-1">
                            {/* Background Day Column Grid Dividers */}
                            <div className="absolute inset-0 flex pointer-events-none">
                              {timelineDays.map((day) => (
                                <div
                                  key={day.dateStr}
                                  className={`flex-1 border-r border-slate-100 ${
                                    day.isWeekend ? 'bg-slate-50/50' : ''
                                  }`}
                                />
                              ))}
                            </div>

                            {/* Today Red Line Marker in row */}
                            {todayPositionPercent !== null && (
                              <div 
                                className="absolute top-0 bottom-0 w-0.5 bg-rose-500/80 z-10 pointer-events-none"
                                style={{ left: `${todayPositionPercent}%` }}
                              />
                            )}

                            {/* The Interactive Work Order Timeline Bar */}
                            {pos.isVisible ? (
                              <div
                                onClick={() => onOpenDetails(wo)}
                                className={`absolute h-8 rounded-lg shadow-xs border cursor-pointer transition-all duration-150 flex items-center px-2 z-10 overflow-hidden select-none ${
                                  colors.bg
                                } ${colors.border} ${isHovered ? 'ring-2 ring-blue-500 shadow-md scale-y-105' : ''}`}
                                style={{
                                  left: `${pos.leftPercent}%`,
                                  width: `${pos.widthPercent}%`,
                                  minWidth: '42px'
                                }}
                                title={`${wo.id} - ${wo.projectName} (${wo.status})`}
                              >
                                {/* Progress Stripe Fill inside Bar */}
                                <div
                                  className={`absolute left-0 top-0 bottom-0 pointer-events-none ${colors.progressBg}`}
                                  style={{ width: `${wo.progressPercent || 0}%` }}
                                />

                                {/* Bar Inner Content */}
                                <div className="relative z-10 flex items-center justify-between w-full min-w-0 text-[11px] font-semibold text-white truncate">
                                  <div className="flex items-center gap-1.5 truncate">
                                    {isBlocked && (
                                      <span className="shrink-0 text-amber-200" title="Terhalang oleh dependensi">
                                        ⚠️
                                      </span>
                                    )}
                                    {wo.dependencies && wo.dependencies.length > 0 && !isBlocked && (
                                      <span className="shrink-0 text-blue-200" title={`${wo.dependencies.length} Prasyarat Terhubung`}>
                                        🔗
                                      </span>
                                    )}
                                    <span className="truncate">{wo.projectName}</span>
                                  </div>

                                  <div className="flex items-center gap-1 text-[10px] font-bold shrink-0 ml-1.5 opacity-90">
                                    <span>{wo.progressPercent || 0}%</span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="text-[10px] text-slate-400 italic px-2">
                                (Jadwal berada di luar rentang tanggal tampilan)
                              </div>
                            )}

                            {/* Quick Hover Action Button */}
                            <div className="absolute right-2 opacity-0 group-hover:opacity-100 transition-opacity z-20 flex items-center gap-1 bg-white/95 p-1 rounded-lg border border-slate-200 shadow-sm">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenDetails(wo);
                                }}
                                className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded text-[10px] flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Detail</span>
                              </button>

                              {wo.status === 'QUEUE' && onClaimSingleQueue && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onClaimSingleQueue(wo);
                                  }}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[10px]"
                                >
                                  Klaim
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Timeline Legend Bar */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Legenda Status:</span>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-slate-600" />
              <span>Antrian (Queue)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-blue-600" />
              <span>Pengerjaan (In Progress)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-indigo-600" />
              <span>Review (In Review)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-rose-600" />
              <span>Revisi (Revision)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-600" />
              <span>Selesai (Approved)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-600" />
              <span>⚠️ Terhalang Prasyarat</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-slate-500">
            <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            <span className="font-semibold text-rose-600">Garis Merah: Posisi Hari Ini</span>
          </div>
        </div>
      </div>
    </div>
  );
};
