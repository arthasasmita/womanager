import React, { useState } from 'react';
import { X, Bot, Sparkles, Clock, AlertTriangle, User, CheckCircle2 } from 'lucide-react';
import { WorkOrder } from '../types';

interface AutoPickQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  unassignedCount: number;
  onConfirmClaim: (designerName: string, timeEstimate: string) => Promise<WorkOrder>;
  defaultDesignerName?: string;
}

export const AutoPickQueueModal: React.FC<AutoPickQueueModalProps> = ({
  isOpen,
  onClose,
  unassignedCount,
  onConfirmClaim,
  defaultDesignerName = 'Budi Santoso'
}) => {
  const [designerName, setDesignerName] = useState(defaultDesignerName);
  const [timeEstimate, setTimeEstimate] = useState('Estimasi Selesai: Besok Jam 15:00');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [claimedOrder, setClaimedOrder] = useState<WorkOrder | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!designerName.trim()) {
      setErrorMsg('Nama desainer wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const wo = await onConfirmClaim(designerName.trim(), timeEstimate.trim());
      setClaimedOrder(wo);
    } catch (err: any) {
      setErrorMsg(err.message || 'Gagal mengambil antrian.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDone = () => {
    setClaimedOrder(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-emerald-600/30 text-emerald-400">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Ambil Antrian Desain Otomatis</h2>
              <p className="text-xs text-slate-400">Sistem memilih Work Order prioritas teratas secara otomatis</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {claimedOrder ? (
          /* Success Result View */
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Work Order Berhasil Diambil!</h3>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 mt-1 inline-block">
                {claimedOrder.id} - {claimedOrder.category}
              </span>
              <p className="text-sm font-bold text-slate-800 mt-2">{claimedOrder.projectName}</p>
              <p className="text-xs text-slate-500 mt-1">Klien: {claimedOrder.clientName} | Marketing: {claimedOrder.marketingName}</p>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border text-xs text-left text-slate-600 space-y-1">
              <div><span className="font-semibold text-slate-800">Prioritas:</span> {claimedOrder.priority}</div>
              <div><span className="font-semibold text-slate-800">Brief:</span> {claimedOrder.briefDetails}</div>
              <div><span className="font-semibold text-slate-800">Estimasi Anda:</span> {claimedOrder.designerTimeEstimate}</div>
            </div>

            <button
              onClick={handleDone}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/30 transition"
            >
              Mulai Mengerjakan
            </button>
          </div>
        ) : (
          /* Form Input View */
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl text-xs flex items-center justify-between">
              <div>
                <span className="font-bold block">Jumlah Antrian Siap Diambil:</span>
                <span className="text-slate-600">Sistem akan memprioritaskan URGENT & HIGH first.</span>
              </div>
              <span className="text-lg font-extrabold text-emerald-700 bg-emerald-200/80 px-3 py-1 rounded-lg">
                {unassignedCount} WO
              </span>
            </div>

            {/* Nama Desainer */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Desainer <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  placeholder="Nama Anda (Desainer)"
                  value={designerName}
                  onChange={(e) => setDesignerName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
            </div>

            {/* Estimasi Waktu Selesai Desainer */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Estimasi Waktu Selesai Tugas Ini <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  placeholder="cth: Selesai Besok Jam 14:00 atau 3 Jam pengerjaan"
                  value={timeEstimate}
                  onChange={(e) => setTimeEstimate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Estimasi ini akan dikirimkan kepada Marketing & Klien sebagai komitmen waktu.
              </p>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting || unassignedCount === 0}
                className="px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-lg shadow-emerald-600/30 flex items-center gap-1.5 transition disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {isSubmitting ? 'Mengambil...' : 'Klaim Work Order Otomatis'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
