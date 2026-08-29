import React, { useState } from 'react';
import { 
  X, 
  CheckCircle2, 
  RotateCcw, 
  ExternalLink, 
  Image as ImageIcon, 
  MessageSquare, 
  User, 
  FileText, 
  Clock, 
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { WorkOrder, UserRole, UserAccount } from '../types';
import { formatDateIndonesian, getDirectImageUrl } from '../lib/formatters';

interface ApprovalFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  workOrder: WorkOrder | null;
  onSubmitApproval: (
    id: string,
    data: {
      action: 'APPROVE' | 'REVISION';
      feedback: string;
      clientFeedback: string;
      reviewerName: string;
      reviewerRole: UserRole;
    }
  ) => Promise<void>;
  currentUserRole: UserRole;
  currentUser?: UserAccount | null;
}

export const ApprovalFormModal: React.FC<ApprovalFormModalProps> = ({
  isOpen,
  onClose,
  workOrder,
  onSubmitApproval,
  currentUserRole,
  currentUser
}) => {
  const [feedback, setFeedback] = useState('');
  const [clientFeedback, setClientFeedback] = useState('');
  const [reviewerName, setReviewerName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedVersionIndex, setSelectedVersionIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const isClientLogin = currentUserRole === 'CLIENT' || currentUser?.role === 'CLIENT';

  React.useEffect(() => {
    if (isOpen) {
      if (isClientLogin) {
        setReviewerName(currentUser?.companyName || currentUser?.name || workOrder?.clientName || 'Klien');
      } else if (currentUser?.role === 'MARKETING' || currentUserRole === 'MARKETING') {
        setReviewerName(currentUser?.name || workOrder?.marketingName || 'Marketing');
      } else {
        setReviewerName(currentUser?.name || workOrder?.marketingName || 'Peninjau');
      }
    }
  }, [isOpen, currentUser, currentUserRole, workOrder, isClientLogin]);

  if (!isOpen || !workOrder) return null;

  const currentRev = workOrder.revisions?.[selectedVersionIndex] || {
    previewUrl: workOrder.currentPreviewUrl || '',
    fileLink: workOrder.fileLink || '',
    designerNotes: 'Draft awal',
    versionNumber: 1,
    uploadedAt: workOrder.updatedAt,
    uploadedBy: workOrder.designerName || 'Desainer'
  };

  const handleAction = async (action: 'APPROVE' | 'REVISION') => {
    if (action === 'REVISION' && !feedback.trim() && !clientFeedback.trim()) {
      setErrorMsg('Mohon isi catatan revisi agar desainer tahu apa yang harus diperbaiki.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await onSubmitApproval(workOrder.id, {
        action,
        feedback: feedback.trim(),
        clientFeedback: clientFeedback.trim(),
        reviewerName: reviewerName.trim() || 'Marketing',
        reviewerRole: currentUserRole
      });
      setFeedback('');
      setClientFeedback('');
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal memproses approval.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
        {/* Top Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-purple-400 bg-purple-950 px-2 py-0.5 rounded border border-purple-800">
                FORM APPROVAL & REVISI
              </span>
              <span className="text-xs text-slate-400">|</span>
              <span className="text-xs font-semibold text-slate-300">{workOrder.id}</span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">{workOrder.projectName}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
          {/* Left Side: Preview Image & File Link */}
          <div className="lg:col-span-7 p-6 bg-slate-950 text-white flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-purple-400" />
                  Preview Desain (Versi {currentRev.versionNumber || 1})
                </span>

                {/* Revision Version Tabs if multiple */}
                {workOrder.revisions && workOrder.revisions.length > 1 && (
                  <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs">
                    {workOrder.revisions.map((rev, idx) => (
                      <button
                        key={rev.id || idx}
                        onClick={() => setSelectedVersionIndex(idx)}
                        className={`px-2 py-0.5 rounded font-medium transition ${
                          selectedVersionIndex === idx
                            ? 'bg-purple-600 text-white font-bold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        v{rev.versionNumber}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Main Image Box */}
              <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-black min-h-[280px] max-h-[400px] flex items-center justify-center p-2">
                {currentRev.previewUrl ? (
                  <img
                    src={getDirectImageUrl(currentRev.previewUrl)}
                    alt="Preview Design"
                    className="max-h-[380px] w-auto object-contain mx-auto rounded"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80';
                    }}
                  />
                ) : (
                  <div className="text-center p-8 text-slate-500">
                    <ImageIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
                    <p className="text-xs">Preview gambar belum tersedia</p>
                  </div>
                )}
              </div>

              {/* Designer Notes */}
              {currentRev.designerNotes && (
                <div className="mt-3 p-3 bg-slate-900/90 rounded-xl border border-slate-800/80 text-xs text-slate-300">
                  <span className="font-semibold text-indigo-400 block mb-0.5">Catatan Desainer ({currentRev.uploadedBy}):</span>
                  <p className="italic">"{currentRev.designerNotes}"</p>
                </div>
              )}
            </div>

            {/* Link File Master Box */}
            <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
              <div className="text-xs text-slate-400">
                <span className="block font-semibold text-slate-300">Master File Design:</span>
                <span className="text-[11px] truncate block max-w-[200px]">
                  {workOrder.fileLink || currentRev.fileLink || 'Tersedia di Google Drive / Figma'}
                </span>
              </div>

              {(workOrder.fileLink || currentRev.fileLink) ? (
                <a
                  href={workOrder.fileLink || currentRev.fileLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka File Master
                </a>
              ) : (
                <span className="text-xs text-slate-500 italic">Belum ada link file</span>
              )}
            </div>
          </div>

          {/* Right Side: Form Approval / Revision Notes */}
          <div className="lg:col-span-5 p-6 flex flex-col justify-between bg-white">
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-800 border-b pb-2 flex items-center justify-between">
                <span>Form Evaluasi Marketing & Klien</span>
                <span className="text-xs font-normal text-slate-500">Klien: {workOrder.clientName}</span>
              </h3>

              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Reviewer Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Peninjau ({isClientLogin ? 'Klien' : 'Marketing / Tim'})
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                    placeholder={isClientLogin ? 'Nama Klien / Peninjau' : 'Nama Marketing'}
                  />
                </div>
              </div>

              {/* Feedback Klien */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Feedback / Masukan dari Klien</span>
                  <span className="text-[10px] text-slate-400 font-normal">Sesuai Whatsapp/Email</span>
                </label>
                <textarea
                  rows={2}
                  value={clientFeedback}
                  onChange={(e) => setClientFeedback(e.target.value)}
                  placeholder="cth: 'Klien suka dengan warna coklatnya, tapi minta logo diperbesar 10%'..."
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              {/* Catatan Revisi / Instruksi Marketing */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Tambahan Marketing / Supervisor
                </label>
                <textarea
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Instruksi perbaikan detail untuk Desainer jika minta revisi..."
                  className="w-full p-2.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              {/* Info Brief Reminder */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                <span className="font-semibold text-slate-700 block mb-0.5">Brief Awal Marketing:</span>
                <p className="text-slate-600 line-clamp-3 text-[11px]">{workOrder.briefDetails}</p>
              </div>
            </div>

            {/* Approval / Revision Action Buttons */}
            <div className="pt-4 mt-4 border-t border-slate-100 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleAction('REVISION')}
                  className="w-full py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  Minta Revisi
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleAction('APPROVE')}
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Setujui (Approve)
                </button>
              </div>

              <p className="text-[10px] text-center text-slate-400">
                Setuju akan mengubah status menjadi FINAL & mengirim notifikasi otomatis.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
