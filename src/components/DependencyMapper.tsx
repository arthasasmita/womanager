import React, { useState, useMemo, useRef } from 'react';
import { 
  WorkOrder, 
  UserRole, 
  UserAccount, 
  WorkOrderStatus 
} from '../types';
import { 
  GitBranch, 
  Link2, 
  Unlink2, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Search, 
  Filter, 
  Layers, 
  Plus, 
  ArrowRight, 
  ShieldAlert, 
  Sparkles, 
  RefreshCw, 
  Eye, 
  Info,
  Maximize2,
  Minimize2,
  Network,
  Share2,
  Zap,
  Flame,
  Check
} from 'lucide-react';
import { addWorkOrderDependency, removeWorkOrderDependency } from '../services/api';

interface DependencyMapperProps {
  workOrders: WorkOrder[];
  currentRole: UserRole;
  currentUser: UserAccount | null;
  onOpenDetails: (wo: WorkOrder) => void;
  onWorkOrdersUpdated?: () => void;
}

type GraphMode = 'DEPENDENCY_GRAPH' | 'PARENT_CHILD_TREE' | 'ALL';

interface DependencyLink {
  fromId: string;
  toId: string;
  isSatisfied: boolean;
  type: 'PREREQUISITE' | 'PARENT_CHILD';
}

