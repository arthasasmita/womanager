import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  X,
  Copy,
  Check,
  Send,
  Wand2,
  RefreshCw,
  Palette,
  Video,
  Megaphone,
  Layers,
  FileText,
  Lightbulb,
  ArrowRight
} from 'lucide-react';
import { generateAiContent } from '../services/api';

interface AiGenerateModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialRole?: string;
  initialTopic?: string;
  onApplyToTaskNote?: (text: string) => void;
}

export const AiGenerateModal: React.FC<AiGenerateModalProps> = ({
  isOpen,
  onClose,
  initialRole = 'DESIGNER',
  initialTopic = '',
  onApplyToTaskNote
}) => {
  const [selectedRole, setSelectedRole] = useState<string>(initialRole);
  const [prompt, setPrompt] = useState<string>(initialTopic);
  const [category, setCategory] = useState<string>('General');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generatedResult, setGeneratedResult] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      if (initialRole) setSelectedRole(initialRole);
      if (initialTopic) setPrompt(initialTopic);
      setErrorMsg('');
      setCopied(false);
    }
  }, [isOpen, initialRole, initialTopic]);

  if (!isOpen) return null;

  const quickTemplates: Record<string, { label: string; text: string; category: string }[]> = {
    DESIGNER: [
      {
        label: '🎨 Moodboard & Palet Warna',
        text: 'Buatkan konsep visual, color palette (dengan HEX codes), tipografi, dan moodboard untuk promosi produk fashion streetwear modern.',
        category: 'Visual & Moodboard'
      },
      {
        label: '✨ Prompt Midjourney / Flux',
        text: 'Buatkan prompt AI photorealistic Midjourney v6 untuk kemasan botol minuman herbal premium dengan latar studio minimalis dan pencahayaan natural.',
        category: 'Prompt AI'
      },
      {
        label: '📱 Layout Desain Feed Instagram',
        text: 'Rekomendasikan komposisi layout, penempatan focal point, dan whitespace untuk carousel Instagram edukasi 5 slide.',
        category: 'Layout Composition'
      }
    ],
    CONTENT_CREATOR: [
      {
        label: '🔥 3 Hook Video TikTok Viral',
        text: 'Buatkan 3 opsi hook video 3 detik pertama yang bikin orang berhenti scrolling untuk konten tips produktivitas kerja.',
        category: 'Video Hook'
      },
      {
        label: '🎬 Skrip Video 30-45 Detik',
        text: 'Buatkan outline skrip video TikTok/Reels 40 detik: Visual Shooting, Voice Over, dan Teks di Layar tentang cara menghemat budget promosi.',
        category: 'Script Outline'
      },
      {
        label: '📝 Caption & 10 Hashtag SEO',
        text: 'Buatkan caption Instagram yang memancing interaksi dan komentar untuk postingan portofolio desain logo baru, lengkap dengan CTA & hashtag.',
        category: 'Caption & SEO'
      }
    ],
    MARKETING: [
      {
        label: '📋 Draft Brief Work Order',
        text: 'Buatkan draft brief work order desain yang lengkap dan jelas untuk desainer grafis terkait kampanye promo bundling akhir bulan.',
        category: 'Work Order Brief'
      },
      {
        label: '💡 Pain Point & Angle Promo',
        text: 'Analisis masalah utama pemilik UMKM yang kesulitan membuat desain promosi dan buatkan 3 ide promo penawaran jasa desain yang menarik.',
        category: 'Marketing Strategy'
      },
      {
        label: '💬 Copywriting Follow-Up Leads',
        text: 'Buatkan template pesan WhatsApp follow-up yang ramah dan tidak memaksa untuk calon klien yang kemarin sempat menanyakan paket desain.',
        category: 'Copywriting Penawaran'
      }
    ]
  };

  const currentTemplates = quickTemplates[selectedRole] || quickTemplates.DESIGNER;

  const handleGenerate = async (customPrompt?: string) => {
    const textToGenerate = customPrompt || prompt;
    if (!textToGenerate.trim()) {
      setErrorMsg('Silakan masukkan topik, prompt, atau pilih salah satu template di bawah.');
      return;
    }

    setErrorMsg('');
    setIsGenerating(true);
    try {
      const response = await generateAiContent({
        prompt: textToGenerate.trim(),
        role: selectedRole,
        category,
        topic: textToGenerate.slice(0, 50)
      });
      setGeneratedResult(response.result);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal menghasilkan ide dari AI. Silakan coba kembali.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = () => {
    if (!generatedResult) return;
    navigator.clipboard.writeText(generatedResult);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyToNote = () => {
    if (!generatedResult) return;
    if (onApplyToTaskNote) {
      // Create concise note summary
      const concise = generatedResult.replace(/###/g, '').replace(/\*\*/g, '').slice(0, 250);
      onApplyToTaskNote(concise);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-5 px-6 flex items-center justify-between border-b border-indigo-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-pink-500 flex items-center justify-center shadow-lg shadow-indigo-500/30 border border-indigo-400/30">
              <Sparkles className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-100">AI Creative Assistant</h3>
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
                  Gemini 3.7
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Generator ide visual, skrip konten viral, prompt AI, dan brief instan
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800/80 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {/* Role Filter Tabs */}
          <div>
            <label className="font-bold text-slate-700 block mb-1.5">
              Pilih Peran & Kategori Kebutuhan:
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSelectedRole('DESIGNER')}
                className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-2 border transition cursor-pointer ${
                  selectedRole === 'DESIGNER'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Desainer Grafis</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRole('CONTENT_CREATOR')}
                className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-2 border transition cursor-pointer ${
                  selectedRole === 'CONTENT_CREATOR'
                    ? 'bg-pink-600 text-white border-pink-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Konten Kreator</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRole('MARKETING')}
                className={`py-2 px-3 rounded-xl font-bold flex items-center justify-center gap-2 border transition cursor-pointer ${
                  selectedRole === 'MARKETING'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>Marketing</span>
              </button>
            </div>
          </div>

          {/* Quick Templates */}
          <div>
            <div className="flex items-center gap-1.5 text-slate-600 font-bold mb-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              <span>Pilih Template Cepat (1-Klik):</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {currentTemplates.map((tpl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setPrompt(tpl.text);
                    setCategory(tpl.category);
                    handleGenerate(tpl.text);
                  }}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/80 hover:bg-indigo-50/60 hover:border-indigo-200 text-left transition cursor-pointer group flex flex-col justify-between"
                >
                  <span className="font-bold text-slate-800 group-hover:text-indigo-700 line-clamp-1">
                    {tpl.label}
                  </span>
                  <span className="text-[10px] text-slate-500 mt-1 line-clamp-2">
                    {tpl.text}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Input */}
          <div>
            <label className="font-bold text-slate-700 block mb-1.5">
              Atau Tuliskan Topik / Permintaan Khusus:
            </label>
            <div className="relative">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Contoh: Buatkan ide postingan carousel untuk produk minuman boba kekinian..."
                rows={3}
                className="w-full p-3 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition font-medium text-slate-900"
              />
            </div>
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          {/* Action Trigger Button */}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => handleGenerate()}
              disabled={isGenerating || !prompt.trim()}
              className="px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white rounded-xl font-bold shadow-md shadow-indigo-600/20 flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Memproses AI...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Konten AI</span>
                </>
              )}
            </button>
          </div>

          {/* Generated Result Box */}
          {generatedResult && (
            <div className="mt-4 pt-4 border-t border-slate-200 space-y-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
                  <Wand2 className="w-4 h-4 text-indigo-600" />
                  Hasil Rekomendasi AI:
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-600">Tersalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Salin Hasil</span>
                      </>
                    )}
                  </button>

                  {onApplyToTaskNote && (
                    <button
                      type="button"
                      onClick={handleApplyToNote}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>Masukkan ke Catatan Tugas</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 bg-slate-900 text-slate-100 rounded-2xl font-mono text-[11px] leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto border border-slate-800 select-text">
                {generatedResult}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>DesignFlow Pro AI Assistant — Powered by Google GenAI</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg font-semibold transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
