import React from 'react';
import { 
  Clock, 
  User, 
  Briefcase, 
  ExternalLink, 
  MessageSquare, 
  FileCheck, 
  CheckCircle2, 
  AlertCircle, 
  Image as ImageIcon, 
  ArrowRight, 
  Sparkles, 
  Crown, 
  GitFork,
  Paperclip
} from 'lucide-react';
import { WorkOrder, UserRole } from '../types';
import { getStatusBadge, getPriorityBadge, formatDateIndonesian, getTimeRemaining, getDirectImageUrl } from '../lib/formatters';

interface WorkOrderCardProps {
  workOrder: WorkOrder;
  currentRole: UserRole;
  onOpenDetails: (wo: WorkOrder) => void;
  onOpenApprovalModal: (wo: WorkOrder) => void;
  onOpenSubmitDesignModal: (wo: WorkOrder) => void;
  onClaimSingleQueue: (wo: WorkOrder) => void;
}

export const WorkOrderCard: React.FC<WorkOrderCardProps> = ({
  workOrder,
  currentRole,
  onOpenDetails,
  onOpenApprovalModal,
  onOpenSubmitDesignModal,
  onClaimSingleQueue
}) => {
  const statusInfo = getStatusBadge(workOrder.status);
  const priorityInfo = getPriorityBadge(workOrder.priority);
  const deadlineRemaining = getTimeRemaining(workOrder.targetDeadline);

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm hover:shadow transition-all duration-200 overflow-hidden flex flex-col justify-between group">
      <div>
        {/* Card Header: Priority & Status Badge */}
        <div className="p-3 pb-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase ${priorityInfo.badge}`}>
              {priorityInfo.label}
            </span>
            <span className="text-[10px] font-mono font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
              {workOrder.id}
            </span>
          </div>

          <div className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 shrink-0 ${statusInfo.color}`}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo.dot}`} />
            <span>{statusInfo.label}</span>
          </div>
        </div>

        {/* Card Body */}
        <div className="p-3.5 sm:p-4 space-y-3">
          {/* Category & Project Title */}
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100/60">
                {workOrder.category}
              </span>
              {workOrder.orderType === 'PARENT' && (
                <span className="text-[10px] font-bold text-purple-700 bg-purple-100/80 px-2 py-0.5 rounded flex items-center gap-1 border border-purple-200">
                  <Crown className="w-3 h-3 text-purple-600 shrink-0" />
                  WO Induk ({workOrder.completedChildCount || 0}/{workOrder.targetChildCount || workOrder.childCount || 0})
                </span>
              )}
              {workOrder.orderType === 'CHILD' && (
                <span className="text-[10px] font-medium text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded flex items-center gap-1 border border-amber-200" title={`Induk: ${workOrder.parentWorkOrderId}`}>
                  <GitFork className="w-3 h-3 text-amber-700 shrink-0" />
                  WO Anak
                </span>
              )}
              {((workOrder.assetLinks && workOrder.assetLinks.length > 0) || (workOrder.referenceImages && workOrder.referenceImages.length > 0) || workOrder.linkedContentPlanId) && (
                <span 
                  onClick={(e) => { e.stopPropagation(); onOpenDetails(workOrder); }}
                  className="text-[10px] font-semibold text-indigo-700 bg-indigo-50/90 hover:bg-indigo-100 px-2 py-0.5 rounded flex items-center gap-1 border border-indigo-200 cursor-pointer transition"
                  title="Memiliki lampiran tautan / file dari Rencana Konten"
                >
                  <Paperclip className="w-3 h-3 text-indigo-600 shrink-0" />
                  {((workOrder.assetLinks?.length || 0) + (workOrder.referenceImages?.length || 0)) > 0
                    ? `${(workOrder.assetLinks?.length || 0) + (workOrder.referenceImages?.length || 0)} Aset`
                    : 'Aset Plan'}
                </span>
              )}
            </div>
            <h3 
              onClick={() => onOpenDetails(workOrder)}
              title={workOrder.projectName}
              className="text-sm sm:text-base font-bold text-slate-800 mt-1.5 hover:text-indigo-600 transition cursor-pointer leading-snug break-words"
            >
              {workOrder.projectName}
            </h3>
            {workOrder.orderType === 'CHILD' && workOrder.parentWorkOrderTitle && (
              <p className="text-[10px] text-amber-800 font-medium mt-0.5 break-words" title={`Induk: ${workOrder.parentWorkOrderId} - ${workOrder.parentWorkOrderTitle}`}>
                ↳ Induk: <span className="font-bold">[{workOrder.parentWorkOrderId}]</span> {workOrder.parentWorkOrderTitle}
              </p>
            )}
          </div>

          {/* Client & People info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50/80 p-2.5 rounded-xl border border-slate-100">
            <div className="min-w-0">
              <span className="text-slate-400 block text-[10px] font-medium uppercase">Klien</span>
              <span className="font-semibold text-slate-800 break-words block text-[11px]" title={workOrder.clientName}>
                {workOrder.clientName}
              </span>
            </div>
            <div className="min-w-0">
              <span className="text-slate-400 block text-[10px] font-medium uppercase">
                {workOrder.createdByName && workOrder.createdByName.toLowerCase() !== workOrder.marketingName?.toLowerCase() ? 'PIC / Pembuat' : 'Marketing'}
              </span>
              <span className="font-medium text-slate-700 break-words block text-[11px]">
                {workOrder.createdByName && workOrder.createdByName.toLowerCase() !== workOrder.marketingName?.toLowerCase()
                  ? `${workOrder.marketingName} (${workOrder.createdByName})`
                  : workOrder.marketingName}
              </span>
            </div>
          </div>

          {/* Designer Assignee */}
          <div className="flex items-center justify-between text-xs pt-0.5 flex-wrap gap-1">
            <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-500 shrink-0 text-[11px]">Desainer:</span>
              <span className="font-semibold text-slate-800 text-[11px] break-words">
                {workOrder.designerName ? (
                  <span className="text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">{workOrder.designerName}</span>
                ) : (
                  <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">Menunggu Antrian</span>
                )}
              </span>
            </div>
          </div>

          {/* Design Preview Thumbnail if available */}
          {workOrder.currentPreviewUrl && (
            <div 
              onClick={() => onOpenDetails(workOrder)}
              className="relative rounded-xl overflow-hidden border border-slate-200 h-28 bg-slate-900 group/img cursor-pointer"
            >
              <img 
                src={getDirectImageUrl(workOrder.currentPreviewUrl)} 
                alt="Preview Design" 
                className="w-full h-full object-cover group-hover/img:scale-105 transition duration-300 opacity-90 group-hover/img:opacity-100"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80';
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent flex items-end p-2 justify-between">
                <span className="text-[10px] font-medium text-white bg-black/60 backdrop-blur-md px-2 py-0.5 rounded flex items-center gap-1">
                  <ImageIcon className="w-3 h-3 text-indigo-300" />
                  Versi {workOrder.revisions?.length || 1}
                </span>
                {workOrder.fileLink && (
                  <a
                    href={workOrder.fileLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-[10px] font-medium text-indigo-200 hover:text-white bg-indigo-900/80 hover:bg-indigo-800 px-2 py-0.5 rounded flex items-center gap-1 transition"
                  >
                    <ExternalLink className="w-2.5 h-2.5" /> File Drive
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Feedback snippet if revision or approved */}
          {workOrder.clientFeedback && (
            <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 p-2 rounded-lg flex items-start gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <p className="line-clamp-2 text-[11px] font-medium">
                <span className="font-semibold">Feedback Klien:</span> "{workOrder.clientFeedback}"
              </p>
            </div>
          )}

          {/* Progress Bar */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-medium">
              <span className="text-slate-500">Progres Pengerjaan</span>
              <span className="font-bold text-slate-700">{workOrder.progressPercent}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div 
                className={`h-full transition-all duration-500 rounded-full ${statusInfo.progressColor}`}
                style={{ width: `${workOrder.progressPercent}%` }}
              />
            </div>
          </div>

          {/* Time Estimate & Deadline */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-1.5 text-xs text-slate-500 border-t border-slate-100">
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="shrink-0 text-[11px]">Target:</span>
              <span className={`font-semibold text-[11px] ${deadlineRemaining.isOverdue ? 'text-rose-600 font-bold' : deadlineRemaining.isNear ? 'text-amber-600' : 'text-slate-700'}`}>
                {deadlineRemaining.text}
              </span>
            </div>

            {workOrder.designerTimeEstimate && (
              <span className="text-[10px] text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded font-medium break-words" title={workOrder.designerTimeEstimate}>
                {workOrder.designerTimeEstimate}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Card Footer Actions */}
      <div className="p-3 bg-slate-50/90 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={() => onOpenDetails(workOrder)}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 transition flex items-center gap-1 shadow-2xs"
        >
          Detail Brief
        </button>

        {/* Primary Contextual Action Button */}
        {workOrder.status === 'IN_REVIEW' && (currentRole === 'MARKETING' || currentRole === 'SUPERVISOR' || currentRole === 'CLIENT') && (
          <button
            onClick={() => onOpenApprovalModal(workOrder)}
            className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 transition active:scale-95 ml-auto"
          >
            <FileCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Form Approval / Revisi</span>
          </button>
        )}

        {(workOrder.status === 'IN_PROGRESS' || workOrder.status === 'REVISION' || workOrder.status === 'IN_REVIEW') && (currentRole === 'DESIGNER' || currentRole === 'CONTENT_CREATOR' || currentRole === 'SUPERVISOR') && (
          <button
            onClick={() => onOpenSubmitDesignModal(workOrder)}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 transition active:scale-95 ml-auto"
            title="Upload atau Edit Link Preview Gambar & File Master"
          >
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{workOrder.currentPreviewUrl ? 'Edit Preview' : 'Upload Preview'}</span>
          </button>
        )}

        {workOrder.status === 'QUEUE' && (currentRole === 'DESIGNER' || currentRole === 'CONTENT_CREATOR' || currentRole === 'SUPERVISOR') && (
          <button
            onClick={() => onClaimSingleQueue(workOrder)}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm flex items-center gap-1.5 transition active:scale-95 ml-auto"
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Ambil Work Order Ini</span>
          </button>
        )}

        {workOrder.status === 'APPROVED' && (
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg flex items-center gap-1 ml-auto">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Finished
          </span>
        )}
      </div>
    </div>
  );
};
