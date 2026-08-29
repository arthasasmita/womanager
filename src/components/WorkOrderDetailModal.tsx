import React, { useState } from 'react';
import { 
  X, 
  Clock, 
  User, 
  Briefcase, 
  Calendar, 
  ExternalLink, 
  Image as ImageIcon, 
  MessageSquare, 
  Send, 
  CheckCircle2, 
  RotateCcw, 
  FileCheck, 
  Sparkles, 
  History, 
  Tag, 
  Edit, 
  Trash2, 
  Upload,
  Crown,
  GitFork,
  Plus,
  ArrowRight,
  ListTodo,
  Layers,
  ChevronRight,
  Link2,
  Paperclip,
  Copy,
  Check,
  Eye,
  Maximize2,
  Download,
  FolderOpen,
  Palette,
  FileText,
  Video,
  Globe
} from 'lucide-react';
import { WorkOrder, UserRole, WorkOrderStatus, UserAccount, ContentPlanItem, ContentPlanLinkItem } from '../types';
import { getStatusBadge, getPriorityBadge, formatDateIndonesian, getTimeRemaining, getDirectImageUrl, getProxiedImageUrl } from '../lib/formatters';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { findLinkedContentPlan } from '../lib/clientUtils';

interface WorkOrderDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  workOrder: WorkOrder | null;
  currentUserRole: UserRole;
  currentUser?: UserAccount | null;
  contentPlans?: ContentPlanItem[];
  onAddComment: (id: string, text: string, author: string, role: UserRole) => Promise<void>;
  onOpenApprovalModal: (wo: WorkOrder) => void;
  onOpenSubmitDesignModal: (wo: WorkOrder) => void;
  onClaimQueue: (wo: WorkOrder) => void;
  onUpdateStatus?: (id: string, newStatus: WorkOrderStatus) => void;
  onEditWorkOrder?: (wo: WorkOrder) => void;
  onDeleteWorkOrder?: (id: string) => void;
  authorName?: string;
  allWorkOrders?: WorkOrder[];
  onSelectWorkOrder?: (wo: WorkOrder) => void;
  onCreateChildWorkOrder?: (parentWO: WorkOrder) => void;
}

