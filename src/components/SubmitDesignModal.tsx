import React, { useState } from 'react';
import { X, Upload, Image as ImageIcon, ExternalLink, Clock, FileText, AlertCircle, Sparkles, Plus, Trash2, Layers, CheckCircle2 } from 'lucide-react';
import { WorkOrder, StorySlideItem } from '../types';
import { getDirectImageUrl } from '../lib/formatters';

interface SubmitDesignModalProps {
  isOpen: boolean;
  onClose: () => void;
  workOrder: WorkOrder | null;
  onSubmitDesign: (
    id: string,
    data: {
      previewUrl: string;
      fileLink: string;
      designerNotes: string;
      designerName: string;
      designerTimeEstimate: string;
      storySlides?: StorySlideItem[];
    }
  ) => Promise<void>;
  defaultDesignerName?: string;
}

const SAMPLE_PRESETS = [
  { label: 'Social Media Feed', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80' },
  { label: 'Logo & Branding', url: 'https://images.unsplash.com/photo-1626785774573-4b799315345d?auto=format&fit=crop&w=1000&q=80' },
  { label: 'Banner & Poster', url: 'https://images.unsplash.com/photo-1542744094-3a31b272c490?auto=format&fit=crop&w=1000&q=80' },
  { label: 'Kemasan Box', url: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=1000&q=80' }
];

const STORY_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=800&q=80'
];

export const SubmitDesignModal: React.FC<SubmitDesignModalProps> = ({
  isOpen,
  onClose,
  workOrder,
  onSubmitDesign,
  defaultDesignerName = 'Budi Santoso'
}) => {
  const [previewUrl, setPreviewUrl] = useState('');
  const [fileLink, setFileLink] = useState('');
  const [designerNotes, setDesignerNotes] = useState('');
  const [designerName, setDesignerName] = useState(defaultDesignerName);
  const [designerTimeEstimate, setDesignerTimeEstimate] = useState('Selesai Tepat Waktu');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Instagram Story Multi-Slide State
  const [isStoryMode, setIsStoryMode] = useState(false);
  const [storySlides, setStorySlides] = useState<StorySlideItem[]>([
    { slideNumber: 1, title: 'Slide 1: Hook Pembuka', url: '' },
    { slideNumber: 2, title: 'Slide 2: Isi Pesan', url: '' },
    { slideNumber: 3, title: 'Slide 3: Call to Action', url: '' }
  ]);
  const [bulkStoryText, setBulkStoryText] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);

  React.useEffect(() => {
    if (workOrder && isOpen) {
      setPreviewUrl(workOrder.currentPreviewUrl || '');
      setFileLink(workOrder.fileLink || '');
      setDesignerNotes('');
      setDesignerName(workOrder.designerName || defaultDesignerName);
      setDesignerTimeEstimate(workOrder.designerTimeEstimate || 'Selesai Tepat Waktu');
      setErrorMsg('');

      // Auto detect story format or existing slides
      const isStoryDetected = (workOrder.projectName + ' ' + (workOrder.category || '') + ' ' + (workOrder.briefDetails || '')).toLowerCase().includes('story') ||
        Boolean(workOrder.storySlides && workOrder.storySlides.length > 0);
      
      setIsStoryMode(isStoryDetected);
      if (workOrder.storySlides && workOrder.storySlides.length > 0) {
        setStorySlides(workOrder.storySlides);
      } else if (isStoryDetected) {
        // Initialize 5 default daily story slides
        setStorySlides([
          { slideNumber: 1, title: 'Story 1: Hook / Teaser', url: '' },
          { slideNumber: 2, title: 'Story 2: Penjelasan Produk', url: '' },
          { slideNumber: 3, title: 'Story 3: Testimoni / Social Proof', url: '' },
          { slideNumber: 4, title: 'Story 4: Promo / Diskon', url: '' },
          { slideNumber: 5, title: 'Story 5: CTA / Link Stiker', url: '' }
        ]);
      }
    }
  }, [workOrder, isOpen, defaultDesignerName]);

  if (!isOpen || !workOrder) return null;

  const handleAddSlide = () => {
    setStorySlides(prev => [
      ...prev,
      { slideNumber: prev.length + 1, title: `Story ${prev.length + 1}`, url: '' }
    ]);
  };

  const handleRemoveSlide = (idx: number) => {
    setStorySlides(prev => {
      const filtered = prev.filter((_, i) => i !== idx);
      return filtered.map((item, i) => ({ ...item, slideNumber: i + 1 }));
    });
  };

  const handleSlideChange = (idx: number, field: 'title' | 'url', value: string) => {
    setStorySlides(prev => {
      const updated = [...prev];
      const directVal = field === 'url' ? getDirectImageUrl(value) : value;
      updated[idx] = { ...updated[idx], [field]: directVal };
      return updated;
    });
  };

  const handleApplyBulkPaste = () => {
    if (!bulkStoryText.trim()) return;
    const lines = bulkStoryText.split('\n').map(l => l.trim()).filter(Boolean);
    const newSlides: StorySlideItem[] = lines.map((line, idx) => ({
      slideNumber: idx + 1,
      title: `Story ${idx + 1}`,
      url: getDirectImageUrl(line)
    }));
    if (newSlides.length > 0) {
      setStorySlides(newSlides);
      if (newSlides[0].url && !previewUrl) {
        setPreviewUrl(newSlides[0].url);
      }
      setShowBulkPaste(false);
      setBulkStoryText('');
    }
  };

  const handleFillDemoStories = () => {
    setStorySlides(
      STORY_PRESETS.map((url, i) => ({
        slideNumber: i + 1,
        title: `Story ${i + 1}: ${i === 0 ? 'Opening Hook' : i === STORY_PRESETS.length - 1 ? 'Closing CTA' : 'Highlight Produk'}`,
        url
      }))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    let finalPreview = previewUrl.trim();
    let finalStorySlides: StorySlideItem[] | undefined = undefined;

    if (isStoryMode) {
      const filledSlides = storySlides.filter(s => s.url && s.url.trim());
      if (filledSlides.length === 0 && !finalPreview) {
        setErrorMsg('Harap masukkan minimal 1 URL gambar/slide Story.');
        return;
      }
      finalStorySlides = storySlides;
      if (!finalPreview && filledSlides.length > 0) {
        finalPreview = filledSlides[0].url;
      }
    } else {
      if (!finalPreview) {
        setErrorMsg('URL Gambar Preview Desain wajib diisi.');
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await onSubmitDesign(workOrder.id, {
        previewUrl: finalPreview,
        fileLink: fileLink.trim(),
        designerNotes: designerNotes.trim(),
        designerName: designerName.trim() || 'Desainer',
        designerTimeEstimate,
        storySlides: finalStorySlides
      });
      setPreviewUrl('');
      setFileLink('');
      setDesignerNotes('');
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal mengunggah hasil desain.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-600/30 text-indigo-400">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Upload Hasil Desain & Deliverable</h2>
              <p className="text-xs text-slate-400">Kirim hasil pengerjaan untuk di-review Marketing & Klien ({workOrder.id})</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Project Title Summary */}
          <div className="bg-indigo-50/80 border border-indigo-100 p-3 rounded-xl text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-indigo-900">{workOrder.projectName}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                {workOrder.id}
              </span>
            </div>
            <div className="text-slate-600">Klien: <span className="font-semibold text-slate-800">{workOrder.clientName}</span> | Kategori: {workOrder.category}</div>
          </div>

          {/* Mode Switcher: Multi-Slide Story vs Regular Design */}
          <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-lg ${isStoryMode ? 'bg-fuchsia-100 text-fuchsia-700' : 'bg-slate-200 text-slate-600'}`}>
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-800">Mode Upload Instagram Story (Multi-Slide 5-10 Story)</div>
                <div className="text-[11px] text-slate-500">Aktifkan untuk mengunggah beberapa slide story sekaligus dalam satu batch harian.</div>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isStoryMode}
                onChange={(e) => setIsStoryMode(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-fuchsia-600"></div>
            </label>
          </div>

          {/* ========================================== */}
          {/* MULTI-SLIDE INSTAGRAM STORY UPLOAD SECTION */}
          {/* ========================================== */}
          {isStoryMode ? (
            <div className="border border-fuchsia-200 bg-fuchsia-50/40 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-fuchsia-900">Daftar Slide Story ({storySlides.length} Slide)</span>
                  <span className="text-[10px] text-fuchsia-700 bg-fuchsia-100 px-2 py-0.5 rounded-full font-medium">Harian (5-10 Story)</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleFillDemoStories}
                    className="text-[10px] font-semibold text-fuchsia-700 bg-fuchsia-100 hover:bg-fuchsia-200 px-2.5 py-1 rounded-lg transition"
                  >
                    Isi Preset 5 Slide Demo
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBulkPaste(!showBulkPaste)}
                    className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-lg transition"
                  >
                    {showBulkPaste ? 'Tutup Paste Massal' : 'Paste Banyak URL'}
                  </button>
                  <button
                    type="button"
                    onClick={handleAddSlide}
                    className="text-[10px] font-semibold text-white bg-fuchsia-600 hover:bg-fuchsia-500 px-2.5 py-1 rounded-lg flex items-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Slide
                  </button>
                </div>
              </div>

              {/* Bulk Paste Dialog */}
              {showBulkPaste && (
                <div className="p-3 bg-white border border-fuchsia-200 rounded-xl space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Paste daftar URL gambar Story (1 baris = 1 slide story):
                  </label>
                  <textarea
                    rows={4}
                    value={bulkStoryText}
                    onChange={(e) => setBulkStoryText(e.target.value)}
                    placeholder={`https://i.ibb.co/story1.jpg\nhttps://i.ibb.co/story2.jpg\nhttps://i.ibb.co/story3.jpg`}
                    className="w-full p-2 text-xs font-mono border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-fuchsia-500"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleApplyBulkPaste}
                      className="px-3 py-1 bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-semibold rounded-lg"
                    >
                      Terapkan URL ke Slide
                    </button>
                  </div>
                </div>
              )}

              {/* Slide items list */}
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {storySlides.map((slide, idx) => (
                  <div key={idx} className="p-2.5 bg-white border border-slate-200 rounded-xl flex items-center gap-3 shadow-sm hover:border-fuchsia-300 transition">
                    {/* Thumbnail */}
                    <div className="w-12 h-14 bg-slate-100 rounded-lg border overflow-hidden shrink-0 flex items-center justify-center">
                      {slide.url ? (
                        <img
                          src={getDirectImageUrl(slide.url)}
                          alt={`Slide ${slide.slideNumber}`}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = 'https://via.placeholder.com/60?text=Error';
                          }}
                        />
                      ) : (
                        <span className="text-[10px] font-bold text-slate-400">S{slide.slideNumber}</span>
                      )}
                    </div>

                    {/* Inputs */}
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder={`Judul / Topik Slide ${slide.slideNumber}`}
                        value={slide.title || ''}
                        onChange={(e) => handleSlideChange(idx, 'title', e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-fuchsia-500"
                      />
                      <input
                        type="url"
                        placeholder="Direct Link URL Gambar Slide (JPG/PNG)"
                        value={slide.url || ''}
                        onChange={(e) => handleSlideChange(idx, 'url', e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-fuchsia-500 font-mono"
                      />
                    </div>

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={() => handleRemoveSlide(idx)}
                      disabled={storySlides.length <= 1}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition disabled:opacity-30 shrink-0"
                      title="Hapus Slide Ini"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* ========================================== */
            /* SINGLE IMAGE PREVIEW UPLOAD SECTION        */
            /* ========================================== */
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL Preview Desain (Direct Link Gambar JPG/PNG) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <ImageIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="url"
                  placeholder="https://i.ibb.co/xxxxx/gambar.png atau URL direct link gambar"
                  value={previewUrl}
                  onChange={(e) => setPreviewUrl(e.target.value)}
                  onBlur={() => {
                    if (previewUrl) {
                      setPreviewUrl(getDirectImageUrl(previewUrl));
                    }
                  }}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              {/* Quick Presets for Demo */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-slate-500 font-medium">Contoh Preset Demo:</span>
                {SAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setPreviewUrl(preset.url)}
                    className="text-[10px] px-2 py-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 border border-slate-200 font-medium transition"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Live Image Thumbnail Preview */}
              {previewUrl && (
                <div className="mt-2 p-2.5 border border-slate-200 rounded-xl bg-slate-50 flex items-center gap-3">
                  <div className="w-16 h-16 rounded-lg bg-slate-200 overflow-hidden shrink-0 border relative">
                    <img 
                      src={getDirectImageUrl(previewUrl)} 
                      alt="Preview" 
                      className="w-full h-full object-cover" 
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = 'https://via.placeholder.com/150?text=Error+Loading';
                      }} 
                    />
                  </div>
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <span className="font-bold text-slate-800 block">Preview Tampilan Gambar</span>
                    <span className="text-[11px] text-slate-500 block">Draft Versi {(workOrder.revisions?.length || 0) + 1}</span>
                    {getDirectImageUrl(previewUrl) !== previewUrl && (
                      <span className="text-[10px] text-emerald-700 bg-emerald-50 font-semibold px-1.5 py-0.5 rounded border border-emerald-200 inline-block">
                        ✓ Link otomatis dikonversi ke Direct Link
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Link File Master (Drive / Figma / Master File) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Link File Master / Project (Google Drive / Figma / Cloud Storage)
            </label>
            <div className="relative">
              <ExternalLink className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="url"
                placeholder="https://drive.google.com/file/d/... atau https://figma.com/..."
                value={fileLink}
                onChange={(e) => setFileLink(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Nama Desainer */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Desainer
              </label>
              <input
                type="text"
                value={designerName}
                onChange={(e) => setDesignerName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            {/* Estimasi Selesai */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Status Estimasi Penyelesaian
              </label>
              <input
                type="text"
                value={designerTimeEstimate}
                onChange={(e) => setDesignerTimeEstimate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="cth: Selesai Tepat Waktu"
              />
            </div>
          </div>

          {/* Catatan Desainer */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Catatan / Keterangan dari Desainer
            </label>
            <textarea
              rows={2}
              placeholder="Tuliskan penjelasan konsep, revisi yang sudah dilakukan, atau instruksi penggunaan file..."
              value={designerNotes}
              onChange={(e) => setDesignerNotes(e.target.value)}
              className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          {/* Submit Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-lg shadow-indigo-600/30 flex items-center gap-2 transition disabled:opacity-50"
            >
              {isSubmitting ? 'Mengunggah...' : 'Kirim Untuk Approval Marketing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

