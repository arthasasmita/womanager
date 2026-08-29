import React from 'react';
import { WorkOrder, WorkOrderStatus, UserRole } from '../types';
import { WorkOrderCard } from './WorkOrderCard';
import { Sparkles, Bot, AlertCircle } from 'lucide-react';

interface KanbanBoardProps {
  workOrders: WorkOrder[];
  currentRole: UserRole;
  onOpenDetails: (wo: WorkOrder) => void;
  onOpenApprovalModal: (wo: WorkOrder) => void;
  onOpenSubmitDesignModal: (wo: WorkOrder) => void;
  onClaimSingleQueue: (wo: WorkOrder) => void;
  onOpenAutoPickModal: () => void;
  onUpdateStatus?: (id: string, newStatus: WorkOrderStatus) => void;
}

const COLUMNS: { id: WorkOrderStatus; title: string; badgeColor: string; headerBg: string }[] = [
  { id: 'QUEUE', title: 'Antrian (Pending Queue)', badgeColor: 'bg-amber-100 text-amber-800 border-amber-300', headerBg: 'border-t-4 border-t-amber-500' },
  { id: 'IN_PROGRESS', title: 'Dalam Pengerjaan', badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300', headerBg: 'border-t-4 border-t-indigo-600' },
  { id: 'IN_REVIEW', title: 'Menunggu Review / Approval', badgeColor: 'bg-purple-100 text-purple-800 border-purple-300', headerBg: 'border-t-4 border-t-purple-600' },
  { id: 'REVISION', title: 'Perlu Revisi', badgeColor: 'bg-rose-100 text-rose-800 border-rose-300', headerBg: 'border-t-4 border-t-rose-500' },
  { id: 'APPROVED', title: 'Disetujui (Done)', badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300', headerBg: 'border-t-4 border-t-emerald-600' }
];

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  workOrders,
  currentRole,
  onOpenDetails,
  onOpenApprovalModal,
  onOpenSubmitDesignModal,
  onClaimSingleQueue,
  onOpenAutoPickModal,
  onUpdateStatus
}) => {
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, targetStatus: WorkOrderStatus) => {
    e.preventDefault();
    const woId = e.dataTransfer.getData('text/plain');
    if (woId && onUpdateStatus) {
      onUpdateStatus(woId, targetStatus);
    }
  };

  return (
    <div className="flex md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5 items-start overflow-x-auto pb-4 snap-x snap-mandatory scrollbar-thin">
      {COLUMNS.map((col) => {
        const columnOrders = workOrders.filter((wo) => wo.status === col.id);

        return (
          <div
            key={col.id}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, col.id)}
            className={`bg-slate-100/90 rounded-xl p-3 border border-slate-200 shadow-xs flex flex-col gap-2.5 min-w-[270px] sm:min-w-[300px] md:min-w-0 w-full snap-center shrink-0 min-h-[450px] ${col.headerBg} transition-colors hover:border-slate-300`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-xs text-slate-800">{col.title}</h3>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${col.badgeColor}`}>
                  {columnOrders.length}
                </span>
              </div>

              {/* Special Auto-Pick Button on QUEUE column for Designer & Content Creator */}
              {col.id === 'QUEUE' && (currentRole === 'DESIGNER' || currentRole === 'CONTENT_CREATOR' || currentRole === 'SUPERVISOR') && columnOrders.length > 0 && (
                <button
                  onClick={onOpenAutoPickModal}
                  className="p-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 shadow transition"
                  title="Ambil Antrian Teratas"
                >
                  <Bot className="w-3 h-3" /> Ambil
                </button>
              )}
            </div>

            {/* Cards List */}
            <div className="space-y-3 flex-1 overflow-y-auto max-h-[75vh] pr-0.5">
              {columnOrders.length > 0 ? (
                columnOrders.map((wo) => (
                  <div
                    key={wo.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', wo.id)}
                    className="cursor-grab active:cursor-grabbing"
                  >
                    <WorkOrderCard
                      workOrder={wo}
                      currentRole={currentRole}
                      onOpenDetails={onOpenDetails}
                      onOpenApprovalModal={onOpenApprovalModal}
                      onOpenSubmitDesignModal={onOpenSubmitDesignModal}
                      onClaimSingleQueue={onClaimSingleQueue}
                    />
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-slate-400 bg-white/60 rounded-xl border border-dashed border-slate-200 my-auto">
                  <p className="text-xs font-medium">Tarik kartu ke sini untuk ubah status</p>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
