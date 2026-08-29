import React, { useState, useMemo } from 'react';
import { 
  WorkOrder, 
  UserRole, 
  UserAccount, 
  WorkOrderStatus 
} from '../types';
import { 
  Users, 
  BarChart3, 
  AlertCircle, 
  CheckCircle2, 
  Clock, 
  Zap, 
  Flame, 
  Layers, 
  ShieldAlert, 
  Search, 
  TrendingUp, 
  UserCheck, 
  ArrowRight, 
  Sparkles,
  RefreshCw,
  FolderOpen,
  PieChart as PieChartIcon,
  HelpCircle,
  ExternalLink,
  Plus
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { getPriorityBadge, getStatusBadge } from '../lib/formatters';

interface DesignerWorkloadChartProps {
  workOrders: WorkOrder[];
  usersList: UserAccount[];
  currentRole: UserRole;
  currentUser: UserAccount | null;
  onOpenDetails: (wo: WorkOrder) => void;
  onClaimSingleQueue?: (wo: WorkOrder) => void;
  onReassignWorkOrder?: (wo: WorkOrder) => void;
}

const MAX_OPTIMAL_TASKS = 3;
const MAX_HEAVY_TASKS = 5;

export const DesignerWorkloadChart: React.FC<DesignerWorkloadChartProps> = ({
  workOrders,
  usersList,
  currentRole,
  currentUser,
  onOpenDetails,
  onClaimSingleQueue,
  onReassignWorkOrder
}) => {
  const [selectedDesigner, setSelectedDesigner] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [capacityThreshold, setCapacityThreshold] = useState<number>(5); // max capacity per designer

  // Extract all distinct designers from usersList (role === 'DESIGNER') or active in work orders
  const designerStats = useMemo(() => {
    // Designer map
    const map: { [name: string]: {
      name: string;
      title: string;
      email: string;
      avatar: string;
      inProgressCount: number;
      inReviewCount: number;
      revisionCount: number;
      completedCount: number;
      urgentHighCount: number;
      totalActive: number;
      categories: { [cat: string]: number };
      activeOrders: WorkOrder[];
    } } = {};

    // First populate from registered designer users
    const registeredDesigners = usersList.filter(u => u.role === 'DESIGNER');
    registeredDesigners.forEach(u => {
      map[u.name] = {
        name: u.name,
        title: u.title || 'Desainer Grafis',
        email: u.email || '',
        avatar: u.avatar || u.name.slice(0, 2).toUpperCase(),
        inProgressCount: 0,
        inReviewCount: 0,
        revisionCount: 0,
        completedCount: 0,
        urgentHighCount: 0,
        totalActive: 0,
        categories: {},
        activeOrders: []
      };
    });

    // Also include any designer name mentioned in work orders
    workOrders.forEach(wo => {
      if (wo.designerName && !map[wo.designerName]) {
        map[wo.designerName] = {
          name: wo.designerName,
          title: 'Desainer Tim',
          email: '',
          avatar: wo.designerName.slice(0, 2).toUpperCase(),
          inProgressCount: 0,
          inReviewCount: 0,
          revisionCount: 0,
          completedCount: 0,
          urgentHighCount: 0,
          totalActive: 0,
          categories: {},
          activeOrders: []
        };
      }
    });

    // Count work orders per designer
    workOrders.forEach(wo => {
      if (wo.designerName && map[wo.designerName]) {
        const stats = map[wo.designerName];
        const isUrgent = wo.priority === 'URGENT' || wo.priority === 'HIGH';

        if (wo.status === 'IN_PROGRESS') {
          stats.inProgressCount++;
          stats.totalActive++;
          stats.activeOrders.push(wo);
          if (isUrgent) stats.urgentHighCount++;
        } else if (wo.status === 'IN_REVIEW') {
          stats.inReviewCount++;
          stats.totalActive++;
          stats.activeOrders.push(wo);
          if (isUrgent) stats.urgentHighCount++;
        } else if (wo.status === 'REVISION') {
          stats.revisionCount++;
          stats.totalActive++;
          stats.activeOrders.push(wo);
          if (isUrgent) stats.urgentHighCount++;
        } else if (wo.status === 'APPROVED') {
          stats.completedCount++;
        }

        if (wo.status !== 'APPROVED') {
          stats.categories[wo.category] = (stats.categories[wo.category] || 0) + 1;
        }
      }
    });

    return Object.values(map).sort((a, b) => b.totalActive - a.totalActive);
  }, [workOrders, usersList]);

  // Overall workload summary metrics
  const summaryMetrics = useMemo(() => {
    const totalDesigners = designerStats.length;
    const totalActiveOrders = designerStats.reduce((acc, d) => acc + d.totalActive, 0);
    const unassignedQueueOrders = workOrders.filter(w => w.status === 'QUEUE' && !w.designerName).length;
    const overloadedDesigners = designerStats.filter(d => d.totalActive >= capacityThreshold).length;
    const availableDesigners = designerStats.filter(d => d.totalActive < MAX_OPTIMAL_TASKS).length;

    // Team average utilization rate
    const maxTeamCapacity = totalDesigners * capacityThreshold;
    const teamUtilization = maxTeamCapacity > 0 ? Math.round((totalActiveOrders / maxTeamCapacity) * 100) : 0;

    return {
      totalDesigners,
      totalActiveOrders,
      unassignedQueueOrders,
      overloadedDesigners,
      availableDesigners,
      teamUtilization
    };
  }, [designerStats, workOrders, capacityThreshold]);

  // Chart data formatted for Recharts
  const barChartData = useMemo(() => {
    return designerStats.map(d => ({
      name: d.name,
      'Dalam Pengerjaan': d.inProgressCount,
      'Menunggu Review': d.inReviewCount,
      'Revisi': d.revisionCount,
      'Total Aktif': d.totalActive,
      'Kapasitas Maksimal': capacityThreshold,
      isOverload: d.totalActive >= capacityThreshold
    }));
  }, [designerStats, capacityThreshold]);

  // Category distribution across active tasks
  const categoryChartData = useMemo(() => {
    const catMap: { [cat: string]: number } = {};
    workOrders.forEach(wo => {
      if (wo.status !== 'APPROVED') {
        catMap[wo.category] = (catMap[wo.category] || 0) + 1;
      }
    });

    const colors = ['#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#64748b'];
    return Object.keys(catMap).map((cat, idx) => ({
      name: cat,
      value: catMap[cat],
      color: colors[idx % colors.length]
    })).sort((a, b) => b.value - a.value);
  }, [workOrders]);

  // Smart Recommendation: Find designer with lowest workload to recommend for unassigned tasks
  const recommendedDesigner = useMemo(() => {
    if (designerStats.length === 0) return null;
    const available = [...designerStats].sort((a, b) => a.totalActive - b.totalActive);
    return available[0];
  }, [designerStats]);

  // Filtered designers for list
  const filteredDesigners = useMemo(() => {
    if (!searchQuery) return designerStats;
    const q = searchQuery.toLowerCase();
    return designerStats.filter(d => 
      d.name.toLowerCase().includes(q) || 
      d.title.toLowerCase().includes(q)
    );
  }, [designerStats, searchQuery]);

  // Status badge helper for designer workload capacity
  const getCapacityStatus = (activeCount: number) => {
    if (activeCount >= capacityThreshold) {
      return {
        label: 'OVERLOAD / PADAT',
        badge: 'bg-rose-100 text-rose-800 border-rose-200',
        text: 'text-rose-600',
        bg: 'bg-rose-500',
        lightBg: 'bg-rose-50'
      };
    } else if (activeCount >= MAX_OPTIMAL_TASKS) {
      return {
        label: 'SIBUK / SEDANG',
        badge: 'bg-amber-100 text-amber-800 border-amber-200',
        text: 'text-amber-600',
        bg: 'bg-amber-500',
        lightBg: 'bg-amber-50'
      };
    } else {
      return {
        label: 'TERSEDIA / SIAP TUGAS',
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        text: 'text-emerald-600',
        bg: 'bg-emerald-500',
        lightBg: 'bg-emerald-50'
      };
    }
  };

  const selectedDesignerData = designerStats.find(d => d.name === selectedDesigner);

  return (
    <div className="space-y-4 text-xs animate-in fade-in duration-200">
      {/* Top Workload Overview KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Total Desainer</span>
            <span className="text-xl font-bold text-slate-900">{summaryMetrics.totalDesigners} Anggota</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-blue-500">
          <div>
            <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider block">Tugas Aktif Berjalan</span>
            <span className="text-xl font-bold text-blue-700">{summaryMetrics.totalActiveOrders} WO</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-indigo-500">
          <div>
            <span className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider block">Utilisasi Tim</span>
            <span className="text-xl font-bold text-indigo-700">{summaryMetrics.teamUtilization}%</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-emerald-500">
          <div>
            <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider block">Desainer Tersedia</span>
            <span className="text-xl font-bold text-emerald-700">{summaryMetrics.availableDesigners} Orang</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
            <UserCheck className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-amber-500">
          <div>
            <span className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider block">Antrian Belum Diambil</span>
            <span className="text-xl font-bold text-amber-700">{summaryMetrics.unassignedQueueOrders} WO</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
            <AlertCircle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Smart Load Balancer Recommendation Banner */}
      {recommendedDesigner && summaryMetrics.unassignedQueueOrders > 0 && (
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-3.5 rounded-xl text-white shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <Sparkles className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-xs uppercase tracking-wide bg-amber-400 text-slate-900 px-1.5 py-0.5 rounded text-[10px]">
                  Rekomendasi Distribusi Tugas
                </span>
                <span className="font-bold text-white text-xs">
                  {recommendedDesigner.name} memiliki beban terendah ({recommendedDesigner.totalActive} tugas aktif).
                </span>
              </div>
              <p className="text-xs text-blue-100 mt-0.5">
                Ada {summaryMetrics.unassignedQueueOrders} Work Order di Antrian yang siap dialokasikan untuk menjaga keseimbangan kapasitas tim.
              </p>
            </div>
          </div>
          <button
            onClick={() => setSelectedDesigner(recommendedDesigner.name)}
            className="px-3 py-1.5 bg-white text-blue-800 font-bold rounded-lg hover:bg-blue-50 transition shadow-2xs whitespace-nowrap text-xs self-end sm:self-auto"
          >
            Lihat Profil & Beban &rarr;
          </button>
        </div>
      )}

      {/* Main Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Workload Capacity Stacked Bar Chart */}
        <div className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-slate-800 text-xs">Grafik Beban Kerja & Kapasitas per Desainer</h3>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span>Batas Kapasitas Maks:</span>
              <select
                value={capacityThreshold}
                onChange={(e) => setCapacityThreshold(Number(e.target.value))}
                className="px-2 py-1 bg-slate-50 border border-slate-200 rounded font-semibold text-slate-700 outline-none"
              >
                <option value={3}>3 Tugas / Desainer</option>
                <option value={4}>4 Tugas / Desainer</option>
                <option value={5}>5 Tugas / Desainer (Standar)</option>
                <option value={6}>6 Tugas / Desainer</option>
                <option value={8}>8 Tugas / Desainer</option>
              </select>
            </div>
          </div>

          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barChartData}
                margin={{ top: 10, right: 10, left: -20, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="name" 
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                />
                <YAxis 
                  allowDecimals={false} 
                  tick={{ fontSize: 11, fill: '#64748b' }} 
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#ffffff', 
                    borderRadius: '8px', 
                    border: '1px solid #e2e8f0', 
                    fontSize: '11px',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' 
                  }} 
                />
                <Legend 
                  verticalAlign="top" 
                  align="right"
                  wrapperStyle={{ fontSize: '11px', paddingBottom: '10px' }} 
                />
                <Bar dataKey="Dalam Pengerjaan" stackId="a" fill="#3b82f6" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Menunggu Review" stackId="a" fill="#6366f1" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Revisi" stackId="a" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <span>Pengerjaan (In Progress)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                <span>Review (In Review)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span>Revisi (Revision)</span>
              </span>
            </div>
            <span className="text-slate-400 italic">Klik kartu desainer di bawah untuk rincian pekerjaan.</span>
          </div>
        </div>

        {/* Right: Category Distribution Breakdown */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-indigo-600" />
              <h3 className="font-bold text-slate-800 text-xs">Distribusi Kategori Desain Aktif</h3>
            </div>
            <span className="text-[10px] font-semibold text-slate-400">
              {summaryMetrics.totalActiveOrders} Total
            </span>
          </div>

          {categoryChartData.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-slate-400 text-xs">
              Belum ada proyek aktif.
            </div>
          ) : (
            <div className="space-y-2 py-1">
              {categoryChartData.slice(0, 5).map((cat) => {
                const percent = summaryMetrics.totalActiveOrders > 0 
                  ? Math.round((cat.value / summaryMetrics.totalActiveOrders) * 100) 
                  : 0;

                return (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-700">{cat.name}</span>
                      <span className="font-bold text-slate-900">{cat.value} WO ({percent}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div 
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${percent}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-[11px] text-slate-600">
            <span className="font-bold block text-slate-800 mb-0.5">💡 Tips Manajemen Beban:</span>
            <span>Desainer dengan beban &ge; {capacityThreshold} tugas otomatis diberi tanda Overload untuk mencegah bottleneck deadline.</span>
          </div>
        </div>
      </div>

      {/* Designer Cards Grid & Detailed Inspector */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <h3 className="font-bold text-slate-800 text-sm">Status Kapasitas & Daftar Desainer</h3>
            <p className="text-xs text-slate-500">Pilih desainer untuk memeriksa antrian kerja atau memindahkan tugas.</p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari nama desainer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Designer Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredDesigners.map((d) => {
            const statusStyle = getCapacityStatus(d.totalActive);
            const isSelected = selectedDesigner === d.name;
            const progressPercent = Math.min(100, Math.round((d.totalActive / capacityThreshold) * 100));

            return (
              <div
                key={d.name}
                onClick={() => setSelectedDesigner(isSelected ? null : d.name)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer select-none relative ${
                  isSelected
                    ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/20 shadow-md'
                    : 'border-slate-200 hover:border-slate-300 hover:shadow-xs bg-white'
                }`}
              >
                {/* Designer Card Header */}
                <div className="flex items-start justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-slate-700 to-slate-900 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                      {d.avatar}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">{d.name}</h4>
                      <p className="text-[10px] text-slate-500">{d.title}</p>
                    </div>
                  </div>

                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${statusStyle.badge}`}>
                    {statusStyle.label}
                  </span>
                </div>

                {/* Capacity Progress Bar */}
                <div className="space-y-1 my-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 font-medium">Beban Kapasitas:</span>
                    <span className="font-bold text-slate-800">
                      {d.totalActive} / {capacityThreshold} Tugas ({progressPercent}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${statusStyle.bg}`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Task Breakdown Badges */}
                <div className="grid grid-cols-4 gap-1.5 text-center my-3 bg-slate-50 p-2 rounded-lg border border-slate-100">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Proses</span>
                    <span className="font-bold text-blue-600 text-xs">{d.inProgressCount}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Review</span>
                    <span className="font-bold text-indigo-600 text-xs">{d.inReviewCount}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Revisi</span>
                    <span className="font-bold text-rose-600 text-xs">{d.revisionCount}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Selesai</span>
                    <span className="font-bold text-emerald-600 text-xs">{d.completedCount}</span>
                  </div>
                </div>

                {/* Urgent Warning if any */}
                {d.urgentHighCount > 0 && (
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                    <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Memegang {d.urgentHighCount} tugas URGENT / HIGH</span>
                  </div>
                )}

                {/* Footer toggle hint */}
                <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-slate-100 text-[10px] text-slate-500 font-medium">
                  <span>{d.activeOrders.length} Work Order Aktif</span>
                  <span className="text-blue-600 font-bold hover:underline flex items-center gap-1">
                    {isSelected ? 'Tutup Rincian' : 'Buka Rincian'} &rarr;
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Expanded Inspector Drawer for Selected Designer */}
        {selectedDesignerData && (
          <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-blue-200 animate-in fade-in slide-in-from-top-2 duration-150 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                  {selectedDesignerData.avatar}
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-xs">
                    Rincian Work Order: {selectedDesignerData.name}
                  </h4>
                  <p className="text-[10px] text-slate-500">
                    {selectedDesignerData.activeOrders.length} tugas aktif saat ini
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedDesigner(null)}
                className="text-xs text-slate-500 hover:text-slate-800 font-semibold px-2 py-1 rounded hover:bg-slate-200"
              >
                &times; Tutup
              </button>
            </div>

            {selectedDesignerData.activeOrders.length === 0 ? (
              <div className="p-6 text-center text-slate-400 bg-white rounded-lg border border-slate-200">
                Desainer ini tidak memiliki pekerjaan aktif saat ini. Siap menerima penugasan baru!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {selectedDesignerData.activeOrders.map(wo => (
                  <div
                    key={wo.id}
                    onClick={() => onOpenDetails(wo)}
                    className="p-3 bg-white rounded-lg border border-slate-200 hover:border-blue-400 hover:shadow-xs transition cursor-pointer flex flex-col justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-bold text-blue-600 text-[11px]">{wo.id}</span>
                        <div className="flex items-center gap-1">
                          {wo.priority === 'URGENT' && (
                            <span className="bg-rose-100 text-rose-700 text-[9px] font-black px-1.5 py-0.2 rounded border border-rose-200">
                              URGENT
                            </span>
                          )}
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {wo.status}
                          </span>
                        </div>
                      </div>
                      <h5 className="font-bold text-slate-800 text-xs truncate">{wo.projectName}</h5>
                      <p className="text-[10px] text-slate-500">Klien: <span className="font-semibold text-slate-700">{wo.clientName}</span> | Kategori: {wo.category}</p>
                    </div>

                    <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100 text-[10px] text-slate-500">
                      <span className="font-mono">Deadline: {new Date(wo.targetDeadline).toLocaleDateString('id-ID')}</span>
                      <span className="text-blue-600 font-bold flex items-center gap-1">
                        Lihat WO <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
