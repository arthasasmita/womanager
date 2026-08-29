import React, { useState, useMemo, useRef } from 'react';
import {
  Calendar as CalendarIcon,
  Table as TableIcon,
  Plus,
  Search,
  Filter,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Trash2,
  X,
  Send,
  Layers,
  User,
  Sparkles,
  Tag,
  Video,
  FileText,
  Share2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Eye,
  Image as ImageIcon,
  Link2,
  Upload,
  ZoomIn,
  Paperclip,
  Download,
  Folder,
  Loader2
} from 'lucide-react';
import {
  ContentPlanItem,
  ContentPlanLinkItem,
  ContentPlatform,
  ContentPillar,
  ContentFormat,
  ContentPlanStatus,
  UserAccount,
  UserRole,
  WorkOrder,
  ClientData,
  WorkOrderStatus
} from '../types';
import { getTodayWIB } from '../utils/dateUtils';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { Pagination } from './Pagination';
import { isMatchingClient, isWorkOrderLinkedToPlan } from '../lib/clientUtils';
import { resolveImageUrl } from '../services/api';
import { getDirectImageUrl, getProxiedImageUrl } from '../lib/formatters';

interface ContentPlanViewProps {
  contentPlans: ContentPlanItem[];
  currentUser: UserAccount | null;
  workOrders?: WorkOrder[];
  clients?: ClientData[];
  onAddContentPlan: (item: Omit<ContentPlanItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateContentPlan: (id: string, updates: Partial<ContentPlanItem>) => Promise<void>;
  onDeleteContentPlan: (id: string) => Promise<void>;
  onRequestDesignWorkOrder?: (plan: ContentPlanItem) => void;
  onFastCreateWorkOrder?: (plan: ContentPlanItem) => Promise<void>;
  onOpenWorkOrderDetails?: (wo: WorkOrder) => void;
}

const PLATFORM_COLORS: Record<ContentPlatform, { bg: string; text: string; badge: string; border: string }> = {
  Instagram: { bg: 'bg-pink-50', text: 'text-pink-700', badge: 'bg-pink-600 text-white', border: 'border-pink-200' },
  TikTok: { bg: 'bg-slate-900/10', text: 'text-slate-900', badge: 'bg-slate-900 text-white', border: 'border-slate-300' },
  YouTube: { bg: 'bg-rose-50', text: 'text-rose-700', badge: 'bg-rose-600 text-white', border: 'border-rose-200' },
  LinkedIn: { bg: 'bg-blue-50', text: 'text-blue-700', badge: 'bg-blue-600 text-white', border: 'border-blue-200' },
  Facebook: { bg: 'bg-indigo-50', text: 'text-indigo-700', badge: 'bg-indigo-600 text-white', border: 'border-indigo-200' },
  'Twitter/X': { bg: 'bg-slate-100', text: 'text-slate-800', badge: 'bg-slate-800 text-white', border: 'border-slate-300' },
  'Website / Blog': { bg: 'bg-teal-50', text: 'text-teal-700', badge: 'bg-teal-600 text-white', border: 'border-teal-200' },
  Shopee: { bg: 'bg-orange-50', text: 'text-orange-700', badge: 'bg-orange-500 text-white', border: 'border-orange-200' },
  WhatsApp: { bg: 'bg-emerald-50', text: 'text-emerald-700', badge: 'bg-emerald-600 text-white', border: 'border-emerald-200' }
};

const STATUS_BADGES: Record<ContentPlanStatus, { label: string; color: string; icon: string }> = {
  Draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700 border-slate-200', icon: '📝' },
  'In Review': { label: 'In Review', color: 'bg-amber-50 text-amber-800 border-amber-200', icon: '⏳' },
  Approved: { label: 'Approved', color: 'bg-blue-50 text-blue-700 border-blue-200', icon: '✅' },
  Scheduled: { label: 'Scheduled', color: 'bg-purple-50 text-purple-700 border-purple-200', icon: '📅' },
  Published: { label: 'Published', color: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: '🚀' }
};

const WO_STATUS_CONFIG: Record<WorkOrderStatus, { label: string; bg: string; text: string; border: string; icon: string }> = {
  QUEUE: { label: 'Dalam Antrian Desain', bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', icon: '⏳' },
  IN_PROGRESS: { label: 'Sedang Dikerjakan Desainer', bg: 'bg-indigo-50', text: 'text-indigo-800', border: 'border-indigo-200', icon: '🎨' },
  IN_REVIEW: { label: 'Menunggu Review / Approval', bg: 'bg-purple-50', text: 'text-purple-800', border: 'border-purple-200', icon: '👀' },
  REVISION: { label: 'Perlu Revisi Desain', bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200', icon: '🔄' },
  APPROVED: { label: 'Desain Selesai (Approved)', bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', icon: '✅' }
};

export const ContentPlanView: React.FC<ContentPlanViewProps> = ({
  contentPlans,
  currentUser,
  workOrders = [],
  clients = [],
  onAddContentPlan,
  onUpdateContentPlan,
  onDeleteContentPlan,
  onRequestDesignWorkOrder,
  onFastCreateWorkOrder,
  onOpenWorkOrderDetails
}) => {
  const [viewMode, setViewMode] = useState<'calendar' | 'table'>('calendar');
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedCreatorFilter, setSelectedCreatorFilter] = useState<string>('ALL');
  const [tablePage, setTablePage] = useState(1);
  const tablePageSize = 20;

  // Selected Item for Detail Popup Modal
  const [selectedPlan, setSelectedPlan] = useState<ContentPlanItem | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Add / Edit Modal State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ContentPlanItem | null>(null);

  // Form Fields
  const [publishDate, setPublishDate] = useState('');
  const [clientName, setClientName] = useState(clients.length > 0 ? clients[0].name : 'PT Nusantara Food & Beverage');
  const [platform, setPlatform] = useState<ContentPlatform>('Instagram');
  const [pillar, setPillar] = useState<ContentPillar>('Promosi');
  const [titleTopic, setTitleTopic] = useState('');
  const [format, setFormat] = useState<ContentFormat>('Carousel Post');
  const [designerOrCreator, setDesignerOrCreator] = useState('');
  const [status, setStatus] = useState<ContentPlanStatus>('Draft');
  const [link, setLink] = useState('');
  const [links, setLinks] = useState<ContentPlanLinkItem[]>([]);
  const [imageReferences, setImageReferences] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isResolvingUrl, setIsResolvingUrl] = useState(false);
  const [urlImageInput, setUrlImageInput] = useState('');
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [activeLightboxImage, setActiveLightboxImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isDesigner = currentUser?.role === 'DESIGNER' && !currentUser?.isSuperAdmin;

  // Helper to find linked work order strictly for this specific plan (1:1 linkage with strict client matching)
  const getLinkedWorkOrder = (plan: ContentPlanItem): WorkOrder | undefined => {
    if (!workOrders || workOrders.length === 0) return undefined;
    return workOrders.find((w) => isWorkOrderLinkedToPlan(w, plan));
  };

  const activeLinkedWO = selectedPlan ? getLinkedWorkOrder(selectedPlan) : undefined;

  // Image compression & data URL reader helper
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (e) => {
        const img = new Image();
        img.src = e.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const maxDimension = 1200;
          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          } else {
            resolve(e.target?.result as string);
          }
        };
        img.onerror = () => resolve(e.target?.result as string);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploadingImage(true);
    try {
      const newImgs: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.type.startsWith('image/')) {
          const base64 = await compressImage(file);
          newImgs.push(base64);
        }
      }
      setImageReferences((prev) => [...prev, ...newImgs]);
    } catch (err) {
      console.error('Failed to process image upload:', err);
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddImageUrl = async () => {
    const rawInput = urlImageInput.trim();
    if (!rawInput) return;

    setIsResolvingUrl(true);
    try {
      // 1. Google Drive direct link conversion
      const driveMatch = rawInput.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)/);
      if (driveMatch && driveMatch[1]) {
        const driveDirect = `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
        setImageReferences((prev) => [...prev, driveDirect]);
        handleAddLink('Google Drive Image', rawInput);
        setUrlImageInput('');
        return;
      }

      // 2. Direct Image Extensions (.jpg, .png, .webp, .jpeg, etc.) and NOT a web page
      if (rawInput.match(/\.(jpeg|jpg|gif|png|webp|svg)(\?.*)?$/i) && !rawInput.includes('pinterest.com/pin/') && !rawInput.includes('pin.it/')) {
        setImageReferences((prev) => [...prev, rawInput]);
        setUrlImageInput('');
        return;
      }

      // 3. Resolve via backend API (Extracts Pinterest Pin og:image, direct CDN, etc.)
      const res = await resolveImageUrl(rawInput);
      if (res.success && res.imageUrl) {
        setImageReferences((prev) => [...prev, res.imageUrl!]);
        const isPinterest = rawInput.toLowerCase().includes('pinterest') || rawInput.toLowerCase().includes('pin.it');
        const linkTitle = isPinterest ? 'Pinterest Pin Referensi' : (res.title || 'Link Referensi Visual');
        handleAddLink(linkTitle, rawInput);
        setUrlImageInput('');
      } else {
        // Fallback: direct add
        setImageReferences((prev) => [...prev, rawInput]);
        handleAddLink('Link Referensi Visual', rawInput);
        setUrlImageInput('');
      }
    } catch (err) {
      console.warn('Failed to resolve image URL:', err);
      setImageReferences((prev) => [...prev, rawInput]);
      setUrlImageInput('');
    } finally {
      setIsResolvingUrl(false);
    }
  };

  const handleRemoveImage = (idxToRemove: number) => {
    setImageReferences((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleAddLink = (presetTitle?: string, presetUrl?: string) => {
    const titleToAdd = presetTitle || newLinkTitle.trim() || 'Link Aset';
    const urlToAdd = presetUrl || newLinkUrl.trim();
    if (!urlToAdd) return;
    setLinks((prev) => [
      ...prev,
      {
        id: `link-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        title: titleToAdd,
        url: urlToAdd
      }
    ]);
    setNewLinkTitle('');
    setNewLinkUrl('');
  };

  const handleRemoveLink = (idToRemove: string) => {
    setLinks((prev) => prev.filter((l) => l.id !== idToRemove));
  };

  // Open Form to Add
  const handleOpenAddModal = (dateStr?: string) => {
    if (isDesigner) return;
    setEditingItem(null);
    const targetDate = dateStr || getTodayWIB();
    setPublishDate(targetDate);
    setClientName(clients.length > 0 ? clients[0].name : 'PT Nusantara Food & Beverage');
    setPlatform('Instagram');
    setPillar('Promosi');
    setTitleTopic('');
    setFormat('Carousel Post');
    setDesignerOrCreator(currentUser?.name || 'Rian Content Creator');
    setStatus('Draft');
    setLink('');
    setLinks([]);
    setImageReferences([]);
    setNewLinkTitle('');
    setNewLinkUrl('');
    setUrlImageInput('');
    setNotes('');
    setIsFormModalOpen(true);
  };

  // Open Form to Edit
  const handleOpenEditModal = (item: ContentPlanItem) => {
    if (isDesigner) return;
    setEditingItem(item);
    setPublishDate(item.publishDate);
    setClientName(item.clientName);
    setPlatform(item.platform);
    setPillar(item.pillar);
    setTitleTopic(item.titleTopic);
    setFormat(item.format);
    setDesignerOrCreator(item.designerOrCreator);
    setStatus(item.status);
    setLink(item.link || '');
    
    // Normalize links
    const existingLinks: ContentPlanLinkItem[] = [];
    if (item.links && Array.isArray(item.links) && item.links.length > 0) {
      item.links.forEach((l, idx) => {
        if (typeof l === 'string') {
          existingLinks.push({ id: `link-${idx}`, title: 'Link Referensi', url: l });
        } else if (l && l.url) {
          existingLinks.push({ id: l.id || `link-${idx}`, title: l.title || 'Link Aset', url: l.url });
        }
      });
    } else if (item.link) {
      existingLinks.push({ id: `link-0`, title: 'Link Utama / Drive', url: item.link });
    }
    setLinks(existingLinks);

    // Normalize image references
    const existingImages: string[] = [];
    if (item.imageReferences && Array.isArray(item.imageReferences)) {
      existingImages.push(...item.imageReferences);
    }
    setImageReferences(existingImages);

    setNewLinkTitle('');
    setNewLinkUrl('');
    setUrlImageInput('');
    setNotes(item.notes || '');
    setIsDetailModalOpen(false);
    setIsFormModalOpen(true);
  };

  // Submit Form
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDesigner) return;
    if (!titleTopic.trim() || !publishDate) return;

    setIsSubmitting(true);
    try {
      const primaryLink = links.length > 0 ? links[0].url : (link.trim() || undefined);

      if (editingItem) {
        await onUpdateContentPlan(editingItem.id, {
          publishDate,
          clientName,
          platform,
          pillar,
          titleTopic: titleTopic.trim(),
          format,
          designerOrCreator: designerOrCreator.trim(),
          status,
          link: primaryLink,
          links: links.length > 0 ? links : undefined,
          imageReferences: imageReferences.length > 0 ? imageReferences : undefined,
          notes: notes.trim() || undefined
        });
      } else {
        await onAddContentPlan({
          publishDate,
          clientName,
          platform,
          pillar,
          titleTopic: titleTopic.trim(),
          format,
          designerOrCreator: designerOrCreator.trim() || currentUser?.name || 'Content Creator',
          status,
          link: primaryLink,
          links: links.length > 0 ? links : undefined,
          imageReferences: imageReferences.length > 0 ? imageReferences : undefined,
          notes: notes.trim() || undefined,
          createdByName: currentUser?.name || 'Content Creator',
          createdByRole: currentUser?.role || 'CONTENT_CREATOR'
        });
      }
      setIsFormModalOpen(false);
    } catch (err: any) {
      alert(err.message || 'Gagal menyimpan rencana konten.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const [deleteTargetPlan, setDeleteTargetPlan] = useState<ContentPlanItem | null>(null);
  const [isDeletingPlan, setIsDeletingPlan] = useState(false);

  // Handle Delete
  const handleConfirmDeletePlan = async () => {
    if (!deleteTargetPlan) return;
    setIsDeletingPlan(true);
    try {
      await onDeleteContentPlan(deleteTargetPlan.id);
      setIsDetailModalOpen(false);
      setDeleteTargetPlan(null);
    } catch (err: any) {
      console.error('Failed to delete content plan', err);
    } finally {
      setIsDeletingPlan(false);
    }
  };

  const handleDelete = (id: string) => {
    if (isDesigner) return;
    const plan = contentPlans.find(p => p.id === id);
    if (plan) {
      setDeleteTargetPlan(plan);
    }
  };

  // Filtered and Sorted Content Plans (Urutkan berdasarkan tanggal rilis paling dekat)
  const isCreatorUser = currentUser?.role === 'CONTENT_CREATOR' && !currentUser?.isSuperAdmin;
  const cleanCurrentUserName = (currentUser?.name || '').toLowerCase().trim();
  const currentUsername = (currentUser?.username || '').toLowerCase().trim();
  const creatorTokens = cleanCurrentUserName.split(' ').filter((t) => t.length > 2);

  // List of unique creators / PICs across content plans
  const uniqueCreators = useMemo(() => {
    const set = new Set<string>();
    contentPlans.forEach((p) => {
      if (p.designerOrCreator && p.designerOrCreator.trim()) set.add(p.designerOrCreator.trim());
      if (p.createdByName && p.createdByName.trim()) set.add(p.createdByName.trim());
    });
    return Array.from(set).sort();
  }, [contentPlans]);

  // Count of items belonging to current user
  const myPlansCount = useMemo(() => {
    if (!cleanCurrentUserName && !currentUsername) return 0;
    return contentPlans.filter((item) => {
      const planCreator = (item.designerOrCreator || '').toLowerCase().trim();
      const createdBy = (item.createdByName || '').toLowerCase().trim();
      return (
        planCreator === cleanCurrentUserName ||
        createdBy === cleanCurrentUserName ||
        creatorTokens.some((t) => planCreator.includes(t) || createdBy.includes(t)) ||
        (currentUsername && (planCreator.includes(currentUsername) || createdBy.includes(currentUsername))) ||
        (item.notes && item.notes.toLowerCase().includes(cleanCurrentUserName))
      );
    }).length;
  }, [contentPlans, cleanCurrentUserName, currentUsername, creatorTokens]);

  const filteredPlans = useMemo(() => {
    const filtered = contentPlans.filter((item) => {
      // PIC / Creator filter logic
      if (selectedCreatorFilter === 'MY_PLANS') {
        const planCreator = (item.designerOrCreator || '').toLowerCase().trim();
        const createdBy = (item.createdByName || '').toLowerCase().trim();
        const matchesCreator =
          planCreator === cleanCurrentUserName ||
          createdBy === cleanCurrentUserName ||
          creatorTokens.some((t) => planCreator.includes(t) || createdBy.includes(t)) ||
          (currentUsername && (planCreator.includes(currentUsername) || createdBy.includes(currentUsername))) ||
          (item.notes && item.notes.toLowerCase().includes(cleanCurrentUserName));
        if (!matchesCreator) return false;
      } else if (selectedCreatorFilter !== 'ALL') {
        const target = selectedCreatorFilter.toLowerCase().trim();
        const planCreator = (item.designerOrCreator || '').toLowerCase().trim();
        const createdBy = (item.createdByName || '').toLowerCase().trim();
        if (!planCreator.includes(target) && !createdBy.includes(target)) {
          return false;
        }
      }

      const matchesSearch =
        item.titleTopic.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.designerOrCreator.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.notes && item.notes.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesPlatform = selectedPlatform === 'ALL' || item.platform === selectedPlatform;
      const matchesStatus = selectedStatus === 'ALL' || item.status === selectedStatus;

      return matchesSearch && matchesPlatform && matchesStatus;
    });

    // Urutkan berdasarkan tanggal rilis terdekat (publishDate ascending)
    return filtered.sort((a, b) => {
      const timeA = a.publishDate ? new Date(a.publishDate + 'T00:00:00').getTime() : Infinity;
      const timeB = b.publishDate ? new Date(b.publishDate + 'T00:00:00').getTime() : Infinity;
      const validA = !isNaN(timeA);
      const validB = !isNaN(timeB);

      if (validA && validB && timeA !== timeB) {
        return timeA - timeB;
      }
      if (validA && !validB) return -1;
      if (!validA && validB) return 1;

      return (a.id || '').localeCompare(b.id || '');
    });
  }, [contentPlans, searchQuery, selectedPlatform, selectedStatus, selectedCreatorFilter, cleanCurrentUserName, currentUsername, creatorTokens]);

  // Calendar Logic
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sun
  // Convert to Mon=0 ... Sun=6
  const startOffset = (firstDayOfMonth + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonthDays = new Date(year, month, 0).getDate();

  const daysGrid = useMemo(() => {
    const grid = [];
    // Previous Month Fillers
    for (let i = startOffset - 1; i >= 0; i--) {
      const prevMonth = month === 0 ? 11 : month - 1;
      const prevYear = month === 0 ? year - 1 : year;
      const dayNum = prevMonthDays - i;
      const mStr = String(prevMonth + 1).padStart(2, '0');
      const dStr = String(dayNum).padStart(2, '0');
      const dateStr = `${prevYear}-${mStr}-${dStr}`;
      grid.push({
        date: new Date(prevYear, prevMonth, dayNum),
        dateStr,
        dayNumber: dayNum,
        isCurrentMonth: false
      });
    }
    // Current Month Days
    for (let day = 1; day <= daysInMonth; day++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(day).padStart(2, '0');
      const dateStr = `${year}-${mStr}-${dStr}`;
      grid.push({
        date: new Date(year, month, day),
        dateStr,
        dayNumber: day,
        isCurrentMonth: true
      });
    }
    // Remaining trailing fillers to complete 35 or 42 cells
    const remaining = (7 - (grid.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const nextMonth = month === 11 ? 0 : month + 1;
      const nextYear = month === 11 ? year + 1 : year;
      const mStr = String(nextMonth + 1).padStart(2, '0');
      const dStr = String(i).padStart(2, '0');
      const dateStr = `${nextYear}-${mStr}-${dStr}`;
      grid.push({
        date: new Date(nextYear, nextMonth, i),
        dateStr,
        dayNumber: i,
        isCurrentMonth: false
      });
    }
    return grid;
  }, [year, month, startOffset, daysInMonth, prevMonthDays]);

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  return (
    <div className="space-y-4">
      {/* Top Banner & Control Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-pink-100 text-pink-600 font-bold text-sm">
              📅
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2 flex-wrap">
                <span>Content Plan & Calendar Schedule</span>
                {isDesigner && (
                  <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold rounded-full">
                    Akses Designer (Hanya Lihat Detail)
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500">
                Manajemen perencanaan konten brand, pilar konten, jadwal rilis & request desain
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {/* Mode Switcher */}
          <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 border border-slate-200">
            <button
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5 text-pink-600" />
              <span>Kalender</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5 text-blue-600" />
              <span>Tabel Rincian</span>
            </button>
          </div>

          {!isDesigner && (
            <button
              onClick={() => handleOpenAddModal()}
              className="px-3.5 py-2 bg-pink-600 hover:bg-pink-700 text-white font-bold text-xs rounded-xl shadow-md shadow-pink-600/20 flex items-center gap-1.5 transition active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Jadwal Konten</span>
            </button>
          )}
        </div>
      </div>

      {/* Creator Focus & Scope Banner */}
      {isCreatorUser && (
        <div className="bg-gradient-to-r from-pink-50 to-rose-50 border border-pink-200 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-pink-950 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[10px] bg-pink-600 text-white px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0">
              {selectedCreatorFilter === 'MY_PLANS' ? 'KONTEN SAYA' : 'SEMUA KONTEN'}
            </span>
            <span className="font-medium">
              {selectedCreatorFilter === 'MY_PLANS' ? (
                <>🔒 Menampilkan rencana konten khusus <strong>{currentUser?.name}</strong> (@{currentUser?.username || 'user'}). Jadwal PIC/Kreator lain disaring agar Anda lebih mudah fokus.</>
              ) : (
                <>🌐 Menampilkan seluruh rencana konten di sistem dari semua PIC & Kreator.</>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => setSelectedCreatorFilter('MY_PLANS')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition ${
                selectedCreatorFilter === 'MY_PLANS'
                  ? 'bg-pink-600 text-white border-pink-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              👤 Konten Saya ({myPlansCount})
            </button>
            <button
              type="button"
              onClick={() => setSelectedCreatorFilter('ALL')}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition ${
                selectedCreatorFilter === 'ALL'
                  ? 'bg-pink-600 text-white border-pink-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              🌐 Semua Konten ({contentPlans.length})
            </button>
          </div>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Cari judul, brand, creator, catatan..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-pink-500 outline-none font-medium"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />

          {/* PIC / Creator Filter */}
          <select
            value={selectedCreatorFilter}
            onChange={(e) => setSelectedCreatorFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-pink-500"
          >
            <option value="ALL">👥 Semua PIC / Kreator ({contentPlans.length})</option>
            {currentUser && (
              <option value="MY_PLANS">👤 Konten Saya ({currentUser.name})</option>
            )}
            {uniqueCreators.map((c) => (
              <option key={c} value={c}>
                🎨 {c}
              </option>
            ))}
          </select>

          {/* Platform Filter */}
          <select
            value={selectedPlatform}
            onChange={(e) => setSelectedPlatform(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-pink-500"
          >
            <option value="ALL">🌐 Semua Platform</option>
            <option value="Instagram">Instagram</option>
            <option value="TikTok">TikTok</option>
            <option value="YouTube">YouTube</option>
            <option value="LinkedIn">LinkedIn</option>
            <option value="Facebook">Facebook</option>
            <option value="Twitter/X">Twitter/X</option>
            <option value="Website / Blog">Website / Blog</option>
            <option value="Shopee">Shopee</option>
            <option value="WhatsApp">WhatsApp</option>
          </select>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-pink-500"
          >
            <option value="ALL">📊 Semua Status</option>
            <option value="Draft">📝 Draft</option>
            <option value="In Review">⏳ In Review</option>
            <option value="Approved">✅ Approved</option>
            <option value="Scheduled">📅 Scheduled</option>
            <option value="Published">🚀 Published</option>
          </select>
        </div>
      </div>

      {/* CALENDAR VIEW MODE */}
      {viewMode === 'calendar' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Calendar Month Header */}
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-3">
              <h3 className="text-base font-extrabold tracking-tight flex items-center gap-2">
                <span>{monthNames[month]} {year}</span>
              </h3>
              <span className="text-[10px] font-semibold bg-pink-500/30 text-pink-300 border border-pink-500/40 px-2 py-0.5 rounded-full">
                {filteredPlans.length} Konten Terjadwal
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handlePrevMonth}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                title="Bulan Sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentDate(new Date())}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 transition"
              >
                Hari Ini
              </button>
              <button
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                title="Bulan Berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Days of Week Bar */}
          <div className="grid grid-cols-7 bg-slate-100 border-b border-slate-200 text-center font-bold text-[11px] text-slate-600 py-2">
            <div>Senin</div>
            <div>Selasa</div>
            <div>Rabu</div>
            <div>Kamis</div>
            <div>Jumat</div>
            <div>Sabtu</div>
            <div>Minggu</div>
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 auto-rows-fr gap-px bg-slate-200">
            {daysGrid.map((cell, idx) => {
              const plansForDay = filteredPlans.filter((p) => p.publishDate === cell.dateStr);
              const isToday = cell.dateStr === getTodayWIB();

              return (
                <div
                  key={idx}
                  className={`min-h-[110px] p-1.5 bg-white flex flex-col justify-between transition group hover:bg-slate-50/80 ${
                    !cell.isCurrentMonth ? 'bg-slate-50/50 text-slate-400' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                        isToday
                          ? 'bg-pink-600 text-white shadow-xs'
                          : cell.isCurrentMonth
                          ? 'text-slate-800'
                          : 'text-slate-400'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {!isDesigner && (
                      <button
                        onClick={() => handleOpenAddModal(cell.dateStr)}
                        className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-pink-100 hover:text-pink-600 text-slate-400 rounded transition"
                        title="Tambah Konten di tanggal ini"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* List Content Badges */}
                  <div className="flex-1 space-y-1 overflow-y-auto max-h-[85px] pr-0.5 custom-scrollbar">
                    {plansForDay.map((plan) => {
                      const platformStyle = PLATFORM_COLORS[plan.platform] || PLATFORM_COLORS.Instagram;
                      const statusStyle = STATUS_BADGES[plan.status];
                      const linkedWO = getLinkedWorkOrder(plan);

                      return (
                        <button
                          key={plan.id}
                          onClick={() => {
                            setSelectedPlan(plan);
                            setIsDetailModalOpen(true);
                          }}
                          className={`w-full text-left p-1.5 rounded-lg border text-[10px] font-semibold transition hover:shadow-sm hover:scale-[1.01] block ${platformStyle.bg} ${platformStyle.border}`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className={`px-1 py-0.2 rounded text-[9px] font-bold ${platformStyle.badge}`}>
                              {plan.platform}
                            </span>
                            <span className={`text-[9px] px-1 py-0.2 rounded border font-bold ${statusStyle.color}`}>
                              {statusStyle.icon} {plan.status}
                            </span>
                          </div>

                          {plan.clientName && (
                            <div className="text-[9px] font-bold text-slate-800 flex items-center gap-1 truncate mb-0.5 bg-white/70 px-1 py-0.2 rounded border border-slate-200/60">
                              <span className="text-slate-400">🏢</span>
                              <span className="truncate">{plan.clientName}</span>
                            </div>
                          )}

                          <p className="font-bold text-slate-900 truncate line-clamp-1">
                            {plan.titleTopic}
                          </p>

                          {/* Reference badges (Links & Images) */}
                          {((plan.links && plan.links.length > 0) || (plan.imageReferences && plan.imageReferences.length > 0)) && (
                            <div className="flex items-center gap-1 my-0.5">
                              {plan.links && plan.links.length > 0 && (
                                <span className="text-[8.5px] font-bold px-1 py-0.2 bg-blue-50 text-blue-700 border border-blue-200 rounded">
                                  🔗 {plan.links.length}
                                </span>
                              )}
                              {plan.imageReferences && plan.imageReferences.length > 0 && (
                                <span className="text-[8.5px] font-bold px-1 py-0.2 bg-pink-50 text-pink-700 border border-pink-200 rounded">
                                  🖼️ {plan.imageReferences.length}
                                </span>
                              )}
                            </div>
                          )}

                          <div className="flex items-center justify-between gap-1 text-[9px] text-slate-500 mt-0.5">
                            <span className="truncate">{plan.format}</span>
                            <span className="text-pink-600 font-bold shrink-0">🎯 {plan.pillar}</span>
                          </div>

                          {linkedWO && (
                            <div className="mt-1 pt-1 border-t border-slate-200/70 flex items-center justify-between text-[8.5px] font-extrabold text-indigo-700">
                              <span className="truncate">🎨 {WO_STATUS_CONFIG[linkedWO.status]?.icon} {linkedWO.status}</span>
                              <span className="text-slate-400 font-mono">#{linkedWO.id}</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TABLE VIEW MODE */}
      {viewMode === 'table' && (() => {
        const totalTableItems = filteredPlans.length;
        const maxTablePages = Math.max(1, Math.ceil(totalTableItems / tablePageSize));
        const safeTablePage = Math.min(tablePage, maxTablePages);
        const startIndex = (safeTablePage - 1) * tablePageSize;
        const paginatedPlans = filteredPlans.slice(startIndex, startIndex + tablePageSize);

        return (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white font-bold text-[11px] uppercase tracking-wider border-b border-slate-800">
                    <th className="p-3">Tanggal Rilis</th>
                    <th className="p-3">Klien / Brand</th>
                    <th className="p-3">Platform</th>
                    <th className="p-3">Pilar Konten</th>
                    <th className="p-3">Judul / Topik</th>
                    <th className="p-3">Format</th>
                    <th className="p-3">Penanggung Jawab</th>
                    <th className="p-3">Status Konten</th>
                    <th className="p-3">Status Desain (WO)</th>
                    <th className="p-3">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedPlans.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-10 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <span className="text-2xl">📅</span>
                          <span className="font-semibold text-slate-600">Tidak ada rencana konten yang cocok dengan filter saat ini.</span>
                          {(selectedCreatorFilter !== 'ALL' || selectedPlatform !== 'ALL' || selectedStatus !== 'ALL' || searchQuery) && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCreatorFilter('ALL');
                                setSelectedPlatform('ALL');
                                setSelectedStatus('ALL');
                                setSearchQuery('');
                              }}
                              className="mt-1 px-3 py-1 bg-pink-50 hover:bg-pink-100 text-pink-700 font-bold rounded-lg border border-pink-200 text-xs transition"
                            >
                              Tampilkan Semua Konten
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedPlans.map((plan) => {
                      const platformStyle = PLATFORM_COLORS[plan.platform] || PLATFORM_COLORS.Instagram;
                      const statusStyle = STATUS_BADGES[plan.status];
                      const linkedWO = getLinkedWorkOrder(plan);

                      return (
                        <tr key={plan.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {plan.publishDate}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span className="font-bold text-slate-900 px-2 py-1 bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 text-[11px]">
                              <span>🏢</span>
                              <span>{plan.clientName || 'Umum'}</span>
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${platformStyle.badge}`}>
                              {plan.platform}
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap font-bold text-pink-600">
                            {plan.pillar}
                          </td>
                          <td className="p-3 font-semibold text-slate-900 max-w-xs">
                            <button
                              onClick={() => {
                                setSelectedPlan(plan);
                                setIsDetailModalOpen(true);
                              }}
                              className="text-left hover:text-pink-600 hover:underline font-bold block"
                            >
                              {plan.titleTopic}
                            </button>
                            {((plan.links && plan.links.length > 0) || (plan.imageReferences && plan.imageReferences.length > 0)) && (
                              <div className="flex items-center gap-1.5 mt-1">
                                {plan.links && plan.links.length > 0 && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-blue-50 text-blue-700 border border-blue-200 rounded-md inline-flex items-center gap-1">
                                    <span>🔗</span>
                                    <span>{plan.links.length} Link</span>
                                  </span>
                                )}
                                {plan.imageReferences && plan.imageReferences.length > 0 && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 bg-pink-50 text-pink-700 border border-pink-200 rounded-md inline-flex items-center gap-1">
                                    <span>🖼️</span>
                                    <span>{plan.imageReferences.length} Gambar</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="p-3 text-slate-600 font-medium whitespace-nowrap">
                            {plan.format}
                          </td>
                          <td className="p-3 text-slate-700 font-semibold whitespace-nowrap">
                            👤 {plan.designerOrCreator}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusStyle.color}`}>
                              {statusStyle.icon} {plan.status}
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            {linkedWO ? (
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${WO_STATUS_CONFIG[linkedWO.status]?.bg || 'bg-indigo-50'} ${WO_STATUS_CONFIG[linkedWO.status]?.text || 'text-indigo-800'} ${WO_STATUS_CONFIG[linkedWO.status]?.border || 'border-indigo-200'}`}>
                                <span>{WO_STATUS_CONFIG[linkedWO.status]?.icon}</span>
                                <span>#{linkedWO.id}: {WO_STATUS_CONFIG[linkedWO.status]?.label || linkedWO.status}</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">Belum request WO</span>
                            )}
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  setSelectedPlan(plan);
                                  setIsDetailModalOpen(true);
                                }}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold transition"
                              >
                                Detail
                              </button>
                              {linkedWO && onOpenWorkOrderDetails && (
                                <button
                                  onClick={() => onOpenWorkOrderDetails(linkedWO)}
                                  className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[10px] font-bold transition flex items-center gap-1"
                                  title="Buka Detail Work Order Desain"
                                >
                                  <Eye className="w-3 h-3" /> WO #{linkedWO.id}
                                </button>
                              )}
                              {!isDesigner && (
                                <>
                                  <button
                                    onClick={() => handleOpenEditModal(plan)}
                                    className="p-1 hover:bg-blue-50 text-blue-600 rounded-lg transition"
                                    title="Edit Konten"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(plan.id)}
                                    className="p-1 hover:bg-rose-50 text-rose-600 rounded-lg transition"
                                    title="Hapus Konten"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Pagination Bar */}
            <Pagination
              currentPage={safeTablePage}
              totalItems={totalTableItems}
              pageSize={tablePageSize}
              onPageChange={setTablePage}
              itemLabel="konten"
            />
          </div>
        );
      })()}

      {/* POPUP DETAIL MODAL (WHEN A CALENDAR ENTRY OR TABLE ITEM IS CLICKED) */}
      {isDetailModalOpen && selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${PLATFORM_COLORS[selectedPlan.platform]?.badge}`}>
                  {selectedPlan.platform}
                </span>
                <div>
                  <span className="text-[10px] text-pink-400 font-bold uppercase tracking-wider block">
                    Detail Jadwal Konten
                  </span>
                  <h3 className="text-sm font-bold text-slate-100">{selectedPlan.clientName}</h3>
                </div>
              </div>
              <button
                onClick={() => setIsDetailModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Title Topic */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Judul / Topik Utama
                </span>
                <h2 className="text-base font-extrabold text-slate-900 leading-snug">
                  {selectedPlan.titleTopic}
                </h2>
              </div>

              {/* Grid Specifications */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block mb-0.5">🗓️ Tanggal Rilis</span>
                  <span className="font-mono font-bold text-slate-900">{selectedPlan.publishDate}</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold block mb-0.5">🎯 Pilar Konten</span>
                  <span className="font-bold text-pink-600 bg-pink-50 px-2 py-0.5 rounded border border-pink-200 inline-block">
                    {selectedPlan.pillar}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold block mb-0.5">🎨 Format Konten</span>
                  <span className="font-semibold text-slate-800">{selectedPlan.format}</span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold block mb-0.5">👤 Penanggung Jawab</span>
                  <span className="font-semibold text-slate-800">{selectedPlan.designerOrCreator}</span>
                </div>
              </div>

              {/* Status Section */}
              <div className="flex items-center justify-between p-3 bg-slate-100 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Status Publikasi</span>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold border inline-block mt-0.5 ${STATUS_BADGES[selectedPlan.status].color}`}>
                    {STATUS_BADGES[selectedPlan.status].icon} {selectedPlan.status}
                  </span>
                </div>

                {/* Quick Status Update Selector (Non-Designer only) */}
                {!isDesigner && (
                  <select
                    value={selectedPlan.status}
                    onChange={async (e) => {
                      const newStatus = e.target.value as ContentPlanStatus;
                      await onUpdateContentPlan(selectedPlan.id, { status: newStatus });
                      setSelectedPlan({ ...selectedPlan, status: newStatus });
                    }}
                    className="px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-700 outline-none"
                  >
                    <option value="Draft">Draft</option>
                    <option value="In Review">In Review</option>
                    <option value="Approved">Approved</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Published">Published</option>
                  </select>
                )}
              </div>

              {/* Multi-Link Asset / Referensi */}
              {((selectedPlan.links && selectedPlan.links.length > 0) || selectedPlan.link) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      🔗 Link & Aset Referensi ({selectedPlan.links?.length || 1})
                    </span>
                  </div>
                  
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                    {selectedPlan.links && selectedPlan.links.length > 0 ? (
                      selectedPlan.links.map((item, idx) => {
                        const linkObj = typeof item === 'string' ? { id: `link-${idx}`, title: 'Link Referensi', url: item } : item;
                        const isDrive = linkObj.url.includes('drive.google.com') || linkObj.url.includes('docs.google.com');
                        const isCanvaFigma = linkObj.url.includes('canva.com') || linkObj.url.includes('figma.com');
                        const isVideo = linkObj.url.includes('tiktok.com') || linkObj.url.includes('instagram.com') || linkObj.url.includes('youtube.com');

                        return (
                          <a
                            key={linkObj.id || idx}
                            href={linkObj.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2.5 bg-slate-50 hover:bg-blue-50/80 text-slate-800 hover:text-blue-700 font-semibold rounded-xl border border-slate-200 hover:border-blue-300 flex items-center justify-between text-xs transition group shadow-2xs"
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              <span className="p-1 rounded-lg bg-white border border-slate-200 group-hover:border-blue-200 text-xs shrink-0">
                                {isDrive ? '📁' : isCanvaFigma ? '🎨' : isVideo ? '🎬' : '🔗'}
                              </span>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 group-hover:text-blue-700 truncate text-xs">
                                  {linkObj.title || 'Link Aset'}
                                </p>
                                <p className="text-[10px] text-slate-400 truncate font-mono">
                                  {linkObj.url}
                                </p>
                              </div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                          </a>
                        );
                      })
                    ) : (
                      <a
                        href={selectedPlan.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold rounded-xl border border-blue-200 flex items-center justify-between text-xs transition"
                      >
                        <span className="truncate">{selectedPlan.link}</span>
                        <ExternalLink className="w-4 h-4 shrink-0" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Multi-Image Reference Gallery */}
              {selectedPlan.imageReferences && selectedPlan.imageReferences.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      🖼️ Lampiran Gambar Referensi ({selectedPlan.imageReferences.length})
                    </span>
                    <span className="text-[10px] text-slate-400">Klik gambar untuk memperbesar</span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {selectedPlan.imageReferences.map((imgSrc, idx) => (
                      <div
                        key={idx}
                        onClick={() => setActiveLightboxImage(imgSrc)}
                        className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer shadow-2xs hover:shadow-md transition hover:scale-105"
                      >
                        <img
                          src={getDirectImageUrl(imgSrc)}
                          alt={`Referensi ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          crossOrigin="anonymous"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            const direct = getDirectImageUrl(imgSrc);
                            if (!direct.startsWith('/api/proxy-image') && !direct.startsWith('data:')) {
                              e.currentTarget.src = getProxiedImageUrl(direct);
                            }
                          }}
                        />
                        <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                          <ZoomIn className="w-5 h-5 drop-shadow" />
                        </div>
                        <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-md backdrop-blur-xs">
                          #{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Catatan / Caption / Brief Draft */}
              {selectedPlan.notes && (
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    📝 Catatan / Skrip / Concept Brief
                  </span>
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                    {selectedPlan.notes}
                  </div>
                </div>
              )}

              {/* Live Design Order Status / Request Design Quick Action */}
              {activeLinkedWO ? (
                <div className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${WO_STATUS_CONFIG[activeLinkedWO.status]?.bg || 'bg-indigo-50'} ${WO_STATUS_CONFIG[activeLinkedWO.status]?.border || 'border-indigo-200'}`}>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{WO_STATUS_CONFIG[activeLinkedWO.status]?.icon || '🎨'}</span>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Status Order Desain</span>
                        <h4 className="font-extrabold text-xs text-slate-900">
                          Work Order #{activeLinkedWO.id} — <span className={WO_STATUS_CONFIG[activeLinkedWO.status]?.text || 'text-indigo-700'}>{WO_STATUS_CONFIG[activeLinkedWO.status]?.label || activeLinkedWO.status}</span>
                        </h4>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 pl-7">
                      {activeLinkedWO.designerName && activeLinkedWO.designerName !== 'Belum Diambil' ? `Desainer: ${activeLinkedWO.designerName}` : 'Belum diambil desainer (dalam antrian)'}
                      {activeLinkedWO.currentPreviewUrl && ' • Preview Desain Siap Direview'}
                    </p>
                  </div>
                  {onOpenWorkOrderDetails && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDetailModalOpen(false);
                        onOpenWorkOrderDetails(activeLinkedWO);
                      }}
                      className="px-3.5 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-indigo-600" />
                      Buka Work Order
                    </button>
                  )}
                </div>
              ) : (
                !isDesigner && (onRequestDesignWorkOrder || onFastCreateWorkOrder) && (
                  <div className="p-3.5 bg-indigo-50/90 rounded-xl border border-indigo-200 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-xs text-indigo-950 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                          Minta Desain untuk Konten Ini (1 Konten = 1 Work Order)
                        </h4>
                        <p className="text-[11px] text-indigo-700 mt-0.5">
                          Work Order terisolasi khusus untuk butir konten <strong>{selectedPlan.clientName}</strong> ini tanpa mencampur konten lain.
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 pt-1 border-t border-indigo-200/60 flex-wrap sm:flex-nowrap">
                      {onFastCreateWorkOrder && (
                        <button
                          onClick={async () => {
                            await onFastCreateWorkOrder(selectedPlan);
                            setIsDetailModalOpen(false);
                          }}
                          className="w-full sm:w-auto px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg shadow-xs flex items-center justify-center gap-1.5 transition shrink-0"
                          title="Buat Work Order otomatis langsung masuk Antrian Desain"
                        >
                          <span>⚡</span>
                          <span>Kirim ke Antrian (1-Klik)</span>
                        </button>
                      )}
                      {onRequestDesignWorkOrder && (
                        <button
                          onClick={() => {
                            onRequestDesignWorkOrder(selectedPlan);
                            setIsDetailModalOpen(false);
                          }}
                          className="w-full sm:w-auto px-3 py-1.5 bg-white hover:bg-slate-50 text-indigo-700 border border-indigo-300 font-bold text-xs rounded-lg shadow-xs flex items-center justify-center gap-1 transition"
                          title="Buka form untuk menyesuaikan detail brief & deadline sebelum mengirim"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Sesuaikan Form WO</span>
                        </button>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
              {!isDesigner ? (
                <button
                  onClick={() => handleDelete(selectedPlan.id)}
                  className="px-3 py-2 text-rose-600 hover:bg-rose-50 font-bold text-xs rounded-xl transition flex items-center gap-1"
                >
                  <Trash2 className="w-4 h-4" />
                  Hapus
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsDetailModalOpen(false)}
                  className="px-4 py-2 text-slate-600 font-bold text-xs hover:bg-slate-200 rounded-xl transition"
                >
                  Tutup
                </button>
                {!isDesigner && (
                  <button
                    onClick={() => handleOpenEditModal(selectedPlan)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1 transition"
                  >
                    <Edit3 className="w-4 h-4" />
                    Edit Detail
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FORM MODAL (ADD / EDIT CONTENT PLAN) */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-8">
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-lg bg-pink-500/20 text-pink-400">📅</span>
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    {editingItem ? 'Edit Rencana Konten' : 'Tambah Jadwal Konten Baru'}
                  </h3>
                  <p className="text-xs text-slate-400">Isi rincian tanggal, pilar, dan konsep konten</p>
                </div>
              </div>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Tanggal & Brand/Client Dropdown */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tanggal Rilis <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={publishDate}
                    onChange={(e) => setPublishDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-pink-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Klien / Brand <span className="text-rose-500">*</span>
                  </label>
                  {clients && clients.length > 0 ? (
                    <select
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-pink-500 bg-white"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                      {clientName && !clients.some((c) => c.name === clientName) && (
                        <option value={clientName}>{clientName}</option>
                      )}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      placeholder="cth: PT Nusantara Food"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-pink-500"
                    />
                  )}
                </div>
              </div>

              {/* Judul / Topik Konten */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Judul / Topik Utama Konten <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: Peluncuran Varian Baru Kopi Rempah Nusantara"
                  value={titleTopic}
                  onChange={(e) => setTitleTopic(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-pink-500"
                />
              </div>

              {/* Platform & Pilar Konten */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Platform Rilis</label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as ContentPlatform)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-pink-500"
                  >
                    <option value="Instagram">Instagram</option>
                    <option value="TikTok">TikTok</option>
                    <option value="YouTube">YouTube</option>
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Facebook">Facebook</option>
                    <option value="Twitter/X">Twitter/X</option>
                    <option value="Website / Blog">Website / Blog</option>
                    <option value="Shopee">Shopee</option>
                    <option value="WhatsApp">WhatsApp</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Pilar Konten</label>
                  <select
                    value={pillar}
                    onChange={(e) => setPillar(e.target.value as ContentPillar)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-pink-500"
                  >
                    <option value="Edukasi">Edukasi</option>
                    <option value="Promosi">Promosi</option>
                    <option value="Branding">Branding</option>
                    <option value="Engagement">Engagement</option>
                    <option value="Entertainment">Entertainment</option>
                    <option value="Product Showcase">Product Showcase</option>
                    <option value="Testimonial / Review">Testimonial / Review</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>

              {/* Format & Penanggung Jawab */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Format Konten</label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value as ContentFormat)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-pink-500"
                  >
                    <option value="Single Post">Single Post</option>
                    <option value="Carousel Post">Carousel Post</option>
                    <option value="Reel / Short Video">Reel / Short Video</option>
                    <option value="Story">Story</option>
                    <option value="Long Video">Long Video</option>
                    <option value="Article / Infographic">Article / Infographic</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Penanggung Jawab (Creator/Designer)</label>
                  <input
                    type="text"
                    placeholder="Nama Creator / Desainer"
                    value={designerOrCreator}
                    onChange={(e) => setDesignerOrCreator(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-pink-500"
                  />
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status Pengerjaan / Rilis</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ContentPlanStatus)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-pink-500"
                >
                  <option value="Draft">📝 Draft</option>
                  <option value="In Review">⏳ In Review</option>
                  <option value="Approved">✅ Approved</option>
                  <option value="Scheduled">📅 Scheduled</option>
                  <option value="Published">🚀 Published</option>
                </select>
              </div>

              {/* MULTI-LINK ASSET & REFERENSI */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Link & Aset Referensi</span>
                    <span className="text-[10px] font-normal text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                      {links.length} Link Ditambahkan
                    </span>
                  </label>
                </div>

                {/* Preset Chips */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold text-slate-400">Pilihan Cepat:</span>
                  <button
                    type="button"
                    onClick={() => handleAddLink('Google Drive Aset', 'https://drive.google.com/')}
                    className="text-[10px] font-bold px-2 py-1 bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 rounded-lg border border-slate-200 transition flex items-center gap-1"
                  >
                    📁 + Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddLink('Canva / Figma Master', 'https://www.canva.com/')}
                    className="text-[10px] font-bold px-2 py-1 bg-white hover:bg-purple-50 text-slate-700 hover:text-purple-700 rounded-lg border border-slate-200 transition flex items-center gap-1"
                  >
                    🎨 + Canva/Figma
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddLink('Referensi TikTok/Reels', 'https://www.instagram.com/')}
                    className="text-[10px] font-bold px-2 py-1 bg-white hover:bg-pink-50 text-slate-700 hover:text-pink-700 rounded-lg border border-slate-200 transition flex items-center gap-1"
                  >
                    🎬 + Video IG/TikTok
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddLink('Dokumen Copywriting / Skrip', 'https://docs.google.com/')}
                    className="text-[10px] font-bold px-2 py-1 bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-700 rounded-lg border border-slate-200 transition flex items-center gap-1"
                  >
                    📄 + Skrip / Doc
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddLink('Audio Sound / Musik', 'https://')}
                    className="text-[10px] font-bold px-2 py-1 bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 rounded-lg border border-slate-200 transition flex items-center gap-1"
                  >
                    🎵 + Audio
                  </button>
                </div>

                {/* List Added Links */}
                {links.length > 0 && (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                    {links.map((linkItem) => (
                      <div
                        key={linkItem.id}
                        className="flex items-center justify-between gap-2 p-2 bg-white rounded-xl border border-slate-200 text-xs shadow-2xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="p-1 rounded-md bg-slate-100 text-slate-600 text-xs shrink-0">
                            🔗
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate text-[11px]">{linkItem.title}</p>
                            <p className="text-[10px] text-slate-400 font-mono truncate">{linkItem.url}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={linkItem.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                            title="Uji Buka Link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleRemoveLink(linkItem.id)}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                            title="Hapus Link"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add Custom Link Input */}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Judul Link (contoh: Folder Foto Mentah)"
                    value={newLinkTitle}
                    onChange={(e) => setNewLinkTitle(e.target.value)}
                    className="sm:w-1/3 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-pink-500"
                  />
                  <input
                    type="url"
                    placeholder="URL Link (https://...)"
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-pink-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddLink()}
                    disabled={!newLinkUrl.trim()}
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shrink-0 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              </div>

              {/* MULTI-IMAGE PREVIEW & REFERENSI GAMBAR */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-pink-600" />
                    <span>Gambar & Visual Referensi</span>
                    <span className="text-[10px] font-normal text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                      {imageReferences.length} Gambar Dilampirkan
                    </span>
                  </label>
                  {imageReferences.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setImageReferences([])}
                      className="text-[10px] font-bold text-rose-600 hover:underline"
                    >
                      Hapus Semua
                    </button>
                  )}
                </div>

                {/* Upload Area / Dropzone */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileUpload(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 hover:border-pink-500 bg-white hover:bg-pink-50/40 p-4 rounded-xl text-center cursor-pointer transition group"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files)}
                  />
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-9 h-9 rounded-full bg-pink-50 text-pink-600 flex items-center justify-center group-hover:scale-110 transition">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-700">
                        {isUploadingImage ? 'Mengompres & Memuat Gambar...' : 'Klik atau Tarik & Lepas Foto / Gambar Referensi'}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Mendukung PNG, JPG, WebP (bisa pilih banyak gambar sekaligus)
                      </p>
                    </div>
                  </div>
                </div>

                {/* Quick Add Image URL Input */}
                <div className="space-y-1">
                  <div className="flex gap-2">
                    <input
                      type="url"
                      placeholder="Tempel Link Pinterest (pin.it/pinterest.com), Google Drive, atau URL Gambar..."
                      value={urlImageInput}
                      onChange={(e) => setUrlImageInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddImageUrl();
                        }
                      }}
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-pink-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      disabled={!urlImageInput.trim() || isResolvingUrl}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shrink-0 flex items-center gap-1.5"
                    >
                      {isResolvingUrl ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-400" />
                          <span>Mengambil...</span>
                        </>
                      ) : (
                        <span>+ Tambah Gambar</span>
                      )}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    💡 Tip: Anda bisa langsung menempelkan link pin Pinterest (misal: <span className="font-mono text-slate-600">pin.it/...</span> atau <span className="font-mono text-slate-600">pinterest.com/pin/...</span>), preview akan otomatis diambil!
                  </p>
                </div>

                {/* Uploaded Thumbnails Grid */}
                {imageReferences.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 pt-1">
                    {imageReferences.map((imgSrc, idx) => (
                      <div
                        key={idx}
                        className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs"
                      >
                        <img
                          src={getDirectImageUrl(imgSrc)}
                          alt={`Referensi ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          crossOrigin="anonymous"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            const direct = getDirectImageUrl(imgSrc);
                            if (!direct.startsWith('/api/proxy-image') && !direct.startsWith('data:')) {
                              e.currentTarget.src = getProxiedImageUrl(direct);
                            }
                          }}
                        />
                        <div className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveLightboxImage(imgSrc)}
                            className="p-1 rounded-lg bg-white/90 hover:bg-white text-slate-800 transition"
                            title="Perbesar"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            className="p-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition"
                            title="Hapus Gambar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[8.5px] font-bold px-1 rounded">
                          #{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Catatan / Caption / Skrip */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan / Konsep Brief / Draft Caption <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="Instruksi pengerjaan, hashtag, atau draf caption..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-pink-500"
                />
              </div>

              {/* Modal Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-xs font-bold bg-pink-600 hover:bg-pink-700 text-white rounded-xl shadow-md shadow-pink-600/20 transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Buat Jadwal Konten'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Content Plan Confirmation Modal */}
      <DeleteConfirmModal
        isOpen={!!deleteTargetPlan}
        onClose={() => setDeleteTargetPlan(null)}
        onConfirm={handleConfirmDeletePlan}
        title="Hapus Jadwal Konten"
        itemName={deleteTargetPlan ? `${deleteTargetPlan.titleTopic}` : ''}
        itemSubtitle={deleteTargetPlan ? `Klien: ${deleteTargetPlan.clientName} | Platform: ${deleteTargetPlan.platform} (${deleteTargetPlan.publishDate})` : ''}
        isDeleting={isDeletingPlan}
      />

      {/* LIGHTBOX MODAL FOR IMAGE ZOOM PREVIEW */}
      {activeLightboxImage && (
        <div
          onClick={() => setActiveLightboxImage(null)}
          className="fixed inset-0 z-60 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl flex flex-col items-center"
          >
            {/* Lightbox Header Bar */}
            <div className="w-full bg-slate-900/90 border-b border-slate-800 px-4 py-2.5 flex items-center justify-between text-white text-xs">
              <span className="font-bold flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-pink-400" />
                Preview Gambar Referensi
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={activeLightboxImage}
                  download="referensi-konten.jpg"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold flex items-center gap-1 transition"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh
                </a>
                <button
                  type="button"
                  onClick={() => setActiveLightboxImage(null)}
                  className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Main High-Res Image View */}
            <div className="p-3 flex items-center justify-center max-h-[80vh] overflow-auto">
              <img
                src={getDirectImageUrl(activeLightboxImage)}
                alt="Enlarged Reference Preview"
                referrerPolicy="no-referrer"
                crossOrigin="anonymous"
                className="max-h-[75vh] max-w-full object-contain rounded-lg shadow-lg"
                onError={(e) => {
                  if (activeLightboxImage) {
                    const direct = getDirectImageUrl(activeLightboxImage);
                    if (!direct.startsWith('/api/proxy-image') && !direct.startsWith('data:')) {
                      e.currentTarget.src = getProxiedImageUrl(direct);
                    }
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