export const DependencyMapper: React.FC<DependencyMapperProps> = ({
  workOrders,
  currentRole,
  currentUser,
  onOpenDetails,
  onWorkOrdersUpdated
}) => {
  const [graphMode, setGraphMode] = useState<GraphMode>('DEPENDENCY_GRAPH');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClient, setSelectedClient] = useState<string>('ALL');
  const [selectedDesigner, setSelectedDesigner] = useState<string>('ALL');
  const [highlightCriticalPath, setHighlightCriticalPath] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Link Modal State
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkTargetWoId, setLinkTargetWoId] = useState<string>('');
  const [linkPrereqWoId, setLinkPrereqWoId] = useState<string>('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Extract unique clients and designers for filter dropdowns
  const clientOptions = useMemo(() => {
    const set = new Set<string>();
    workOrders.forEach(w => { if (w.clientName) set.add(w.clientName); });
    return Array.from(set).sort();
  }, [workOrders]);

  const designerOptions = useMemo(() => {
    const set = new Set<string>();
    workOrders.forEach(w => { if (w.designerName) set.add(w.designerName); });
    return Array.from(set).sort();
  }, [workOrders]);

  // Compute all dependency links in the dataset
  const allLinks = useMemo<DependencyLink[]>(() => {
    const links: DependencyLink[] = [];

    workOrders.forEach(wo => {
      // 1. Explicit dependencies
      if (wo.dependencies && wo.dependencies.length > 0) {
        wo.dependencies.forEach(prereqId => {
          const prereqWo = workOrders.find(w => w.id === prereqId);
          if (prereqWo) {
            links.push({
              fromId: prereqId,
              toId: wo.id,
              isSatisfied: prereqWo.status === 'APPROVED',
              type: 'PREREQUISITE'
            });
          }
        });
      }

      // 2. Parent-Child hierarchy links
      if (wo.orderType === 'CHILD' && wo.parentWorkOrderId) {
        const parentWo = workOrders.find(w => w.id === wo.parentWorkOrderId);
        if (parentWo) {
          links.push({
            fromId: wo.parentWorkOrderId,
            toId: wo.id,
            isSatisfied: parentWo.status === 'APPROVED',
            type: 'PARENT_CHILD'
          });
        }
      }
    });

    return links;
  }, [workOrders]);

  // Filter links based on current mode
  const activeLinks = useMemo(() => {
    if (graphMode === 'DEPENDENCY_GRAPH') {
      return allLinks.filter(l => l.type === 'PREREQUISITE');
    }
    if (graphMode === 'PARENT_CHILD_TREE') {
      return allLinks.filter(l => l.type === 'PARENT_CHILD');
    }
    return allLinks;
  }, [allLinks, graphMode]);

  // Map each Work Order to its status regarding dependencies
  const nodeStatusMap = useMemo(() => {
    const map: { [id: string]: {
      isBlocked: boolean;
      blockedByNames: string[];
      prerequisitesCount: number;
      dependentsCount: number;
      isCritical: boolean;
    } } = {};

    workOrders.forEach(wo => {
      const prereqs = wo.dependencies || [];
      const unapprovedPrereqs: string[] = [];

      prereqs.forEach(depId => {
        const p = workOrders.find(w => w.id === depId);
        if (p && p.status !== 'APPROVED') {
          unapprovedPrereqs.push(p.projectName || p.id);
        }
      });

      const dependents = workOrders.filter(w => w.dependencies && w.dependencies.includes(wo.id));

      map[wo.id] = {
        isBlocked: unapprovedPrereqs.length > 0 && wo.status !== 'APPROVED',
        blockedByNames: unapprovedPrereqs,
        prerequisitesCount: prereqs.length,
        dependentsCount: dependents.length,
        isCritical: false
      };
    });

    // Mark critical paths (nodes that have both upstream and downstream dependencies or long chains)
    workOrders.forEach(wo => {
      if (map[wo.id].prerequisitesCount > 0 && map[wo.id].dependentsCount > 0) {
        map[wo.id].isCritical = true;
      }
    });

    return map;
  }, [workOrders]);

  // Filter work orders to display
  const displayedWorkOrders = useMemo(() => {
    return workOrders.filter(wo => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        wo.projectName.toLowerCase().includes(q) ||
        wo.clientName.toLowerCase().includes(q) ||
        wo.id.toLowerCase().includes(q) ||
        (wo.designerName && wo.designerName.toLowerCase().includes(q));

      const matchesClient = selectedClient === 'ALL' || wo.clientName === selectedClient;
      const matchesDesigner = selectedDesigner === 'ALL' || wo.designerName === selectedDesigner;

      return matchesSearch && matchesClient && matchesDesigner;
    });
  }, [workOrders, searchQuery, selectedClient, selectedDesigner]);

  // Quick summary counts
  const summaryMetrics = useMemo(() => {
    let totalLinked = 0;
    let totalBlocked = 0;
    let totalReady = 0;

    displayedWorkOrders.forEach(wo => {
      const info = nodeStatusMap[wo.id];
      if (info) {
        if (info.prerequisitesCount > 0 || info.dependentsCount > 0) {
          totalLinked++;
        }
        if (info.isBlocked) {
          totalBlocked++;
        } else if (info.prerequisitesCount > 0 && wo.status !== 'APPROVED') {
          totalReady++;
        }
      }
    });

    return {
      totalLinked,
      totalBlocked,
      totalReady,
      totalLinksCount: activeLinks.length
    };
  }, [displayedWorkOrders, nodeStatusMap, activeLinks]);

  // Handle Add Dependency submit
  const handleCreateDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);

    if (!linkTargetWoId || !linkPrereqWoId) {
      setLinkError('Pilih kedua Work Order (Prasyarat dan Target).');
      return;
    }

    if (linkTargetWoId === linkPrereqWoId) {
      setLinkError('Work Order tidak dapat bergantung pada dirinya sendiri.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addWorkOrderDependency(linkTargetWoId, linkPrereqWoId);
      setIsLinkModalOpen(false);
      setLinkTargetWoId('');
      setLinkPrereqWoId('');
      if (onWorkOrdersUpdated) onWorkOrdersUpdated();
    } catch (err: any) {
      setLinkError(err.message || 'Gagal menghubungkan dependensi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Remove Dependency
  const handleRemoveDependency = async (targetId: string, prereqId: string) => {
    if (!window.confirm(`Hapus ketergantungan: ${prereqId} dari ${targetId}?`)) return;
    try {
      await removeWorkOrderDependency(targetId, prereqId);
      if (onWorkOrdersUpdated) onWorkOrdersUpdated();
    } catch (err: any) {
      alert(err.message || 'Gagal menghapus dependensi.');
    }
  };

  // Selected node details
  const selectedNode = workOrders.find(w => w.id === selectedNodeId);
  const selectedNodeMeta = selectedNodeId ? nodeStatusMap[selectedNodeId] : null;

  return (
    <div className="space-y-4 text-xs animate-in fade-in duration-200">
      {/* Top Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Total Terhubung</span>
            <span className="text-xl font-bold text-slate-900">{summaryMetrics.totalLinked} WO</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
            <Network className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-rose-500">
          <div>
            <span className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider block">⚠️ Terhalang (Blocked)</span>
            <span className="text-xl font-bold text-rose-700">{summaryMetrics.totalBlocked} WO</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-emerald-500">
          <div>
            <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider block">✅ Siap Dikerjakan</span>
            <span className="text-xl font-bold text-emerald-700">{summaryMetrics.totalReady} WO</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between border-l-4 border-l-indigo-500">
          <div>
            <span className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider block">Relasi Aktif</span>
            <span className="text-xl font-bold text-indigo-700">{summaryMetrics.totalLinksCount} Hubungan</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
            <GitBranch className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Control and Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Mode Switcher Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              onClick={() => setGraphMode('DEPENDENCY_GRAPH')}
              className={`px-3 py-1.5 rounded-md font-semibold text-xs transition flex items-center gap-1.5 ${
                graphMode === 'DEPENDENCY_GRAPH'
                  ? 'bg-white text-blue-700 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 text-blue-600" />
              <span>Ketergantungan (Prasyarat)</span>
            </button>
            <button
              onClick={() => setGraphMode('PARENT_CHILD_TREE')}
              className={`px-3 py-1.5 rounded-md font-semibold text-xs transition flex items-center gap-1.5 ${
                graphMode === 'PARENT_CHILD_TREE'
                  ? 'bg-white text-indigo-700 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-indigo-600" />
              <span>Hierarki Induk &amp; Anak</span>
            </button>
            <button
              onClick={() => setGraphMode('ALL')}
              className={`px-3 py-1.5 rounded-md font-semibold text-xs transition flex items-center gap-1.5 ${
                graphMode === 'ALL'
                  ? 'bg-white text-slate-800 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Semua Relasi</span>
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setHighlightCriticalPath(prev => !prev)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 ${
                highlightCriticalPath
                  ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
              title="Sorot urutan pengerjaan berantai"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{highlightCriticalPath ? 'Jalur Kritis Aktif' : 'Sorot Jalur Kritis'}</span>
            </button>

            <button
              onClick={() => {
                setLinkError(null);
                setIsLinkModalOpen(true);
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition shadow-xs flex items-center gap-1.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Hubungkan Prasyarat</span>
            </button>
          </div>
        </div>

        {/* Filter row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari Work Order di Dependency Mapper..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <select
              value={selectedClient}
              onChange={(e) => setSelectedClient(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none"
            >
              <option value="ALL">Semua Klien</option>
              {clientOptions.map(c => <option key={c} value={c}>{c}</option>)}
            </select>

            <select
              value={selectedDesigner}
              onChange={(e) => setSelectedDesigner(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 outline-none"
            >
              <option value="ALL">Semua Desainer</option>
              {designerOptions.map(d => <option key={d} value={d}>{d}</option>)}
            </select>

            {(searchQuery || selectedClient !== 'ALL' || selectedDesigner !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedClient('ALL');
                  setSelectedDesigner('ALL');
                }}
                className="text-xs text-rose-600 hover:underline font-semibold whitespace-nowrap px-1.5"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Dependency Mapping Workspace Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left / Center: Interactive Dependency Node Grid & Link Visualizer */}
        <div className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Network className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-slate-800 text-xs">Peta Ketergantungan Antar Work Order</h3>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1 text-rose-600 font-bold">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span>Terhalang</span>
              </span>
              <span className="flex items-center gap-1 text-emerald-600 font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>Siap / Selesai</span>
              </span>
              <span className="flex items-center gap-1 text-slate-500">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span>Mandiri</span>
              </span>
            </div>
          </div>

          {displayedWorkOrders.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <Network className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="font-semibold text-slate-700 text-sm">Tidak ada Work Order yang sesuai dengan filter.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {displayedWorkOrders.map((wo) => {
                const meta = nodeStatusMap[wo.id] || { isBlocked: false, prerequisitesCount: 0, dependentsCount: 0, isCritical: false, blockedByNames: [] };
                const isSelected = selectedNodeId === wo.id;
                const isCritical = highlightCriticalPath && meta.isCritical;

                return (
                  <div
                    key={wo.id}
                    onClick={() => setSelectedNodeId(isSelected ? null : wo.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer relative select-none ${
                      isSelected
                        ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/20 shadow-md'
                        : isCritical
                        ? 'border-amber-400 bg-amber-50/20 ring-1 ring-amber-300 shadow-xs'
                        : meta.isBlocked
                        ? 'border-rose-300 bg-rose-50/10 hover:border-rose-400'
                        : meta.prerequisitesCount > 0
                        ? 'border-emerald-300 bg-emerald-50/10 hover:border-emerald-400'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
                    }`}
                  >
                    {/* Node Header */}
                    <div className="flex items-center justify-between gap-1.5 mb-1.5">
                      <span className="font-mono font-bold text-blue-600 text-[11px]">{wo.id}</span>
                      
                      <div className="flex items-center gap-1">
                        {meta.isBlocked ? (
                          <span className="bg-rose-100 text-rose-800 text-[9px] font-black px-2 py-0.5 rounded-full border border-rose-200 flex items-center gap-1 animate-pulse">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            <span>TERHALANG</span>
                          </span>
                        ) : meta.prerequisitesCount > 0 ? (
                          <span className="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            <span>PRASYARAT OK</span>
                          </span>
                        ) : (
                          <span className="bg-slate-100 text-slate-600 text-[9px] font-semibold px-2 py-0.5 rounded-full">
                            MANDIRI
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Project Title */}
                    <h4 className="font-bold text-slate-900 text-xs truncate mb-1" title={wo.projectName}>
                      {wo.projectName}
                    </h4>

                    {/* Client & Designer info */}
                    <div className="flex items-center justify-between text-[10px] text-slate-500 mb-2">
                      <span className="truncate max-w-[120px] font-medium text-slate-700">{wo.clientName}</span>
                      <span className="text-slate-600 font-semibold">{wo.designerName || 'Antrian Terbuka'}</span>
                    </div>

                    {/* Dependency Link Indicators */}
                    <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 space-y-1 text-[10px]">
                      {meta.prerequisitesCount > 0 && (
                        <div className="flex items-center justify-between text-slate-600">
                          <span className="flex items-center gap-1 text-indigo-700 font-semibold">
                            <Link2 className="w-3 h-3 text-indigo-600" />
                            <span>Memerlukan:</span>
                          </span>
                          <span className="font-bold text-slate-800">{meta.prerequisitesCount} Prasyarat Selesai</span>
                        </div>
                      )}

                      {meta.dependentsCount > 0 && (
                        <div className="flex items-center justify-between text-slate-600">
                          <span className="flex items-center gap-1 text-blue-700 font-semibold">
                            <ArrowRight className="w-3 h-3 text-blue-600" />
                            <span>Membuka:</span>
                          </span>
                          <span className="font-bold text-slate-800">{meta.dependentsCount} Tugas Berikutnya</span>
                        </div>
                      )}

                      {meta.isBlocked && meta.blockedByNames.length > 0 && (
                        <div className="text-[10px] font-semibold text-rose-700 bg-rose-50 p-1 rounded border border-rose-200 truncate">
                          ⚠️ Terhalang oleh: {meta.blockedByNames.join(', ')}
                        </div>
                      )}
                    </div>

                    {/* Footer with status & button */}
                    <div className="flex items-center justify-between pt-2 mt-2 border-t border-slate-100 text-[10px]">
                      <span className="font-mono text-slate-500">DL: {new Date(wo.targetDeadline).toLocaleDateString('id-ID')}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDetails(wo);
                        }}
                        className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-0.5"
                      >
                        <span>Buka Detail</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Node Inspector & Active Chain Detail Drawer */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-800 text-xs">Inspektor Jalur &amp; Prasyarat</h3>
              </div>
              {selectedNode && (
                <button
                  onClick={() => setSelectedNodeId(null)}
                  className="text-[10px] text-slate-500 hover:text-slate-800 font-semibold"
                >
                  Batal Pilih
                </button>
              )}
            </div>

            {!selectedNode ? (
              <div className="p-8 text-center text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                <Network className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="font-bold text-slate-700 text-xs">Pilih salah satu Work Order</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Klik kartu Work Order di sebelah kiri untuk melihat rincian prasyarat, tugas penghalang (blockers), serta memutuskan atau menambah dependensi.
                </p>
              </div>
            ) : (
              <div className="space-y-3 animate-in fade-in duration-150">
                {/* Node Summary */}
                <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-200 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-blue-700 text-xs">{selectedNode.id}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-blue-200 text-blue-800">
                      {selectedNode.status}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-xs">{selectedNode.projectName}</h4>
                  <p className="text-[11px] text-slate-600">Klien: {selectedNode.clientName} &bull; Desainer: {selectedNode.designerName || '-'}</p>
                </div>

                {/* Upstream Prerequisites List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Prasyarat (Harus Selesai Dulu):</span>
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">
                      {selectedNode.dependencies?.length || 0} Terhubung
                    </span>
                  </div>

                  {(!selectedNode.dependencies || selectedNode.dependencies.length === 0) ? (
                    <div className="p-3 bg-slate-50 rounded-lg text-center text-slate-500 text-[11px] border border-slate-100">
                      Tidak ada prasyarat. Tugas ini dapat langsung dikerjakan desainer.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedNode.dependencies.map(prereqId => {
                        const prereqWo = workOrders.find(w => w.id === prereqId);
                        const isApproved = prereqWo?.status === 'APPROVED';

                        return (
                          <div
                            key={prereqId}
                            className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                              isApproved
                                ? 'bg-emerald-50/60 border-emerald-200'
                                : 'bg-rose-50/60 border-rose-200'
                            }`}
                          >
                            <div className="space-y-0.5 truncate">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-[10px] text-slate-800">{prereqId}</span>
                                {isApproved ? (
                                  <span className="text-[9px] font-black text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded">
                                    SELESAI
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-black text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded">
                                    BELUM SELESAI
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-600 truncate">{prereqWo?.projectName || 'Work Order Prasyarat'}</p>
                            </div>

                            <button
                              onClick={() => handleRemoveDependency(selectedNode.id, prereqId)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-100 rounded transition shrink-0"
                              title="Hapus Ketergantungan"
                            >
                              <Unlink2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Downstream Tasks (Tasks Waiting on this) */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                    <span>Tugas yang Menunggu WO Ini:</span>
                  </span>

                  {(() => {
                    const dependents = workOrders.filter(w => w.dependencies && w.dependencies.includes(selectedNode.id));
                    if (dependents.length === 0) {
                      return (
                        <div className="p-3 bg-slate-50 rounded-lg text-center text-slate-500 text-[11px] border border-slate-100">
                          Tidak ada tugas downstream yang menunggu order ini.
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-1.5">
                        {dependents.map(dep => (
                          <div
                            key={dep.id}
                            onClick={() => setSelectedNodeId(dep.id)}
                            className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50/50 hover:border-blue-300 transition cursor-pointer flex items-center justify-between"
                          >
                            <div className="truncate">
                              <span className="font-mono font-bold text-[10px] text-blue-600">{dep.id}</span>
                              <p className="text-[10px] font-semibold text-slate-800 truncate">{dep.projectName}</p>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-500">{dep.status}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>

          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-[11px] text-slate-600">
            <span className="font-bold block text-slate-800 mb-1">🔗 Panduan Rantai Kerja:</span>
            <span>Gunakan ketergantungan untuk memastikan aset master (seperti Logo atau Foto Produk) diselesaikan dan disetujui terlebih dahulu sebelum tim mendesain Banner dan Feed IG.</span>
          </div>
        </div>
      </div>

      {/* Add Dependency Link Modal */}
      {isLinkModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-700">
                  <Link2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Hubungkan Prasyarat Work Order</h3>
                  <p className="text-xs text-slate-500">Tentukan tugas mana yang harus disetujui lebih dahulu.</p>
                </div>
              </div>
              <button
                onClick={() => setIsLinkModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-base font-bold"
              >
                &times;
              </button>
            </div>

            {linkError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{linkError}</span>
              </div>
            )}

            <form onSubmit={handleCreateDependency} className="space-y-3.5">
              {/* Target Work Order (The one that depends) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  1. Work Order Target (Yang Menunggu Selesai):
                </label>
                <select
                  value={linkTargetWoId}
                  onChange={(e) => setLinkTargetWoId(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">-- Pilih Work Order Target --</option>
                  {workOrders.map(wo => (
                    <option key={wo.id} value={wo.id}>
                      {wo.id} - {wo.projectName} ({wo.clientName})
                    </option>
                  ))}
                </select>
              </div>

              {/* Prerequisite Work Order (The blocker / must be done first) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  2. Work Order Prasyarat (Harus Selesai / Disetujui Dulu):
                </label>
                <select
                  value={linkPrereqWoId}
                  onChange={(e) => setLinkPrereqWoId(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 outline-none focus:bg-white focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">-- Pilih Work Order Prasyarat --</option>
                  {workOrders
                    .filter(wo => wo.id !== linkTargetWoId)
                    .map(wo => (
                      <option key={wo.id} value={wo.id}>
                        {wo.id} - {wo.projectName} [{wo.status}]
                      </option>
                    ))}
                </select>
              </div>

              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-[11px] text-blue-900">
                <span>Setelah terhubung, Work Order Target akan ditandai <b>Terhalang (Blocked)</b> sampai Work Order Prasyarat berstatus <b>APPROVED</b>.</span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsLinkModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs transition shadow-xs disabled:opacity-50"
                >
                  {isSubmitting ? 'Menghubungkan...' : 'Simpan Ketergantungan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
