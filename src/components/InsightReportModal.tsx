import React, { useState, useEffect } from 'react';
import {
  X,
  Save,
  TrendingUp,
  Video,
  Instagram,
  ShoppingBag,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  DollarSign,
  MousePointer,
  Clock,
  UserCheck,
  Sparkles,
  Layers,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { InsightReport, InsightPlatformType, InsightSlideMetric } from '../types';
import { formatCurrencyIDR, getDirectImageUrl } from '../lib/formatters';

interface InsightReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: InsightReport | null;
  onSave: (id: string, data: Partial<InsightReport>) => Promise<void>;
  currentUserRole?: string;
  currentUserName?: string;
}

export const InsightReportModal: React.FC<InsightReportModalProps> = ({
  isOpen,
  onClose,
  report,
  onSave,
  currentUserRole,
  currentUserName = 'User'
}) => {
  const [formData, setFormData] = useState<Partial<InsightReport>>({});
  const [slideMetrics, setSlideMetrics] = useState<InsightSlideMetric[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [activeSlideTab, setActiveSlideTab] = useState(0);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (report && isOpen) {
      setFormData({
        views: report.views || 0,
        likes: report.likes || 0,
        comments: report.comments || 0,
        shares: report.shares || 0,
        reach: report.reach || 0,
        impressions: report.impressions || 0,
        publishedUrl: report.publishedUrl || '',
        publishedDate: report.publishedDate || new Date().toISOString().split('T')[0],
        notes: report.notes || '',
        keyLearning: report.keyLearning || '',
        status: report.status || 'PENDING',

        // Shopee
        shopeeOrders: report.shopeeOrders || 0,
        shopeeGmv: report.shopeeGmv || 0,
        shopeeProductClicks: report.shopeeProductClicks || 0,
        averageWatchTimeSeconds: report.averageWatchTimeSeconds || 0,

        // TikTok
        saves: report.saves || 0,
        totalPlayTimeHours: report.totalPlayTimeHours || 0,
        fullWatchRatePercent: report.fullWatchRatePercent || 0,
        newFollowers: report.newFollowers || 0,

        // Instagram Story
        storyReplies: report.storyReplies || 0,
        storyLinkClicks: report.storyLinkClicks || 0,
        storyExits: report.storyExits || 0,
        storyForwardTaps: report.storyForwardTaps || 0,
        storyBackTaps: report.storyBackTaps || 0,
        storySlideCount: report.storySlideCount || (report.storySlides?.length || 5)
      });

      // Populate slide metrics if story
      const slides = report.storySlides && report.storySlides.length > 0 ? report.storySlides : [];
      const slideCount = report.storySlideCount || (slides.length > 0 ? slides.length : 5);
      
      const existingMetrics = report.storyPerSlideMetrics || [];
      const initialMetrics: InsightSlideMetric[] = [];
      for (let i = 0; i < Math.max(slideCount, slides.length, 1); i++) {
        const found = existingMetrics.find(m => m.slideNumber === i + 1);
        initialMetrics.push({
          slideNumber: i + 1,
          title: slides[i]?.title || found?.title || `Story Slide ${i + 1}`,
          url: slides[i]?.url || found?.url || '',
          views: found?.views || 0,
          forwardTaps: found?.forwardTaps || 0,
          backTaps: found?.backTaps || 0,
          exits: found?.exits || 0,
          replies: found?.replies || 0
        });
      }
      setSlideMetrics(initialMetrics);
      setActiveSlideTab(0);
      setSuccessMsg('');
      setErrorMsg('');
    }
  }, [report, isOpen]);

  if (!isOpen || !report) return null;

  const platformType = report.platformType;

  const handleFieldChange = (field: keyof InsightReport, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSlideMetricChange = (index: number, field: keyof InsightSlideMetric, value: number) => {
    setSlideMetrics(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        [field]: Number(value) || 0
      };

      // Auto update total Story metrics from sum of slides
      if (field === 'views' && index === 0) {
        setFormData(f => ({ ...f, views: Number(value) || f.views }));
      }
      if (field === 'replies') {
        const totalReplies = updated.reduce((sum, s) => sum + (s.replies || 0), 0);
        setFormData(f => ({ ...f, storyReplies: totalReplies }));
      }
      if (field === 'exits') {
        const totalExits = updated.reduce((sum, s) => sum + (s.exits || 0), 0);
        setFormData(f => ({ ...f, storyExits: totalExits }));
      }

      return updated;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const cleanedData: Partial<InsightReport> = {
        ...formData,
        views: Number(formData.views) || 0,
        likes: Number(formData.likes) || 0,
        comments: Number(formData.comments) || 0,
        shares: Number(formData.shares) || 0,
        reach: Number(formData.reach) || 0,
        impressions: Number(formData.impressions) || 0,
        shopeeOrders: Number(formData.shopeeOrders) || 0,
        shopeeGmv: Number(formData.shopeeGmv) || 0,
        shopeeProductClicks: Number(formData.shopeeProductClicks) || 0,
        averageWatchTimeSeconds: Number(formData.averageWatchTimeSeconds) || 0,
        saves: Number(formData.saves) || 0,
        totalPlayTimeHours: Number(formData.totalPlayTimeHours) || 0,
        fullWatchRatePercent: Number(formData.fullWatchRatePercent) || 0,
        newFollowers: Number(formData.newFollowers) || 0,
        storyReplies: Number(formData.storyReplies) || 0,
        storyLinkClicks: Number(formData.storyLinkClicks) || 0,
        storyExits: Number(formData.storyExits) || 0,
        storyForwardTaps: Number(formData.storyForwardTaps) || 0,
        storyBackTaps: Number(formData.storyBackTaps) || 0,
        storyPerSlideMetrics: platformType === 'INSTAGRAM_STORY' ? slideMetrics : undefined,
        updatedBy: currentUserName,
        status: 'FILLED'
      };

      await onSave(report.id, cleanedData);
      setSuccessMsg('Laporan insight berhasil disimpan!');
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menyimpan laporan insight.');
    } finally {
      setIsSaving(false);
    }
  };

  // Calculations
  const views = Number(formData.views) || 0;
  const likes = Number(formData.likes) || 0;
  const comments = Number(formData.comments) || 0;
  const shares = Number(formData.shares) || 0;
  const saves = Number(formData.saves) || 0;
  const totalInteractions = likes + comments + shares + saves;
  const calcEngagement = views > 0 ? ((totalInteractions / views) * 100).toFixed(2) : '0.00';

  const shopeeOrders = Number(formData.shopeeOrders) || 0;
  const shopeeGmv = Number(formData.shopeeGmv) || 0;
  const shopeeClicks = Number(formData.shopeeProductClicks) || 0;
  const conversionRate = shopeeClicks > 0 ? ((shopeeOrders / shopeeClicks) * 100).toFixed(1) : '0.0';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl text-white ${
              platformType === 'SHOPEE_VIDEO' ? 'bg-amber-600' :
              platformType === 'TIKTOK' ? 'bg-slate-800 border border-slate-700' :
              'bg-gradient-to-tr from-amber-500 via-rose-500 to-fuchsia-600'
            }`}>
              {platformType === 'SHOPEE_VIDEO' ? <ShoppingBag className="w-5 h-5" /> :
               platformType === 'TIKTOK' ? <Video className="w-5 h-5" /> :
               <Instagram className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold">
                  {platformType === 'SHOPEE_VIDEO' ? 'Laporan Insight Shopee Video' :
                   platformType === 'TIKTOK' ? 'Laporan Insight TikTok Video' :
                   'Laporan Insight Instagram Story'}
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
                  {report.id}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {report.clientName} &bull; {report.titleTopic}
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

        <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Top Banner: Design Deliverable Details (Diambil dari hasil design) */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center gap-4">
            {/* Thumbnail Preview */}
            <div className="w-20 h-24 bg-slate-200 rounded-xl overflow-hidden shrink-0 border border-slate-300 relative">
              {report.previewUrl ? (
                <img
                  src={getDirectImageUrl(report.previewUrl)}
                  alt="Hasil Desain"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = 'https://via.placeholder.com/100?text=Design';
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-bold">
                  No Image
                </div>
              )}
            </div>

            {/* Info Deliverable */}
            <div className="flex-1 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">{report.titleTopic}</span>
                <span className="text-[11px] font-semibold text-slate-500">{report.categoryOrFormat}</span>
              </div>
              <div className="text-slate-600">Klien: <b className="text-slate-800">{report.clientName}</b></div>
              <div className="flex flex-wrap items-center gap-3 text-slate-500 text-[11px]">
                {report.designerName && <span>🎨 Desainer: <b>{report.designerName}</b></span>}
                {report.workOrderId && <span>📦 Work Order: <b>{report.workOrderId}</b></span>}
                {report.storySlides && report.storySlides.length > 0 && (
                  <span className="bg-fuchsia-100 text-fuchsia-800 px-2 py-0.5 rounded-full font-bold">
                    {report.storySlides.length} Slide Story
                  </span>
                )}
              </div>
              {report.fileLink && (
                <a
                  href={report.fileLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline pt-0.5"
                >
                  <ExternalLink className="w-3 h-3" /> Buka File Master Desain
                </a>
              )}
            </div>
          </div>

          {/* General Post Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal Publikasi / Tayang
              </label>
              <input
                type="date"
                value={formData.publishedDate || ''}
                onChange={(e) => handleFieldChange('publishedDate', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Link Live Post / Video / Konten Tayang
              </label>
              <input
                type="url"
                placeholder="https://shopee.co.id/... atau https://tiktok.com/@... atau Instagram link"
                value={formData.publishedUrl || ''}
                onChange={(e) => handleFieldChange('publishedUrl', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          {/* ======================================================== */}
          {/* PLATFORM SPECIFIC METRICS                                 */}
          {/* ======================================================== */}

          {/* 1. SHOPEE VIDEO SPECIFIC SECTION */}
          {platformType === 'SHOPEE_VIDEO' && (
            <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                    Metrik Penjualan & Konversi Shopee Video
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                  Conv Rate: {conversionRate}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Total Omset / GMV (Rp)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">Rp</span>
                    <input
                      type="number"
                      placeholder="0"
                      value={formData.shopeeGmv || ''}
                      onChange={(e) => handleFieldChange('shopeeGmv', e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs font-bold text-amber-950 border border-amber-300 rounded-xl bg-white focus:ring-2 focus:ring-amber-500 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pesanan Produk (Orders)
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={formData.shopeeOrders || ''}
                    onChange={(e) => handleFieldChange('shopeeOrders', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold text-slate-800 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Klik Keranjang / Produk
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={formData.shopeeProductClicks || ''}
                    onChange={(e) => handleFieldChange('shopeeProductClicks', e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rata-rata Durasi Tonton (Detik)
                </label>
                <input
                  type="number"
                  placeholder="Contoh: 14"
                  value={formData.averageWatchTimeSeconds || ''}
                  onChange={(e) => handleFieldChange('averageWatchTimeSeconds', e.target.value)}
                  className="w-full sm:w-1/2 px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>
            </div>
          )}

          {/* 2. TIKTOK SPECIFIC SECTION */}
          {platformType === 'TIKTOK' && (
            <div className="p-4 bg-slate-100 border border-slate-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-slate-900" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Metrik Retensi & Viralitas TikTok
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-slate-800 bg-slate-200 px-2 py-0.5 rounded-full">
                  Engage: {calcEngagement}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bookmark / Saves (Disimpan)
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={formData.saves || ''}
                    onChange={(e) => handleFieldChange('saves', e.target.value)}
                    className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    % Tonton Tuntas (Retention Rate)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Contoh: 32.5"
                      value={formData.fullWatchRatePercent || ''}
                      onChange={(e) => handleFieldChange('fullWatchRatePercent', e.target.value)}
                      className="w-full pr-8 pl-3 py-2 text-xs font-bold text-slate-900 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-slate-900 outline-none"
                    />
                    <span className="absolute right-3 top-2 text-xs font-bold text-slate-400">%</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Follower Baru Dari Video
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={formData.newFollowers || ''}
                    onChange={(e) => handleFieldChange('newFollowers', e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-slate-900 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Total Durasi Tonton (Jam)
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="Contoh: 45.2"
                  value={formData.totalPlayTimeHours || ''}
                  onChange={(e) => handleFieldChange('totalPlayTimeHours', e.target.value)}
                  className="w-full sm:w-1/2 px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-slate-900 outline-none"
                />
              </div>
            </div>
          )}

          {/* 3. INSTAGRAM STORY SPECIFIC SECTION (Multi-Slide Daily) */}
          {platformType === 'INSTAGRAM_STORY' && (
            <div className="p-4 bg-fuchsia-50/60 border border-fuchsia-200 rounded-2xl space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Instagram className="w-4 h-4 text-fuchsia-600" />
                  <h3 className="text-xs font-bold text-fuchsia-950 uppercase tracking-wider">
                    Metrik Instagram Story Harian ({slideMetrics.length} Slide)
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold text-fuchsia-900">
                  <span className="bg-fuchsia-100 px-2 py-0.5 rounded-full">
                    Total Balasan DM: {formData.storyReplies || 0}
                  </span>
                </div>
              </div>

              {/* Per-Slide Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {slideMetrics.map((slide, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSlideTab(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                      activeSlideTab === idx
                        ? 'bg-fuchsia-600 text-white shadow-md shadow-fuchsia-600/30'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-fuchsia-50'
                    }`}
                  >
                    <span>Slide {slide.slideNumber}</span>
                    {slide.views ? <span className="text-[10px] opacity-80 font-normal">({slide.views} view)</span> : null}
                  </button>
                ))}
              </div>

              {/* Active Slide Metric Form */}
              {slideMetrics[activeSlideTab] && (
                <div className="p-3 bg-white border border-fuchsia-200 rounded-xl space-y-3">
                  <div className="flex items-center gap-3">
                    {/* Slide Thumbnail */}
                    <div className="w-12 h-14 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                      {slideMetrics[activeSlideTab].url ? (
                        <img
                          src={getDirectImageUrl(slideMetrics[activeSlideTab].url)}
                          alt={`Slide ${activeSlideTab + 1}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-slate-400">
                          S{activeSlideTab + 1}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        {slideMetrics[activeSlideTab].title || `Slide Story ${activeSlideTab + 1}`}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Masukkan performa penonton khusus slide ini
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Penonton (Views)
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={slideMetrics[activeSlideTab].views || ''}
                        onChange={(e) => handleSlideMetricChange(activeSlideTab, 'views', Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded-lg outline-none focus:border-fuchsia-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Ketuk Maju (Forward)
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={slideMetrics[activeSlideTab].forwardTaps || ''}
                        onChange={(e) => handleSlideMetricChange(activeSlideTab, 'forwardTaps', Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-fuchsia-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Ketuk Kembali (Back)
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={slideMetrics[activeSlideTab].backTaps || ''}
                        onChange={(e) => handleSlideMetricChange(activeSlideTab, 'backTaps', Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-fuchsia-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Keluar (Exits)
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={slideMetrics[activeSlideTab].exits || ''}
                        onChange={(e) => handleSlideMetricChange(activeSlideTab, 'exits', Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-fuchsia-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Balasan DM (Replies) pada Slide Ini
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={slideMetrics[activeSlideTab].replies || ''}
                        onChange={(e) => handleSlideMetricChange(activeSlideTab, 'replies', Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs font-bold text-fuchsia-900 border border-slate-300 rounded-lg outline-none focus:border-fuchsia-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Klik Link Stiker Story (Jika ada)
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={formData.storyLinkClicks || ''}
                        onChange={(e) => handleFieldChange('storyLinkClicks', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-fuchsia-500"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Universal Performance Metrics (Views, Likes, Comments, Shares, Reach) */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-indigo-600" /> Metrik Universal (Traffic & Interaksi)
              </h3>
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
                Engagement Rate: {calcEngagement}%
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5 text-slate-400" /> Views / Tayangan
                </label>
                <input
                  type="number"
                  placeholder="0"
                  value={formData.views || ''}
                  onChange={(e) => handleFieldChange('views', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5 text-rose-400" /> Likes / Suka
                </label>
                <input
                  type="number"
                  placeholder="0"
                  value={formData.likes || ''}
                  onChange={(e) => handleFieldChange('likes', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5 text-blue-400" /> Comments / Komentar
                </label>
                <input
                  type="number"
                  placeholder="0"
                  value={formData.comments || ''}
                  onChange={(e) => handleFieldChange('comments', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Share2 className="w-3.5 h-3.5 text-emerald-400" /> Shares / Dibagikan
                </label>
                <input
                  type="number"
                  placeholder="0"
                  value={formData.shares || ''}
                  onChange={(e) => handleFieldChange('shares', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jangkauan Akun (Reach / Unique Users)
                </label>
                <input
                  type="number"
                  placeholder="0"
                  value={formData.reach || ''}
                  onChange={(e) => handleFieldChange('reach', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Total Impresi (Impressions)
                </label>
                <input
                  type="number"
                  placeholder="0"
                  value={formData.impressions || ''}
                  onChange={(e) => handleFieldChange('impressions', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Qualitative Notes & Key Learning */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Evaluasi / Faktor Keberhasilan
              </label>
              <textarea
                rows={2}
                placeholder="Contoh: Hook 3 detik pertama sangat efektif, audio trending membantu engagement..."
                value={formData.notes || ''}
                onChange={(e) => handleFieldChange('notes', e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Key Learning / Rekomendasi Konten Berikutnya
              </label>
              <textarea
                rows={2}
                placeholder="Contoh: Format storytelling video seperti ini bisa diulang minggu depan dengan produk varian lain..."
                value={formData.keyLearning || ''}
                onChange={(e) => handleFieldChange('keyLearning', e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between shrink-0">
            <div className="text-[11px] text-slate-400">
              Terakhir diubah oleh: <b className="text-slate-600">{report.updatedBy || 'User'}</b>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-lg shadow-indigo-600/30 flex items-center gap-2 transition disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {isSaving ? 'Menyimpan...' : 'Simpan Data Insight'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