export const WorkOrderDetailModal: React.FC<WorkOrderDetailModalProps> = ({
  isOpen,
  onClose,
  workOrder,
  currentUserRole,
  currentUser,
  contentPlans = [],
  onAddComment,
  onOpenApprovalModal,
  onOpenSubmitDesignModal,
  onClaimQueue,
  onUpdateStatus,
  onEditWorkOrder,
  onDeleteWorkOrder,
  authorName = 'Pengguna',
  allWorkOrders = [],
  onSelectWorkOrder,
  onCreateChildWorkOrder
}) => {
  const [newCommentText, setNewCommentText] = useState('');
  const [commentAuthor, setCommentAuthor] = useState(authorName);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [activeTab, setActiveTab] = useState<'brief' | 'children' | 'preview' | 'comments' | 'history'>('brief');
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);
  const [childSearchQuery, setChildSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [activeLightboxImg, setActiveLightboxImg] = useState<{ url: string; label: string } | null>(null);

  const isClient = currentUserRole === 'CLIENT' || (currentUser?.role === 'CLIENT' && !currentUser?.isSuperAdmin);
  const effectiveTab = activeTab;

  const currentRole = currentUser?.role || currentUserRole;
  const activeAuthorName = commentAuthor || currentUser?.name || (
    currentRole === 'CLIENT' ? (currentUser?.companyName || workOrder?.clientName || 'Klien') :
    currentRole === 'MARKETING' ? (workOrder?.marketingName || 'Marketing') :
    currentRole === 'DESIGNER' ? (workOrder?.designerName || 'Designer') :
    'Pengguna'
  );

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab('brief');
      setChildSearchQuery('');
      const defaultName = currentUser?.name || (
        (currentUser?.role || currentUserRole) === 'CLIENT' 
          ? (currentUser?.companyName || workOrder?.clientName || 'Klien')
          : authorName !== 'Pengguna' ? authorName : 'Pengguna'
      );
      setCommentAuthor(defaultName);
    }
  }, [isOpen, workOrder?.id, currentUser, currentUserRole, authorName]);

  if (!isOpen || !workOrder) return null;

  const isParent = workOrder.orderType === 'PARENT';
  const isChild = workOrder.orderType === 'CHILD';

  // Compute related child work orders if this is a parent
  const childWorkOrders = allWorkOrders.filter(
    (w) => w.parentWorkOrderId === workOrder.id || (workOrder.childWorkOrderIds && workOrder.childWorkOrderIds.includes(w.id))
  );

  // If this is a child, find the parent work order and siblings
  const parentWorkOrder = isChild && workOrder.parentWorkOrderId
    ? allWorkOrders.find((w) => w.id === workOrder.parentWorkOrderId)
    : null;

  const siblingWorkOrders = isChild && workOrder.parentWorkOrderId
    ? allWorkOrders.filter((w) => w.parentWorkOrderId === workOrder.parentWorkOrderId && w.id !== workOrder.id)
    : [];

  const completedChildrenCount = childWorkOrders.filter((w) => w.status === 'APPROVED').length;
  const inProgressChildrenCount = childWorkOrders.filter((w) => w.status === 'IN_PROGRESS' || w.status === 'REVISION').length;
  const inReviewChildrenCount = childWorkOrders.filter((w) => w.status === 'IN_REVIEW').length;
  const queueChildrenCount = childWorkOrders.filter((w) => w.status === 'QUEUE').length;
  const targetCount = workOrder.targetChildCount || workOrder.childCount || childWorkOrders.length || 1;
  const calculatedProgressPercent = childWorkOrders.length > 0 
    ? Math.min(100, Math.round((completedChildrenCount / targetCount) * 100))
    : (workOrder.progressPercent || 0);

  const filteredChildren = childWorkOrders.filter((c) => {
    if (!childSearchQuery.trim()) return true;
    const q = childSearchQuery.toLowerCase();
    return (
      c.projectName.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      (c.designerName && c.designerName.toLowerCase().includes(q))
    );
  });

  const statusInfo = getStatusBadge(workOrder.status);
  const priorityInfo = getPriorityBadge(workOrder.priority);
  const timeRemaining = getTimeRemaining(workOrder.targetDeadline);

  // Permission check: Order creator (Marketing), Supervisor, or Super Admin can edit/delete
  const currentEffectiveRole = currentUser?.role || currentUserRole;
  const isDesignerUser = currentEffectiveRole === 'DESIGNER' && !currentUser?.isSuperAdmin;
  const cleanCurrentName = (currentUser?.name || authorName || '').trim().toLowerCase();
  const cleanMarketingName = (workOrder?.marketingName || '').trim().toLowerCase();
  const isCreator = !isDesignerUser && !!(
    workOrder &&
    workOrder.marketingName &&
    (
      cleanCurrentName === cleanMarketingName ||
      cleanCurrentName.includes(cleanMarketingName) ||
      cleanMarketingName.includes(cleanCurrentName) ||
      (currentUser?.username && cleanMarketingName.includes(currentUser.username.toLowerCase())) ||
      currentEffectiveRole === 'MARKETING'
    )
  );
  const isSuperAdminOrSupervisor = !!(
    currentUser?.isSuperAdmin || 
    currentUser?.role === 'SUPERVISOR' || 
    currentUserRole === 'SUPERVISOR'
  );
  const canEditOrDelete = !isDesignerUser && (isCreator || isSuperAdminOrSupervisor || currentEffectiveRole === 'MARKETING');

  const handleExecuteDelete = async () => {
    if (!onDeleteWorkOrder || !workOrder) return;
    setIsDeletingOrder(true);
    try {
      await onDeleteWorkOrder(workOrder.id);
      setIsConfirmDeleteOpen(false);
      onClose();
    } catch (err) {
      console.error('Failed to delete work order', err);
    } finally {
      setIsDeletingOrder(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;

    const realAuthorName = activeAuthorName || 'Pengguna';
    const realRole = currentUser?.role || currentUserRole;

    setIsSubmittingComment(true);
    try {
      await onAddComment(
        workOrder.id,
        newCommentText.trim(),
        realAuthorName,
        realRole
      );
      setNewCommentText('');
    } catch (err) {
      console.error('Failed to post comment:', err);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Find linked content plan strictly matching client and ID (prevents cross-client collision)
  const linkedPlan = findLinkedContentPlan(workOrder, contentPlans);

  // Collect all links from work order & content plan & brief text
  const allLinks: { id: string; title: string; url: string; source: string }[] = [];
  const seenUrls = new Set<string>();

  const registerLink = (url: string | undefined, title?: string, source: string = 'Rencana Konten') => {
    if (!url || typeof url !== 'string') return;
    const cleanUrl = url.trim();
    if (!cleanUrl || !cleanUrl.startsWith('http') || seenUrls.has(cleanUrl)) return;
    seenUrls.add(cleanUrl);
    allLinks.push({
      id: `link-${seenUrls.size}`,
      title: title || 'Tautan Aset',
      url: cleanUrl,
      source
    });
  };

  // 1. Direct assetLinks
  if (workOrder.assetLinks && Array.isArray(workOrder.assetLinks)) {
    workOrder.assetLinks.forEach(l => registerLink(l.url, l.title, 'Aset Work Order'));
  }

  // 2. Links from linked content plan
  if (linkedPlan?.links && Array.isArray(linkedPlan.links)) {
    linkedPlan.links.forEach(l => registerLink(l.url, l.title, 'Rencana Konten'));
  }
  if (linkedPlan?.link) {
    registerLink(linkedPlan.link, 'Link Utama / Brief Plan', 'Rencana Konten');
  }

  // 3. Work order fileLink
  if (workOrder.fileLink) {
    registerLink(workOrder.fileLink, 'File Master Desain (Drive / Figma)', 'Work Order');
  }

  // 4. Auto-extract any URLs from briefDetails
  if (workOrder.briefDetails) {
    const urlMatches = workOrder.briefDetails.match(/https?:\/\/[^\s)\]">]+/g);
    if (urlMatches) {
      urlMatches.forEach(extractedUrl => {
        const clean = extractedUrl.replace(/[.,;)]+$/, '');
        registerLink(clean, 'Tautan dalam Brief', 'Teks Brief');
      });
    }
  }

  // Collect all reference images
  const allImages: { url: string; label: string }[] = [];
  const seenImgs = new Set<string>();
  const registerImg = (url: string | undefined, label: string) => {
    if (!url || typeof url !== 'string') return;
    const clean = url.trim();
    if (!clean || seenImgs.has(clean)) return;
    seenImgs.add(clean);
    allImages.push({ url: clean, label });
  };

  if (workOrder.referenceImages && Array.isArray(workOrder.referenceImages)) {
    workOrder.referenceImages.forEach((img, idx) => registerImg(img, `Referensi WO #${idx + 1}`));
  }
  if (linkedPlan?.imageReferences && Array.isArray(linkedPlan.imageReferences)) {
    linkedPlan.imageReferences.forEach((img, idx) => registerImg(img, `Referensi Konten #${idx + 1}`));
  }

  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const getLinkTypeInfo = (url: string) => {
    const lower = url.toLowerCase();
    if (lower.includes('drive.google.com') || lower.includes('dropbox.com') || lower.includes('box.com') || lower.includes('onedrive.live.com')) {
      return { label: 'Cloud Storage / Drive', icon: FolderOpen, color: 'text-amber-600 bg-amber-50 border-amber-200' };
    }
    if (lower.includes('figma.com') || lower.includes('canva.com') || lower.includes('adobe.com') || lower.includes('freepik.com') || lower.includes('pinterest.com') || lower.includes('behance.net') || lower.includes('dribbble.com')) {
      return { label: 'Desain / Asset Grafis', icon: Palette, color: 'text-purple-600 bg-purple-50 border-purple-200' };
    }
    if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('tiktok.com') || lower.includes('instagram.com/reel') || lower.includes('vimeo.com')) {
      return { label: 'Video / Motion Reference', icon: Video, color: 'text-rose-600 bg-rose-50 border-rose-200' };
    }
    if (lower.includes('docs.google.com') || lower.includes('notion.so') || lower.includes('sheets.google.com') || lower.includes('trello.com') || lower.includes('clickup.com') || lower.includes('airtable.com')) {
      return { label: 'Dokumen / Brief Online', icon: FileText, color: 'text-sky-600 bg-sky-50 border-sky-200' };
    }
    return { label: 'Tautan / Website', icon: Globe, color: 'text-indigo-600 bg-indigo-50 border-indigo-200' };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-4 sm:my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 sm:px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${priorityInfo.badge}`}>
                {priorityInfo.label}
              </span>
              <span className="text-xs font-mono text-slate-300 font-semibold bg-slate-800 px-2 py-0.5 rounded border border-slate-700">{workOrder.id}</span>
              
              {isParent && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40 flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                  WO INDUK (MASTER)
                </span>
              )}

              {isChild && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                  <GitFork className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  WO ANAK (SUB-TASK)
                </span>
              )}

              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border flex items-center gap-1 ${statusInfo.color}`}>
                <span className={`w-2 h-2 rounded-full shrink-0 ${statusInfo.dot}`} />
                <span>{statusInfo.label}</span>
              </span>

              {(workOrder.editCount || 0) > 0 && (
                <span className="px-2 py-0.5 text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full flex items-center gap-1">
                  <Edit className="w-3 h-3 shrink-0" /> Diedit {workOrder.editCount}x
                </span>
              )}

              {/* Direct Status Switcher for Super Admin / Supervisor */}
              {isSuperAdminOrSupervisor && onUpdateStatus && (
                <select
                  value={workOrder.status}
                  onChange={(e) => onUpdateStatus(workOrder.id, e.target.value as WorkOrderStatus)}
                  className="bg-slate-800 text-slate-200 border border-slate-700 text-[11px] font-semibold rounded-lg px-2 py-1 outline-none hover:bg-slate-700 transition cursor-pointer"
                  title="Ubah Status Work Order Langsung (Super Admin)"
                >
                  <option value="QUEUE">Antrian (QUEUE)</option>
                  <option value="IN_PROGRESS">Dalam Pengerjaan (IN_PROGRESS)</option>
                  <option value="IN_REVIEW">Menunggu Review (IN_REVIEW)</option>
                  <option value="REVISION">Perlu Revisi (REVISION)</option>
                  <option value="APPROVED">Disetujui (APPROVED)</option>
                </select>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white mt-2 break-words leading-snug">{workOrder.projectName}</h2>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 sm:px-6 gap-2 pt-2 overflow-x-auto shrink-0 z-10 sticky top-0">
          <button
            onClick={() => setActiveTab('brief')}
            className={`px-3 sm:px-4 py-2 text-xs font-bold border-b-2 transition whitespace-nowrap ${
              effectiveTab === 'brief'
                ? 'border-indigo-600 text-indigo-600 bg-white rounded-t-lg shadow-sm'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Detail Brief & Metadata
          </button>

          {/* Dedicated Tab for Parent Work Order */}
          {isParent && (
            <button
              onClick={() => setActiveTab('children')}
              className={`px-3 sm:px-4 py-2 text-xs font-bold border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
                effectiveTab === 'children'
                  ? 'border-purple-600 text-purple-700 bg-white rounded-t-lg shadow-sm'
                  : 'border-transparent text-slate-500 hover:text-purple-700'
              }`}
            >
              <Crown className="w-3.5 h-3.5 text-purple-600" />
              <span>Daftar WO Anak Terkait</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-purple-100 text-purple-800 font-bold border border-purple-200">
                {childWorkOrders.length} / {targetCount}
              </span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('preview')}
            className={`px-3 sm:px-4 py-2 text-xs font-bold border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
              effectiveTab === 'preview'
                ? 'border-indigo-600 text-indigo-600 bg-white rounded-t-lg shadow-sm'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Hasil Design ({workOrder.revisions?.length || (workOrder.currentPreviewUrl ? 1 : 0)})
          </button>

          <button
            onClick={() => setActiveTab('comments')}
            className={`px-3 sm:px-4 py-2 text-xs font-bold border-b-2 transition flex items-center gap-1.5 whitespace-nowrap ${
              effectiveTab === 'comments'
                ? 'border-indigo-600 text-indigo-600 bg-white rounded-t-lg shadow-sm'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Diskusi & Komentar ({workOrder.comments?.length || 0})
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 min-h-0">
          {effectiveTab === 'brief' && (
            <div className="space-y-4">
              {/* Parent Hierarchy Card & Interactive Children List Quickview */}
              {isParent && (
                <div className="p-4 bg-gradient-to-br from-purple-50 via-white to-purple-50/50 border border-purple-200 rounded-2xl space-y-3.5 text-xs shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-purple-600 text-white shadow">
                        <Crown className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-purple-950 text-sm">Work Order Induk (Master Campaign Plan)</h4>
                        <p className="text-[11px] text-purple-700">
                          {childWorkOrders.length} dari {targetCount} konten anak telah terdaftar ({completedChildrenCount} konten selesai)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {onCreateChildWorkOrder && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onCreateChildWorkOrder(workOrder);
                          }}
                          className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center gap-1.5 active:scale-95"
                        >
                          <Plus className="w-3.5 h-3.5" /> + Tambah WO Anak
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab('children')}
                        className="px-3 py-1.5 bg-purple-100 hover:bg-purple-200 text-purple-900 font-semibold text-xs rounded-xl transition flex items-center gap-1"
                      >
                        Lihat Semua ({childWorkOrders.length}) <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar of Master Campaign */}
                  <div className="space-y-1.5 bg-white p-3 rounded-xl border border-purple-100">
                    <div className="flex justify-between items-center text-xs font-bold">
                      <span className="text-purple-900 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-purple-600" />
                        Progres Kampanye Induk: {calculatedProgressPercent}%
                      </span>
                      <span className="text-purple-700">
                        {completedChildrenCount} / {targetCount} Konten Disetujui
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-purple-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-purple-600 to-indigo-600 rounded-full transition-all duration-500"
                        style={{ width: `${calculatedProgressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Quick Preview List of Child Work Orders */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                        <GitFork className="w-3.5 h-3.5 text-purple-600" />
                        Daftar Konten / Sub-Task Terkait ({childWorkOrders.length})
                      </span>
                      {childWorkOrders.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('children')}
                          className="text-[11px] text-purple-600 hover:underline font-semibold"
                        >
                          Buka Tab Lengkap ({childWorkOrders.length} konten) ➔
                        </button>
                      )}
                    </div>

                    {childWorkOrders.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {childWorkOrders.slice(0, 4).map((child) => {
                          const childStatus = getStatusBadge(child.status);
                          return (
                            <div
                              key={child.id}
                              onClick={() => {
                                if (onSelectWorkOrder) onSelectWorkOrder(child);
                              }}
                              className="p-2.5 bg-white hover:bg-purple-50/80 border border-slate-200 hover:border-purple-300 rounded-xl transition cursor-pointer flex items-center justify-between gap-2 group"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                                    {child.id}
                                  </span>
                                  <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${childStatus.color}`}>
                                    {childStatus.label}
                                  </span>
                                </div>
                                <h5 className="font-bold text-slate-800 text-xs mt-0.5 truncate group-hover:text-purple-700 transition">
                                  {child.projectName}
                                </h5>
                                <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                                  <span>{child.category}</span>
                                  <span>•</span>
                                  <span>{child.designerName || 'Belum Diambil'}</span>
                                </div>
                              </div>

                              <button
                                type="button"
                                className="p-1 rounded-lg text-slate-400 group-hover:text-purple-600 group-hover:bg-purple-100 transition shrink-0"
                                title="Buka Detail WO Anak Ini"
                              >
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-4 bg-white rounded-xl border border-dashed border-purple-200 text-center space-y-2">
                        <p className="text-xs text-slate-500">
                          Belum ada Work Order Anak yang dibuat untuk kampanye master ini.
                        </p>
                        {onCreateChildWorkOrder && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onCreateChildWorkOrder(workOrder);
                            }}
                            className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-lg inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> Buat Work Order Anak Pertama
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Child Work Order Banner & Parent Switcher */}
              {isChild && (
                <div className="p-4 bg-gradient-to-br from-amber-50 via-white to-amber-50/50 border border-amber-200 rounded-2xl space-y-2.5 text-xs shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-amber-500 text-white shadow">
                        <GitFork className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-bold text-amber-950 block">Work Order Anak (Sub-Task Kampanye)</span>
                        <p className="text-[11px] text-amber-800">
                          Bagian dari Master Campaign: <strong className="text-amber-950">[{workOrder.parentWorkOrderId}] {workOrder.parentWorkOrderTitle || parentWorkOrder?.projectName || 'Master Plan'}</strong>
                        </p>
                      </div>
                    </div>

                    {parentWorkOrder && onSelectWorkOrder && (
                      <button
                        type="button"
                        onClick={() => onSelectWorkOrder(parentWorkOrder)}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center gap-1.5 active:scale-95"
                      >
                        <Crown className="w-3.5 h-3.5" /> Buka Work Order Induk
                      </button>
                    )}
                  </div>

                  {/* Sibling List quick jump */}
                  {siblingWorkOrders.length > 0 && onSelectWorkOrder && (
                    <div className="pt-2 border-t border-amber-100 flex items-center gap-1.5 overflow-x-auto pb-1">
                      <span className="text-[10px] font-bold uppercase text-amber-800 whitespace-nowrap">
                        Konten Lain ({siblingWorkOrders.length}):
                      </span>
                      {siblingWorkOrders.map((sib) => (
                        <button
                          key={sib.id}
                          type="button"
                          onClick={() => onSelectWorkOrder(sib)}
                          className="px-2 py-0.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg text-[10px] font-semibold whitespace-nowrap transition"
                          title={sib.projectName}
                        >
                          {sib.id}: {sib.projectName.slice(0, 18)}...
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Client & Metadata Info Grid */}
              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border text-xs">
                <div className="min-w-0">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Nama Klien</span>
                  <span className="font-bold text-slate-800 break-words block text-xs sm:text-[13px]">{workOrder.clientName}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Marketing PIC</span>
                  <span className="font-semibold text-slate-700 break-words block text-xs sm:text-[13px]">{workOrder.marketingName}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Desainer Assigned</span>
                  <span className="font-bold text-indigo-700 break-words block text-xs sm:text-[13px]">{workOrder.designerName || 'Belum Diambil'}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Kategori</span>
                  <span className="font-semibold text-slate-800 break-words block text-xs sm:text-[13px]">{workOrder.category}</span>
                </div>
              </div>

              {/* Progress & Estimates */}
              <div className="bg-indigo-50/70 border border-indigo-100 p-3.5 rounded-xl space-y-2 text-xs">
                <div className="flex flex-wrap justify-between items-center gap-1 font-bold">
                  <span className="text-indigo-900">
                    Progres Work Order: {isParent ? calculatedProgressPercent : workOrder.progressPercent}%
                  </span>
                  <span className="text-slate-600">Target: {formatDateIndonesian(workOrder.targetDeadline)}</span>
                </div>
                <div className="w-full h-2 bg-indigo-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                    style={{ width: `${isParent ? calculatedProgressPercent : workOrder.progressPercent}%` }}
                  />
                </div>
                {workOrder.designerTimeEstimate && (
                  <div className="text-[11px] text-indigo-800 font-medium pt-1 break-words">
                    <Clock className="w-3.5 h-3.5 inline mr-1 text-indigo-600 shrink-0" />
                    Komitmen Desainer: <span className="font-semibold">{workOrder.designerTimeEstimate}</span>
                  </div>
                )}
              </div>

              {/* Rincian Brief */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Rincian Detail Brief & Instruksi Pengerjaan
                </h3>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed break-words overflow-x-auto">
                  {workOrder.briefDetails}
                </div>
              </div>

              {/* Lampiran Link & File / Referensi Gambar dari Konten Plan */}
              {(allLinks.length > 0 || allImages.length > 0 || linkedPlan) && (
                <div className="p-4 bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/60 border border-indigo-200/90 rounded-2xl space-y-3.5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-sm shrink-0">
                        <Paperclip className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="font-bold text-indigo-950 text-sm flex flex-wrap items-center gap-2">
                          Lampiran Link & File Aset
                          {linkedPlan && (
                            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100/90 px-2 py-0.5 rounded-full border border-indigo-200">
                              Dari Rencana Konten
                            </span>
                          )}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {allLinks.length} Tautan Terlampir • {allImages.length} Referensi Gambar
                        </p>
                      </div>
                    </div>

                    {allLinks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const allText = allLinks.map(l => `${l.title}: ${l.url}`).join('\n');
                          navigator.clipboard.writeText(allText);
                          setCopiedUrl('__ALL__');
                          setTimeout(() => setCopiedUrl(null), 2000);
                        }}
                        className="px-2.5 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-xs rounded-xl transition flex items-center gap-1.5 shadow-xs"
                      >
                        {copiedUrl === '__ALL__' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" /> Semua Link Tersalin!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Salin Semua Link
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Content Plan Source Metadata Card if linked */}
                  {linkedPlan && (
                    <div className="p-3 bg-white rounded-xl border border-indigo-100 text-xs space-y-1.5 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5 break-words">
                          <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          Rencana Konten: [{linkedPlan.id}] {linkedPlan.titleTopic}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-bold text-[10px] rounded-md border border-indigo-200">
                            {linkedPlan.platform}
                          </span>
                          {linkedPlan.pillar && (
                            <span className="px-2 py-0.5 bg-purple-50 text-purple-700 font-semibold text-[10px] rounded-md border border-purple-200">
                              {linkedPlan.pillar}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-0.5">
                        {(linkedPlan.designerOrCreator || linkedPlan.createdByName) && (
                          <span>PIC / Kreator: <strong className="text-slate-800">{linkedPlan.designerOrCreator || linkedPlan.createdByName}</strong></span>
                        )}
                        {linkedPlan.publishDate && (
                          <span>Jadwal Tayang: <strong className="text-slate-800">{linkedPlan.publishDate}</strong></span>
                        )}
                        {linkedPlan.status && (
                          <span>Status: <strong className="text-slate-800">{linkedPlan.status}</strong></span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Links List */}
                  {allLinks.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
                        Daftar Tautan Aset & Dokumen ({allLinks.length}):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {allLinks.map((item, idx) => {
                          const typeInfo = getLinkTypeInfo(item.url);
                          const IconComp = typeInfo.icon;
                          const isThisCopied = copiedUrl === item.url;

                          return (
                            <div
                              key={idx}
                              className="p-3 bg-white border border-slate-200 hover:border-indigo-300 rounded-xl transition flex flex-col justify-between gap-2 shadow-2xs hover:shadow-sm"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div className={`p-2 rounded-lg border shrink-0 ${typeInfo.color}`}>
                                  <IconComp className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-bold text-slate-800 text-xs break-words" title={item.title}>
                                      {item.title}
                                    </span>
                                    <span className="text-[9px] font-medium text-slate-500 shrink-0 bg-slate-100 px-1.5 py-0.5 rounded">
                                      {item.source}
                                    </span>
                                  </div>
                                  <a
                                    href={item.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-indigo-600 hover:text-indigo-800 text-[11px] font-mono hover:underline break-all block mt-0.5 leading-snug"
                                    title={item.url}
                                  >
                                    {item.url}
                                  </a>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between pt-2 border-t border-slate-100 text-[10px] gap-1.5">
                                <span className="text-slate-400 font-medium">{typeInfo.label}</span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyLink(item.url)}
                                    className={`px-2.5 py-1 rounded-lg font-semibold transition flex items-center gap-1 text-[11px] ${
                                      isThisCopied
                                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                    }`}
                                    title="Salin Link ke Clipboard"
                                  >
                                    {isThisCopied ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" /> Tersalin
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" /> Salin
                                      </>
                                    )}
                                  </button>
                                  <a
                                    href={item.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold transition flex items-center gap-1 text-[11px] shadow-2xs"
                                  >
                                    Buka <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Images Gallery */}
                  {allImages.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block">
                        File / Gambar Referensi Visual ({allImages.length}):
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                        {allImages.map((img, idx) => (
                          <div
                            key={idx}
                            onClick={() => setActiveLightboxImg(img)}
                            className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-900 aspect-square cursor-pointer shadow-2xs hover:shadow-md transition"
                            title="Klik untuk memperbesar gambar"
                          >
                            <img
                              src={getDirectImageUrl(img.url)}
                              alt={img.label}
                              referrerPolicy="no-referrer"
                              crossOrigin="anonymous"
                              className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              onError={(e) => {
                                const direct = getDirectImageUrl(img.url);
                                if (!direct.startsWith('/api/proxy-image') && !direct.startsWith('data:')) {
                                  e.currentTarget.src = getProxiedImageUrl(direct);
                                } else {
                                  e.currentTarget.style.display = 'none';
                                }
                              }}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition flex flex-col justify-between p-2">
                              <span className="self-end bg-black/60 backdrop-blur-xs text-white p-1 rounded-md">
                                <Maximize2 className="w-3 h-3" />
                              </span>
                              <span className="text-[9px] text-white font-medium truncate">
                                {img.label}
                              </span>
                            </div>
                            <span className="absolute bottom-1 left-1 bg-black/70 backdrop-blur-xs text-[9px] font-bold text-white px-1.5 py-0.5 rounded group-hover:opacity-0 transition">
                              #{idx + 1}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Feedback Summary if available */}
              {(workOrder.clientFeedback || workOrder.marketingFeedback) && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Evaluasi & Feedback</h3>
                  {workOrder.clientFeedback && (
                    <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl">
                      <span className="font-bold block mb-0.5">Feedback Klien:</span>
                      <p>"{workOrder.clientFeedback}"</p>
                    </div>
                  )}
                  {workOrder.marketingFeedback && (
                    <div className="p-3 bg-purple-50 border border-purple-200 text-purple-900 text-xs rounded-xl">
                      <span className="font-bold block mb-0.5">Catatan Marketing:</span>
                      <p>"{workOrder.marketingFeedback}"</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* DEDICATED TAB: LIST OF CHILD WORK ORDERS */}
          {isParent && effectiveTab === 'children' && (
            <div className="space-y-4">
              {/* Header Stats Bar */}
              <div className="bg-purple-900 text-white p-4 rounded-2xl shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-purple-300 text-xs uppercase font-bold tracking-wider">
                      Master Campaign: [{workOrder.id}] {workOrder.projectName}
                    </span>
                    <h3 className="text-base font-bold">Daftar Konten & Work Order Anak Terkait</h3>
                  </div>

                  {onCreateChildWorkOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateChildWorkOrder(workOrder);
                      }}
                      className="px-4 py-2 bg-purple-500 hover:bg-purple-400 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1.5 active:scale-95"
                    >
                      <Plus className="w-4 h-4" /> Tambah Work Order Anak Baru
                    </button>
                  )}
                </div>

                {/* Micro Stats Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-purple-800/80 text-xs">
                  <div className="bg-purple-800/50 p-2 rounded-xl">
                    <span className="text-purple-300 block text-[10px]">Target Total Konten</span>
                    <span className="text-lg font-bold text-white">{targetCount} Konten</span>
                  </div>
                  <div className="bg-purple-800/50 p-2 rounded-xl">
                    <span className="text-purple-300 block text-[10px]">Konten Terbuat</span>
                    <span className="text-lg font-bold text-white">{childWorkOrders.length} WO</span>
                  </div>
                  <div className="bg-emerald-950/60 border border-emerald-500/30 p-2 rounded-xl">
                    <span className="text-emerald-300 block text-[10px]">Selesai (Approved)</span>
                    <span className="text-lg font-bold text-emerald-400">{completedChildrenCount} Konten</span>
                  </div>
                  <div className="bg-amber-950/60 border border-amber-500/30 p-2 rounded-xl">
                    <span className="text-amber-300 block text-[10px]">Dalam Proses / Antrian</span>
                    <span className="text-lg font-bold text-amber-400">
                      {inProgressChildrenCount + inReviewChildrenCount + queueChildrenCount} Konten
                    </span>
                  </div>
                </div>
              </div>

              {/* Search & Filter */}
              {childWorkOrders.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    placeholder="Cari judul konten, ID, desainer, atau kategori..."
                    value={childSearchQuery}
                    onChange={(e) => setChildSearchQuery(e.target.value)}
                    className="w-full sm:w-80 px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <span className="text-xs text-slate-500 whitespace-nowrap">
                    Menampilkan <strong>{filteredChildren.length}</strong> dari {childWorkOrders.length} konten
                  </span>
                </div>
              )}

              {/* Children List */}
              {filteredChildren.length > 0 ? (
                <div className="space-y-3">
                  {filteredChildren.map((child) => {
                    const childStatus = getStatusBadge(child.status);
                    const childPriority = getPriorityBadge(child.priority);
                    const childDeadline = getTimeRemaining(child.targetDeadline);

                    return (
                      <div
                        key={child.id}
                        onClick={() => {
                          if (onSelectWorkOrder) onSelectWorkOrder(child);
                        }}
                        className="p-4 bg-slate-50 hover:bg-purple-50/50 border border-slate-200 hover:border-purple-300 rounded-2xl transition cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 group"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {child.currentPreviewUrl ? (
                            <img
                              src={getDirectImageUrl(child.currentPreviewUrl)}
                              alt="Preview"
                              className="w-14 h-14 object-cover rounded-xl border border-slate-200 shrink-0 bg-slate-900"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-purple-100/70 border border-purple-200 flex flex-col items-center justify-center shrink-0 text-purple-700">
                              <GitFork className="w-6 h-6" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-mono font-bold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                {child.id}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${childStatus.color}`}>
                                {childStatus.label}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${childPriority.badge}`}>
                                {childPriority.label}
                              </span>
                              <span className="text-[10px] text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                {child.category}
                              </span>
                            </div>

                            <h4 className="font-bold text-slate-800 text-sm group-hover:text-purple-700 transition line-clamp-1">
                              {child.projectName}
                            </h4>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              <span className="flex items-center gap-1">
                                <User className="w-3.5 h-3.5 text-slate-400" />
                                Desainer: <strong className="text-slate-700">{child.designerName || 'Belum Diambil'}</strong>
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                Deadline: <span className={childDeadline.isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}>{childDeadline.text}</span>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-end justify-between w-full sm:w-auto gap-2 shrink-0">
                          <div className="text-right sm:block hidden">
                            <span className="text-[10px] text-slate-400 font-semibold uppercase block">Progres</span>
                            <span className="text-xs font-bold text-purple-900">{child.progressPercent}%</span>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onSelectWorkOrder) onSelectWorkOrder(child);
                            }}
                            className="px-3.5 py-1.5 bg-white group-hover:bg-purple-600 group-hover:text-white text-purple-700 border border-purple-200 group-hover:border-purple-600 font-bold text-xs rounded-xl transition flex items-center gap-1 shadow-sm"
                          >
                            Buka Detail WO <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-10 bg-slate-50 rounded-2xl border border-dashed border-purple-200 text-center space-y-3">
                  <GitFork className="w-10 h-10 mx-auto text-purple-400" />
                  <h4 className="font-bold text-slate-800 text-sm">
                    {childSearchQuery ? 'Tidak ada konten anak yang cocok dengan pencarian.' : 'Belum ada Work Order Anak'}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {childSearchQuery 
                      ? 'Coba gunakan kata kunci pencarian yang lain.' 
                      : 'Buat Work Order Anak untuk setiap feed, carousel, reels, atau aset desain spesifik di bawah payung Master Campaign ini.'}
                  </p>
                  {onCreateChildWorkOrder && !childSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateChildWorkOrder(workOrder);
                      }}
                      className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 shadow transition active:scale-95"
                    >
                      <Plus className="w-4 h-4" /> + Tambah Work Order Anak Baru
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'preview' && (
            <div className="space-y-4">
              {workOrder.currentPreviewUrl ? (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 flex flex-col items-center justify-center p-2 sm:p-4 min-h-[220px] max-h-[460px]">
                    <img 
                      src={getDirectImageUrl(workOrder.currentPreviewUrl)} 
                      alt="Hasil Design" 
                      className="max-h-[420px] max-w-full w-auto h-auto object-contain rounded-lg shadow-lg" 
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        const parent = e.currentTarget.parentElement;
                        if (parent && !parent.querySelector('.img-err-msg')) {
                          const errDiv = document.createElement('div');
                          errDiv.className = 'img-err-msg p-6 text-center text-amber-300 text-xs space-y-2';
                          errDiv.innerHTML = `
                            <p class="font-bold text-amber-200 text-sm">⚠️ Gambar Preview Tidak Dapat Dimuat Langsung</p>
                            <p class="text-slate-300">Link yang dimasukkan bukan link gambar langsung (.png/.jpg), melainkan link halaman web viewer (misal <code>ibb.co</code> atau <code>ibb.co.com</code>).</p>
                            <div class="mt-3 p-3 bg-slate-800/80 rounded-xl text-left text-[11px] text-slate-300 space-y-1 border border-slate-700">
                              <p class="font-bold text-indigo-300">Cara dapat Direct Link di ImgBB:</p>
                              <p>1. Buka halaman ImgBB tempat Anda upload.</p>
                              <p>2. Di bagian <b>Embed codes</b>, pilih <b>Direct links</b>.</p>
                              <p>3. Salin link yang berawalan <code>https://i.ibb.co/...</code> dan berakhiran <code>.png</code> / <code>.jpg</code>.</p>
                            </div>
                            <a href="${workOrder.currentPreviewUrl}" target="_blank" rel="noreferrer" class="inline-block mt-2 text-indigo-400 hover:underline font-semibold">
                              🔗 Klik di sini untuk membuka link di tab baru
                            </a>
                          `;
                          parent.appendChild(errDiv);
                        }
                      }}
                    />
                  </div>

                  {workOrder.fileLink && (
                    <div className="p-3 bg-slate-50 border rounded-xl flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">File Master / Link Drive:</span>
                      <a
                        href={workOrder.fileLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Buka Link File
                      </a>
                    </div>
                  )}

                  {(currentUserRole === 'DESIGNER' || currentUserRole === 'CONTENT_CREATOR' || currentUserRole === 'SUPERVISOR' || currentUserRole === 'MARKETING' || currentUser?.isSuperAdmin) && (
                    <div className="pt-2 flex justify-end">
                      <button
                        onClick={() => { onClose(); onOpenSubmitDesignModal(workOrder); }}
                        className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1.5"
                        title="Ganti atau perbarui link preview gambar atau link file master"
                      >
                        <Edit className="w-3.5 h-3.5" /> Edit / Ganti Link Preview & File
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 bg-slate-50 rounded-2xl border border-dashed space-y-3">
                  <ImageIcon className="w-10 h-10 mx-auto opacity-50 text-slate-400" />
                  <p className="text-xs font-medium text-slate-600">Belum ada preview hasil desain yang diunggah.</p>
                  {(currentUserRole === 'DESIGNER' || currentUserRole === 'CONTENT_CREATOR' || currentUserRole === 'SUPERVISOR' || currentUserRole === 'MARKETING' || currentUser?.isSuperAdmin) && (
                    <button
                      onClick={() => { onClose(); onOpenSubmitDesignModal(workOrder); }}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow transition inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-4 h-4" /> Upload Preview Desain
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'comments' && (
            <div className="space-y-4">
              {/* Comments Feed */}
              <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                {workOrder.comments && workOrder.comments.length > 0 ? (
                  workOrder.comments.map((comment) => (
                    <div key={comment.id} className={`p-3 rounded-xl border text-xs space-y-1 ${
                      comment.type === 'revision_note' 
                        ? 'bg-rose-50 border-rose-200 text-rose-900' 
                        : comment.type === 'approval_note'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}>
                      <div className="flex items-center justify-between font-bold">
                        <span className="flex items-center gap-1.5">
                          {comment.author}
                          <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-slate-200 text-slate-700">
                            {comment.role}
                          </span>
                        </span>
                        <span className="text-[10px] text-slate-400 font-normal">
                          {formatDateIndonesian(comment.timestamp)}
                        </span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{comment.text}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 text-center py-4">Belum ada komentar.</p>
                )}
              </div>

              {/* Add Comment Input Form */}
              <form onSubmit={handleCommentSubmit} className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                  <span>
                    Mengirim tanggapan sebagai:{' '}
                    <strong className="text-slate-800 font-bold">{activeAuthorName}</strong>
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {currentRole}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    placeholder={`Tuliskan tanggapan sebagai ${activeAuthorName}...`}
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isSubmittingComment}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1 shrink-0 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" /> Kirim
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200 bg-white border border-slate-200 sm:border-transparent rounded-xl transition"
            >
              Tutup
            </button>

            {/* Edit Button */}
            {onEditWorkOrder && canEditOrDelete && (
              <button
                onClick={() => { onClose(); onEditWorkOrder(workOrder); }}
                className="px-3.5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition flex items-center gap-1.5"
                title="Edit data Work Order (Hanya Pembuat Order / Super Admin)"
              >
                <Edit className="w-3.5 h-3.5 text-slate-600 shrink-0" /> Edit Form
              </button>
            )}

            {/* Delete Button */}
            {onDeleteWorkOrder && canEditOrDelete && (
              <button
                type="button"
                onClick={() => setIsConfirmDeleteOpen(true)}
                className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl transition flex items-center gap-1.5 active:scale-95"
                title="Hapus Work Order dari sistem"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" /> Hapus
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end">
            {workOrder.status === 'IN_REVIEW' && (currentUserRole === 'MARKETING' || currentUserRole === 'SUPERVISOR' || currentUserRole === 'CLIENT') && (
              <button
                onClick={() => { onClose(); onOpenApprovalModal(workOrder); }}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1.5 w-full sm:w-auto justify-center"
              >
                <FileCheck className="w-4 h-4 shrink-0" /> Buka Form Approval
              </button>
            )}

            {(workOrder.status === 'IN_PROGRESS' || workOrder.status === 'REVISION' || workOrder.status === 'IN_REVIEW') && (currentUserRole === 'DESIGNER' || currentUserRole === 'CONTENT_CREATOR' || currentUserRole === 'SUPERVISOR' || currentUser?.isSuperAdmin) && (
              <button
                onClick={() => { onClose(); onOpenSubmitDesignModal(workOrder); }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1.5 w-full sm:w-auto justify-center"
              >
                <ImageIcon className="w-4 h-4 shrink-0" /> {workOrder.currentPreviewUrl ? 'Edit / Ganti Preview Desain' : 'Upload Hasil Desain'}
              </button>
            )}

            {workOrder.status === 'QUEUE' && (currentUserRole === 'DESIGNER' || currentUserRole === 'CONTENT_CREATOR' || currentUserRole === 'SUPERVISOR') && (
              <button
                onClick={() => { onClose(); onClaimQueue(workOrder); }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1.5 w-full sm:w-auto justify-center"
              >
                <Sparkles className="w-4 h-4 shrink-0" /> Ambil Work Order Ini
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Reusable in-app Delete Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={isConfirmDeleteOpen}
        onClose={() => setIsConfirmDeleteOpen(false)}
        onConfirm={handleExecuteDelete}
        title="Hapus Work Order"
        itemName={`[${workOrder.id}] ${workOrder.projectName}`}
        itemSubtitle={`Klien: ${workOrder.clientName} | Marketing: ${workOrder.marketingName}`}
        isDeleting={isDeletingOrder}
      />

      {/* Image Reference Lightbox Modal */}
      {activeLightboxImg && (
        <div
          className="fixed inset-0 bg-black/90 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
          onClick={() => setActiveLightboxImg(null)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-4xl max-h-[90vh] w-full overflow-hidden flex flex-col shadow-2xl animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 bg-slate-800/90 border-b border-slate-700 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-indigo-400" />
                <span className="font-bold text-xs sm:text-sm">{activeLightboxImg.label}</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={activeLightboxImg.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-xs font-semibold rounded-lg text-slate-200 flex items-center gap-1 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Buka Tab Baru
                </a>
                <button
                  type="button"
                  onClick={() => setActiveLightboxImg(null)}
                  className="p-1 rounded-lg hover:bg-slate-700 text-slate-300 hover:text-white transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-black/50 min-h-[300px]">
              <img
                src={getDirectImageUrl(activeLightboxImg.url)}
                alt={activeLightboxImg.label}
                referrerPolicy="no-referrer"
                crossOrigin="anonymous"
                className="max-h-[75vh] w-auto max-w-full object-contain rounded-lg shadow-lg"
                onError={(e) => {
                  const direct = getDirectImageUrl(activeLightboxImg.url);
                  if (!direct.startsWith('/api/proxy-image') && !direct.startsWith('data:')) {
                    e.currentTarget.src = getProxiedImageUrl(direct);
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

