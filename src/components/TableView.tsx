import React, { useState, useEffect, useMemo } from 'react';
import { WorkOrder, UserRole, UserAccount } from '../types';
import { getStatusBadge, getPriorityBadge, formatDateIndonesian } from '../lib/formatters';
import { ExternalLink, Eye, FileCheck, Upload, Sparkles, Trash2, Edit, Crown, GitFork } from 'lucide-react';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { Pagination } from './Pagination';

interface TableViewProps {
  workOrders: WorkOrder[];
  currentRole: UserRole;
  currentUser?: UserAccount | null;
  onOpenDetails: (wo: WorkOrder) => void;
  onOpenApprovalModal: (wo: WorkOrder) => void;
  onOpenSubmitDesignModal: (wo: WorkOrder) => void;
  onClaimSingleQueue: (wo: WorkOrder) => void;
  onEditWorkOrder?: (wo: WorkOrder) => void;
  onDeleteWorkOrder?: (id: string) => void;
}

const PRIORITY_WEIGHTS: Record<string, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1
};

export const TableView: React.FC<TableViewProps> = ({
  workOrders,
  currentRole,
  currentUser,
  onOpenDetails,
  onOpenApprovalModal,
  onOpenSubmitDesignModal,
  onClaimSingleQueue,
  onEditWorkOrder,
  onDeleteWorkOrder
}) => {
  const [targetDeleteWO, setTargetDeleteWO] = useState<WorkOrder | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  // Sort Work Orders: 1. Priority (URGENT first -> HIGH -> MEDIUM -> LOW), 2. Closest deadline
  const sortedWorkOrders = useMemo(() => {
    return [...workOrders].sort((a, b) => {
      // 1. Sort by Priority weight
      const weightA = PRIORITY_WEIGHTS[a.priority] || 0;
      const weightB = PRIORITY_WEIGHTS[b.priority] || 0;
      if (weightA !== weightB) {
        return weightB - weightA;
      }

      // 2. Sort by closest targetDeadline (earliest date first)
      const timeA = a.targetDeadline ? new Date(a.targetDeadline).getTime() : Infinity;
      const timeB = b.targetDeadline ? new Date(b.targetDeadline).getTime() : Infinity;
      const validA = !isNaN(timeA);
      const validB = !isNaN(timeB);

      if (validA && validB && timeA !== timeB) {
        return timeA - timeB;
      }
      if (validA && !validB) return -1;
      if (!validA && validB) return 1;

      // 3. Fallback to ID
      return (a.id || '').localeCompare(b.id || '');
    });
  }, [workOrders]);

  // Reset page to 1 if out of bounds
  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(sortedWorkOrders.length / pageSize));
    if (currentPage > maxPage) {
      setCurrentPage(1);
    }
  }, [sortedWorkOrders.length, currentPage]);

  const startIndex = (currentPage - 1) * pageSize;
  const paginatedWorkOrders = sortedWorkOrders.slice(startIndex, startIndex + pageSize);

  const handleConfirmDelete = async () => {
    if (!targetDeleteWO || !onDeleteWorkOrder) return;
    setIsDeleting(true);
    try {
      await onDeleteWorkOrder(targetDeleteWO.id);
      setTargetDeleteWO(null);
    } catch (err) {
      console.error('Delete WO failed', err);
    } finally {
      setIsDeleting(false);
    }
  };
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Mobile Swipe Hint */}
      <div className="md:hidden px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] text-slate-500 font-medium flex items-center justify-between">
        <span>👈 Geser tabel ke kanan/kiri untuk lihat data lengkap</span>
        <span className="font-bold text-slate-700">{workOrders.length} Order</span>
      </div>

      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full text-left text-xs border-collapse min-w-[750px]">
          <thead>
            <tr className="bg-slate-900 text-slate-200 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <th className="p-3 pl-4">ID & Prioritas</th>
              <th className="p-3">Nama Proyek & Kategori</th>
              <th className="p-3">Klien & Marketing</th>
              <th className="p-3">Desainer</th>
              <th className="p-3">Status</th>
              <th className="p-3">Progres</th>
              <th className="p-3">Deadline</th>
              <th className="p-3">File Master</th>
              <th className="p-3 pr-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedWorkOrders.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400">
                  Tidak ada work order yang ditemukan.
                </td>
              </tr>
            ) : (
              paginatedWorkOrders.map((wo) => {
              const statusInfo = getStatusBadge(wo.status);
              const priorityInfo = getPriorityBadge(wo.priority);

              // Permission check for edit / delete (Designer is strictly disallowed from edit/delete)
              const effectiveRole = currentUser?.role || currentRole;
              const isDesignerUser = effectiveRole === 'DESIGNER' && !currentUser?.isSuperAdmin;
              const cleanCurrentName = (currentUser?.name || '').trim().toLowerCase();
              const cleanMarketing = (wo.marketingName || '').trim().toLowerCase();
              const cleanCreatedBy = (wo.createdByName || '').trim().toLowerCase();
              const isCreator = !isDesignerUser && !!(
                (wo.createdById && wo.createdById === currentUser?.id) ||
                (wo.createdByName && (
                  cleanCurrentName === cleanCreatedBy ||
                  cleanCurrentName.includes(cleanCreatedBy) ||
                  cleanCreatedBy.includes(cleanCurrentName)
                )) ||
                (wo.marketingName && (
                  cleanCurrentName === cleanMarketing ||
                  cleanCurrentName.includes(cleanMarketing) ||
                  cleanMarketing.includes(cleanCurrentName) ||
                  (currentUser?.username && cleanMarketing.includes(currentUser.username.toLowerCase()))
                )) ||
                effectiveRole === 'MARKETING'
              );
              const isSuperAdminOrSupervisor = !!(
                currentUser?.isSuperAdmin || 
                currentUser?.role === 'SUPERVISOR' || 
                currentRole === 'SUPERVISOR'
              );
              const canEditOrDelete = !isDesignerUser && (isCreator || isSuperAdminOrSupervisor || effectiveRole === 'MARKETING');

              return (
                <tr key={wo.id} className="hover:bg-slate-50/80 transition">
                  {/* ID & Priority */}
                  <td className="p-3 pl-4 whitespace-nowrap">
                    <span className="font-bold text-slate-900 block">{wo.id}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase inline-block mt-0.5 ${priorityInfo.badge}`}>
                      {priorityInfo.label}
                    </span>
                  </td>

                  {/* Project Name & Category */}
                  <td className="p-3 max-w-[220px]">
                    <div className="flex items-center gap-1.5">
                      {wo.orderType === 'PARENT' && (
                        <span className="p-0.5 rounded bg-purple-100 text-purple-700 border border-purple-200 shrink-0" title={`WO Induk (${wo.completedChildCount || 0}/${wo.targetChildCount || wo.childCount || 0} konten)`}>
                          <Crown className="w-3 h-3" />
                        </span>
                      )}
                      {wo.orderType === 'CHILD' && (
                        <span className="p-0.5 rounded bg-amber-100 text-amber-700 border border-amber-200 shrink-0" title={`WO Anak (Induk: ${wo.parentWorkOrderId})`}>
                          <GitFork className="w-3 h-3" />
                        </span>
                      )}
                      <span 
                        onClick={() => onOpenDetails(wo)}
                        className="font-bold text-slate-800 hover:text-indigo-600 cursor-pointer block line-clamp-1"
                      >
                        {wo.projectName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap mt-0.5">
                      <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded inline-block">
                        {wo.category}
                      </span>
                      {wo.orderType === 'PARENT' && (
                        <span className="text-[9px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-200">
                          Induk: {wo.completedChildCount || 0}/{wo.targetChildCount || wo.childCount || 0} Selesai
                        </span>
                      )}
                      {wo.orderType === 'CHILD' && wo.parentWorkOrderId && (
                        <span className="text-[9px] font-medium text-amber-800 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                          ↳ {wo.parentWorkOrderId}
                        </span>
                      )}
                      {wo.linkedContentPlanId && (
                        <span className="text-[9px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.2 rounded border border-teal-200">
                          🗓️ {wo.linkedContentPlanId}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Client & Marketing */}
                  <td className="p-3 whitespace-nowrap">
                    <span className="font-semibold text-slate-800 block">{wo.clientName}</span>
                    <div className="flex flex-col gap-0.5 mt-0.5">
                      <span className="text-[11px] text-slate-500">PIC: {wo.marketingName}</span>
                      {wo.createdByName && wo.createdByName.toLowerCase() !== wo.marketingName?.toLowerCase() && (
                        <span className="text-[9px] font-semibold text-pink-700 bg-pink-50 px-1.5 py-0.2 rounded border border-pink-200 inline-block w-fit">
                          Dibuat: {wo.createdByName}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Designer */}
                  <td className="p-3 whitespace-nowrap">
                    {wo.designerName ? (
                      <span className="font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                        {wo.designerName}
                      </span>
                    ) : (
                      <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 text-[11px]">
                        Menunggu Antrian
                      </span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="p-3 whitespace-nowrap">
                    <span className={`px-2.5 py-1 rounded-full font-semibold text-[11px] border inline-flex items-center gap-1.5 ${statusInfo.color}`}>
                      <span className={`w-2 h-2 rounded-full ${statusInfo.dot}`} />
                      {statusInfo.label}
                    </span>
                  </td>

                  {/* Progress % */}
                  <td className="p-3 whitespace-nowrap">
                    <div className="w-24 space-y-1">
                      <div className="flex justify-between text-[10px] font-bold text-slate-700">
                        <span>{wo.progressPercent}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full ${statusInfo.progressColor}`} style={{ width: `${wo.progressPercent}%` }} />
                      </div>
                    </div>
                  </td>

                  {/* Deadline */}
                  <td className="p-3 whitespace-nowrap text-slate-700 font-medium">
                    {formatDateIndonesian(wo.targetDeadline)}
                  </td>

                  {/* File Master Link */}
                  <td className="p-3 whitespace-nowrap">
                    {wo.fileLink ? (
                      <a
                        href={wo.fileLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Drive File
                      </a>
                    ) : (
                      <span className="text-slate-400 text-[11px] italic">-</span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="p-3 pr-4 whitespace-nowrap text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => onOpenDetails(wo)}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                        title="Lihat Detail Brief"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      {onEditWorkOrder && canEditOrDelete && (
                        <button
                          onClick={() => onEditWorkOrder(wo)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                          title="Edit Form Work Order"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      )}

                      {wo.status === 'IN_REVIEW' && (currentRole === 'MARKETING' || currentRole === 'SUPERVISOR' || currentRole === 'CLIENT') && (
                        <button
                          onClick={() => onOpenApprovalModal(wo)}
                          className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold text-[11px] flex items-center gap-1"
                        >
                          <FileCheck className="w-3.5 h-3.5" /> Approval
                        </button>
                      )}

                      {(wo.status === 'IN_PROGRESS' || wo.status === 'REVISION' || wo.status === 'IN_REVIEW') && (currentRole === 'DESIGNER' || currentRole === 'CONTENT_CREATOR' || currentRole === 'SUPERVISOR') && (
                        <button
                          onClick={() => onOpenSubmitDesignModal(wo)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-[11px] flex items-center gap-1"
                          title="Upload atau Edit Link Preview Desain"
                        >
                          <Upload className="w-3.5 h-3.5" /> {wo.currentPreviewUrl ? 'Edit Preview' : 'Upload'}
                        </button>
                      )}

                      {wo.status === 'QUEUE' && (currentRole === 'DESIGNER' || currentRole === 'CONTENT_CREATOR' || currentRole === 'SUPERVISOR') && (
                        <button
                          onClick={() => onClaimSingleQueue(wo)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Klaim
                        </button>
                      )}

                      {onDeleteWorkOrder && canEditOrDelete && (
                        <button
                          type="button"
                          onClick={() => setTargetDeleteWO(wo)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition active:scale-95"
                          title="Hapus Work Order"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            }))}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      <Pagination
        currentPage={currentPage}
        totalItems={sortedWorkOrders.length}
        pageSize={pageSize}
        onPageChange={setCurrentPage}
        itemLabel="order"
      />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!targetDeleteWO}
        onClose={() => setTargetDeleteWO(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus Work Order"
        itemName={targetDeleteWO ? `[${targetDeleteWO.id}] ${targetDeleteWO.projectName}` : ''}
        itemSubtitle={targetDeleteWO ? `Klien: ${targetDeleteWO.clientName} | Marketing: ${targetDeleteWO.marketingName}` : ''}
        isDeleting={isDeleting}
      />
    </div>
  );
};
