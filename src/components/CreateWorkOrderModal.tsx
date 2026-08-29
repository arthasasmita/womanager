import React, { useState } from 'react';
import { X, Plus, Calendar, AlertTriangle, Layers, User, Briefcase, Building2, Phone, Mail, MapPin, FileText, Check, Sparkles, Clock, Crown, GitFork, FileSpreadsheet } from 'lucide-react';
import { DesignCategory, PriorityLevel, ClientData, WorkOrder, WorkOrderType, ContentPlanLinkItem } from '../types';
import { createClient } from '../services/api';
import { calculateWorkingDaysEstimate } from '../lib/businessDays';

interface CreateWorkOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    clientName: string;
    marketingName: string;
    projectName: string;
    category: DesignCategory;
    briefDetails: string;
    targetDeadline: string;
    initialTimeEstimate: string;
    priority: PriorityLevel;
    designerName?: string;
    linkedContentPlanId?: string;
    orderType?: WorkOrderType;
    parentWorkOrderId?: string;
    parentWorkOrderTitle?: string;
    targetChildCount?: number;
    assetLinks?: ContentPlanLinkItem[];
    referenceImages?: string[];
    fileLink?: string;
    currentPreviewUrl?: string;
  }) => Promise<void>;
  defaultMarketingName?: string;
  clients?: ClientData[];
  onClientAdded?: (newClient: ClientData) => void;
  editingWorkOrder?: WorkOrder | null;
  workOrders?: WorkOrder[];
  initialData?: {
    clientName?: string;
    marketingName?: string;
    projectName?: string;
    category?: DesignCategory;
    briefDetails?: string;
    targetDeadline?: string;
    initialTimeEstimate?: string;
    priority?: PriorityLevel;
    designerName?: string;
    sourcePlanId?: string;
    orderType?: WorkOrderType;
    parentWorkOrderId?: string;
    parentWorkOrderTitle?: string;
    targetChildCount?: number;
    assetLinks?: ContentPlanLinkItem[];
    referenceImages?: string[];
    fileLink?: string;
    currentPreviewUrl?: string;
  } | null;
}

const CATEGORIES: DesignCategory[] = [
  'Social Media Post',
  'Branding & Logo',
  'Banner & Flysheet',
  'Packaging Design',
  'UI/UX Mobile/Web',
  'Video & Motion Graphic',
  'Illustrations / Character',
  'Lainnya'
];

export const CreateWorkOrderModal: React.FC<CreateWorkOrderModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  defaultMarketingName = 'Sinta Rahmawati',
  clients = [],
  onClientAdded,
  editingWorkOrder,
  workOrders = [],
  initialData
}) => {
  const [clientName, setClientName] = useState('');
  const [marketingName, setMarketingName] = useState(defaultMarketingName);
  const [projectName, setProjectName] = useState('');
  const [category, setCategory] = useState<DesignCategory>('Social Media Post');
  const [briefDetails, setBriefDetails] = useState('');
  const [targetDeadline, setTargetDeadline] = useState(
    new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [initialTimeEstimate, setInitialTimeEstimate] = useState('2 Hari');
  const [priority, setPriority] = useState<PriorityLevel>('MEDIUM');
  const [designerName, setDesignerName] = useState('');
  const [orderType, setOrderType] = useState<WorkOrderType>('STANDARD');
  const [parentWorkOrderId, setParentWorkOrderId] = useState('');
  const [parentWorkOrderTitle, setParentWorkOrderTitle] = useState('');
  const [targetChildCount, setTargetChildCount] = useState<number>(4);
  const [assetLinks, setAssetLinks] = useState<ContentPlanLinkItem[]>([]);
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [fileLink, setFileLink] = useState<string>('');
  const [currentPreviewUrl, setCurrentPreviewUrl] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Filter available parent work orders
  const parentWorkOrders = workOrders.filter(w => w.orderType === 'PARENT');

  // Quick Add Client modal state
  const [showAddClientModal, setShowAddClientModal] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPIC, setNewClientPIC] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientAddress, setNewClientAddress] = useState('');
  const [newClientNotes, setNewClientNotes] = useState('');
  const [isAddingClient, setIsAddingClient] = useState(false);
  const [clientErrorMsg, setClientErrorMsg] = useState('');

  const handleDeadlineChange = (newDeadline: string) => {
    setTargetDeadline(newDeadline);
    const est = calculateWorkingDaysEstimate(editingWorkOrder?.createdAt || new Date(), newDeadline);
    setInitialTimeEstimate(est.formattedEstimate);
  };

  const calculatedEstimateInfo = calculateWorkingDaysEstimate(
    editingWorkOrder?.createdAt || new Date(),
    targetDeadline
  );

  React.useEffect(() => {
    if (isOpen) {
      if (editingWorkOrder) {
        setClientName(editingWorkOrder.clientName || '');
        setMarketingName(editingWorkOrder.marketingName || defaultMarketingName);
        setProjectName(editingWorkOrder.projectName || '');
        setCategory(editingWorkOrder.category || 'Social Media Post');
        setBriefDetails(editingWorkOrder.briefDetails || '');
        setPriority(editingWorkOrder.priority || 'MEDIUM');
        setDesignerName(editingWorkOrder.designerName || '');
        setOrderType(editingWorkOrder.orderType || 'STANDARD');
        setParentWorkOrderId(editingWorkOrder.parentWorkOrderId || '');
        setParentWorkOrderTitle(editingWorkOrder.parentWorkOrderTitle || '');
        setTargetChildCount(editingWorkOrder.targetChildCount || 4);
        setAssetLinks(editingWorkOrder.assetLinks || []);
        setReferenceImages(editingWorkOrder.referenceImages || []);
        setFileLink(editingWorkOrder.fileLink || '');
        setCurrentPreviewUrl(editingWorkOrder.currentPreviewUrl || '');
        if (editingWorkOrder.targetDeadline) {
          const dl = editingWorkOrder.targetDeadline.slice(0, 16);
          setTargetDeadline(dl);
          setInitialTimeEstimate(
            editingWorkOrder.initialTimeEstimate ||
            calculateWorkingDaysEstimate(editingWorkOrder.createdAt || new Date(), dl).formattedEstimate
          );
        } else {
          setInitialTimeEstimate(editingWorkOrder.initialTimeEstimate || '2 Hari Kerja');
        }
      } else if (initialData) {
        setClientName(initialData.clientName || (clients.length > 0 ? clients[0].name : ''));
        setMarketingName(initialData.marketingName || defaultMarketingName);
        setProjectName(initialData.projectName || '');
        setCategory(initialData.category || 'Social Media Post');
        setBriefDetails(initialData.briefDetails || '');
        setPriority(initialData.priority || 'HIGH');
        setDesignerName(initialData.designerName || '');
        setOrderType(initialData.orderType || (initialData.parentWorkOrderId ? 'CHILD' : 'STANDARD'));
        setParentWorkOrderId(initialData.parentWorkOrderId || '');
        setParentWorkOrderTitle(initialData.parentWorkOrderTitle || '');
        setTargetChildCount(initialData.targetChildCount || 4);
        setAssetLinks(initialData.assetLinks || []);
        setReferenceImages(initialData.referenceImages || []);
        setFileLink(initialData.fileLink || '');
        setCurrentPreviewUrl(initialData.currentPreviewUrl || '');
        const dl = initialData.targetDeadline 
          ? initialData.targetDeadline.slice(0, 16) 
          : new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 16);
        setTargetDeadline(dl);
        setInitialTimeEstimate(
          initialData.initialTimeEstimate || 
          calculateWorkingDaysEstimate(new Date(), dl).formattedEstimate
        );
      } else {
        setClientName(clients.length > 0 ? clients[0].name : '');
        setMarketingName(defaultMarketingName);
        setProjectName('');
        setBriefDetails('');
        setDesignerName('');
        setCategory('Social Media Post');
        setPriority('MEDIUM');
        setOrderType('STANDARD');
        setParentWorkOrderId('');
        setParentWorkOrderTitle('');
        setTargetChildCount(4);
        setAssetLinks([]);
        setReferenceImages([]);
        setFileLink('');
        setCurrentPreviewUrl('');
        const defaultDeadline = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 16);
        setTargetDeadline(defaultDeadline);
        const est = calculateWorkingDaysEstimate(new Date(), defaultDeadline);
        setInitialTimeEstimate(est.formattedEstimate);
      }
    }
  }, [isOpen, editingWorkOrder, initialData, defaultMarketingName, clients]);

  if (!isOpen) return null;

  const handleSelectParent = (parentId: string) => {
    setParentWorkOrderId(parentId);
    const foundParent = workOrders.find(w => w.id === parentId);
    if (foundParent) {
      setParentWorkOrderTitle(foundParent.projectName);
      if (foundParent.clientName) {
        setClientName(foundParent.clientName);
      }
      if (foundParent.marketingName && !marketingName) {
        setMarketingName(foundParent.marketingName);
      }
    } else {
      setParentWorkOrderTitle('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !projectName.trim() || !briefDetails.trim()) {
      setErrorMsg('Mohon lengkapi Nama Klien, Nama Proyek, dan Rincian Brief.');
      return;
    }

    if (orderType === 'CHILD' && !parentWorkOrderId) {
      setErrorMsg('Untuk membuat Work Order Anak, Anda wajib memilih Work Order Induk terkait.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await onSubmit({
        clientName: clientName.trim(),
        marketingName: marketingName.trim() || 'Marketing',
        projectName: projectName.trim(),
        category,
        briefDetails: briefDetails.trim(),
        targetDeadline,
        initialTimeEstimate,
        priority,
        designerName: designerName.trim() || undefined,
        linkedContentPlanId: editingWorkOrder ? editingWorkOrder.linkedContentPlanId : initialData?.sourcePlanId,
        orderType,
        parentWorkOrderId: orderType === 'CHILD' ? parentWorkOrderId : undefined,
        parentWorkOrderTitle: orderType === 'CHILD' ? parentWorkOrderTitle : undefined,
        targetChildCount: orderType === 'PARENT' ? Number(targetChildCount) || 1 : undefined,
        assetLinks: assetLinks.length > 0 ? assetLinks : undefined,
        referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        fileLink: fileLink.trim() || undefined,
        currentPreviewUrl: currentPreviewUrl.trim() || undefined
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menyimpan Work Order.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveNewClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) {
      setClientErrorMsg('Nama Perusahaan/Klien wajib diisi.');
      return;
    }

    setIsAddingClient(true);
    setClientErrorMsg('');
    try {
      const added = await createClient({
        name: newClientName.trim(),
        contactPerson: newClientPIC.trim() || undefined,
        email: newClientEmail.trim() || undefined,
        phone: newClientPhone.trim() || undefined,
        address: newClientAddress.trim() || undefined,
        notes: newClientNotes.trim() || undefined
      });

      if (onClientAdded) {
        onClientAdded(added);
      }
      setClientName(added.name);
      setShowAddClientModal(false);
      // Reset form
      setNewClientName('');
      setNewClientPIC('');
      setNewClientEmail('');
      setNewClientPhone('');
      setNewClientAddress('');
      setNewClientNotes('');
    } catch (err: any) {
      setClientErrorMsg(err.message || 'Gagal menyimpan data Klien.');
    } finally {
      setIsAddingClient(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-600/30 text-indigo-400">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold">
                  {editingWorkOrder ? `Edit Work Order (${editingWorkOrder.id})` : 'Buat Work Order Desain'}
                </h2>
                {editingWorkOrder && (editingWorkOrder.editCount || 0) > 0 && (
                  <span className="px-2 py-0.5 text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full">
                    Diedit {editingWorkOrder.editCount}x
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {editingWorkOrder 
                  ? 'Perbarui rincian brief atau data work order' 
                  : 'Pilih tipe Work Order Induk (Master Plan), Anak (Sub-Task Konten), atau Standar'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Tipe Work Order Selector (Induk vs Anak vs Standar) */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <label className="block text-xs font-bold text-slate-800">
              Tipe Work Order & Hierarki <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOrderType('STANDARD');
                  setParentWorkOrderId('');
                  setParentWorkOrderTitle('');
                }}
                className={`p-2.5 rounded-xl border text-left flex flex-col gap-1 transition ${
                  orderType === 'STANDARD'
                    ? 'bg-blue-50 border-blue-400 text-blue-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/70'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                  <span>Standar (Tunggal)</span>
                </div>
                <p className="text-[10px] text-slate-500 line-clamp-2">
                  Order desain mandiri independen biasa.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrderType('PARENT');
                  setParentWorkOrderId('');
                  setParentWorkOrderTitle('');
                }}
                className={`p-2.5 rounded-xl border text-left flex flex-col gap-1 transition ${
                  orderType === 'PARENT'
                    ? 'bg-purple-50 border-purple-400 text-purple-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/70'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <Crown className="w-3.5 h-3.5 text-purple-600" />
                  <span>WO Induk (Master)</span>
                </div>
                <p className="text-[10px] text-slate-500 line-clamp-2">
                  Untuk marketing (cth: Rencana Konten 1 Bulan).
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrderType('CHILD');
                  if (!parentWorkOrderId && parentWorkOrders.length > 0) {
                    handleSelectParent(parentWorkOrders[0].id);
                  }
                }}
                className={`p-2.5 rounded-xl border text-left flex flex-col gap-1 transition ${
                  orderType === 'CHILD'
                    ? 'bg-amber-50 border-amber-400 text-amber-900 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/70'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <GitFork className="w-3.5 h-3.5 text-amber-600" />
                  <span>WO Anak (Sub-Task)</span>
                </div>
                <p className="text-[10px] text-slate-500 line-clamp-2">
                  Untuk tiap konten spesifik di bawah WO Induk.
                </p>
              </button>
            </div>

            {/* If PARENT selected -> target child count */}
            {orderType === 'PARENT' && (
              <div className="p-3 bg-purple-100/60 border border-purple-200 rounded-lg text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-purple-900 flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-purple-700" /> Target Jumlah Konten Anak (Sub-Task)
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={targetChildCount}
                      onChange={(e) => setTargetChildCount(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-16 px-2 py-1 bg-white border border-purple-300 rounded-md text-center font-bold text-purple-900 text-xs"
                    />
                    <span className="text-purple-800 font-medium">Konten</span>
                  </div>
                </div>
                <p className="text-[11px] text-purple-800">
                  Setelah WO Induk ini dibuat, Konten Kreator & Tim dapat menambahkan Work Order Anak untuk setiap feed/reels/desain spesifik di bawah payung kampanye ini.
                </p>
              </div>
            )}

            {/* If CHILD selected -> choose parent WO */}
            {orderType === 'CHILD' && (
              <div className="p-3 bg-amber-100/60 border border-amber-200 rounded-lg text-xs space-y-2">
                <label className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <GitFork className="w-4 h-4 text-amber-700" /> Pilih Work Order Induk (Master Plan) <span className="text-rose-500">*</span>
                </label>
                {parentWorkOrders.length > 0 ? (
                  <select
                    value={parentWorkOrderId}
                    onChange={(e) => handleSelectParent(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs text-amber-950 font-medium focus:ring-2 focus:ring-amber-500 outline-none"
                  >
                    <option value="">-- Pilih Work Order Induk Terkait --</option>
                    {parentWorkOrders.map(p => (
                      <option key={p.id} value={p.id}>
                        [{p.id}] {p.projectName} (Klien: {p.clientName} | Target: {p.targetChildCount || p.childCount || 1} konten)
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                    ⚠️ Belum ada Work Order Induk yang tersedia. Silakan buat Work Order Induk terlebih dahulu, atau pilih tipe Standar.
                  </div>
                )}
              </div>
            )}
          </div>

          {initialData?.sourcePlanId && (
            <div className="p-3 bg-pink-50 border border-pink-200 text-pink-900 text-xs rounded-xl flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-base">📅</span>
                <div>
                  <span className="font-bold block">Terhubung Eksklusif ke Jadwal Konten: #{initialData.sourcePlanId}</span>
                  <span className="text-[11px] text-pink-700">Work order ini terisolasi 1-to-1 khusus untuk butir rencana konten ini (tidak akan mencampur konten lain pada tanggal yang sama).</span>
                </div>
              </div>
              <span className="px-2 py-0.5 bg-pink-200/80 text-pink-800 rounded-md font-mono font-bold text-[10px] shrink-0">
                1:1 Linked
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Nama Klien Dropdown & Add Button */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Nama Klien / Perusahaan <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowAddClientModal(true)}
                  className="text-[11px] font-medium text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Tambah Klien Baru
                </button>
              </div>
              <div className="relative">
                <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                {clients.length > 0 ? (
                  <select
                    value={clientName}
                    onChange={(e) => {
                      if (e.target.value === '__ADD_NEW__') {
                        setShowAddClientModal(true);
                      } else {
                        setClientName(e.target.value);
                      }
                    }}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition bg-white"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} {c.contactPerson ? `(${c.contactPerson})` : ''}
                      </option>
                    ))}
                    {/* Fallback if current clientName is not in list */}
                    {clientName && !clients.some(c => c.name === clientName) && (
                      <option value={clientName}>{clientName}</option>
                    )}
                    <option value="__ADD_NEW__" className="font-semibold text-indigo-600">
                      + Tambah Klien / Perusahaan Baru...
                    </option>
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    placeholder="cth: PT Nusantara Food"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                  />
                )}
              </div>
            </div>

            {/* Nama Marketing */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Marketing / PIC Pembuat <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  placeholder="Nama Marketing"
                  value={marketingName}
                  onChange={(e) => setMarketingName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* Nama Proyek */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Proyek Desain <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder={
                orderType === 'PARENT'
                  ? 'cth: Konten Plan Instagram Bulan Maret 2026'
                  : orderType === 'CHILD'
                  ? 'cth: Konten #01 - Infografis Tips Branding Produk'
                  : 'cth: Banner Promo Flash Sale 17 Agustus 1200x400'
              }
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Kategori Design */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kategori Desain <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Layers className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DesignCategory)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition bg-white"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Prioritas */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tingkat Prioritas <span className="text-rose-500">*</span>
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition bg-white"
              >
                <option value="LOW">Rendah (Low)</option>
                <option value="MEDIUM">Sedang (Medium)</option>
                <option value="HIGH">Tinggi (High)</option>
                <option value="URGENT">URGENT (Mendesak)</option>
              </select>
            </div>
          </div>

          {/* Brief Detail */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Rincian Brief & Spesifikasi Desain <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              placeholder={
                orderType === 'PARENT'
                  ? 'Tuliskan strategi konten plan induk sebulan, objektif kampanye, target audiens, pilar konten, dan arahan visual master...'
                  : 'Tuliskan spesifikasi lengkap (ukuran, warna utama, teks/copywriting wajib, konsep visual, sasaran audiens, link referensi, dll)...'
              }
              value={briefDetails}
              onChange={(e) => setBriefDetails(e.target.value)}
              className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
            />
          </div>

          {/* Lampiran Link & Gambar Referensi jika dibuat dari Content Plan */}
          {(assetLinks.length > 0 || referenceImages.length > 0 || fileLink) && (
            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-indigo-950 flex items-center gap-1.5">
                  📎 Aset & Referensi Terlampir (Dari Rencana Konten)
                </span>
                <span className="text-[10px] text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full font-bold">
                  {assetLinks.length} Tautan • {referenceImages.length} Referensi Gambar
                </span>
              </div>

              {/* Link List */}
              {assetLinks.length > 0 && (
                <div className="space-y-1.5">
                  {assetLinks.map((l, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 p-1.5 bg-white rounded-lg border border-indigo-100 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-slate-800 shrink-0">{l.title || 'Link Aset'}:</span>
                        <span className="text-indigo-600 truncate font-mono text-[10px]">{l.url}</span>
                      </div>
                      <a
                        href={l.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-700 hover:text-indigo-900 font-bold shrink-0 text-[10px] underline"
                      >
                        Buka ↗
                      </a>
                    </div>
                  ))}
                </div>
              )}

              {/* Image Previews */}
              {referenceImages.length > 0 && (
                <div className="pt-1">
                  <div className="flex gap-2 overflow-x-auto py-1">
                    {referenceImages.map((img, i) => (
                      <div key={i} className="relative group shrink-0 w-14 h-14 rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
                        <img src={img} alt={`Ref ${i+1}`} className="w-full h-full object-cover" />
                        <span className="absolute bottom-0 right-0 bg-black/60 text-[8px] text-white px-1 rounded-tl font-bold">
                          #{i+1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Target Deadline */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Target Deadline <span className="text-rose-500">*</span>
                </label>
                <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Auto Estimasi
                </span>
              </div>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="datetime-local"
                  required
                  value={targetDeadline}
                  onChange={(e) => handleDeadlineChange(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition bg-white"
                />
              </div>
            </div>

            {/* Estimasi Pengerjaan Awal */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Estimasi Waktu Pengerjaan
                </label>
                <button
                  type="button"
                  onClick={() => handleDeadlineChange(targetDeadline)}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                  title="Hitung ulang hari kerja aktif"
                >
                  <Sparkles className="w-3 h-3 text-indigo-500" />
                  Hitung Ulang
                </button>
              </div>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  placeholder="cth: 3 Hari Kerja"
                  value={initialTimeEstimate}
                  onChange={(e) => setInitialTimeEstimate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition"
                />
              </div>
            </div>
          </div>

          {/* Working Days Breakdown Banner */}
          <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl text-[11px] text-slate-600 flex items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-medium text-slate-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
              <span>
                <strong>{calculatedEstimateInfo.workingDays} Hari Kerja Efektif</strong>
                {' '}(Dihitung dari tgl dibuat s/d deadline).
              </span>
            </div>
            <div className="text-[10px] text-slate-500 font-normal shrink-0">
              Sabtu, Minggu & Tanggal Merah (Off)
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-lg shadow-indigo-600/30 flex items-center gap-2 transition disabled:opacity-50"
            >
              {isSubmitting 
                ? 'Menyimpan...' 
                : editingWorkOrder 
                  ? 'Simpan Perubahan Work Order' 
                  : orderType === 'PARENT'
                  ? 'Buat Work Order Induk (Master Plan)'
                  : orderType === 'CHILD'
                  ? 'Buat Work Order Anak (Sub-Task)'
                  : 'Kirim Work Order Ke Antrian'}
            </button>
          </div>
        </form>
      </div>

      {/* Nested Modal: Add New Client */}
      {showAddClientModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-800">Tambah Data Klien / Perusahaan</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddClientModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {clientErrorMsg && (
              <div className="p-3 mb-3 bg-rose-50 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{clientErrorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSaveNewClient} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Klien / Perusahaan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="cth: PT Karya Nusantara Utama"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kontak PIC (Person In Charge)
                </label>
                <input
                  type="text"
                  placeholder="cth: Ibu Ratna / Mas Budi"
                  value={newClientPIC}
                  onChange={(e) => setNewClientPIC(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    placeholder="klien@perusahaan.com"
                    value={newClientEmail}
                    onChange={(e) => setNewClientEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Telepon / WA
                  </label>
                  <input
                    type="text"
                    placeholder="08123456789"
                    value={newClientPhone}
                    onChange={(e) => setNewClientPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alamat Kantor (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="cth: Jl. Sudirman No. 45, Jakarta"
                  value={newClientAddress}
                  onChange={(e) => setNewClientAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan / Keterangan Klien
                </label>
                <textarea
                  rows={2}
                  placeholder="Catatan profil brand, guideline warna, dll..."
                  value={newClientNotes}
                  onChange={(e) => setNewClientNotes(e.target.value)}
                  className="w-full p-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddClientModal(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAddingClient}
                  className="px-4 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg flex items-center gap-1 shadow-md"
                >
                  <Check className="w-3.5 h-3.5" />
                  {isAddingClient ? 'Menyimpan...' : 'Simpan Klien Ke Database'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};


