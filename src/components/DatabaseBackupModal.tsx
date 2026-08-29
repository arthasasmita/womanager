import React, { useState, useRef } from 'react';
import { 
  Database, 
  Download, 
  Upload, 
  FileJson, 
  CheckCircle2, 
  AlertTriangle, 
  Copy, 
  Check, 
  RefreshCw, 
  X, 
  Layers, 
  Users, 
  Building2, 
  CalendarDays, 
  BarChart3, 
  ShieldAlert,
  ArrowRight,
  Sparkles,
  HelpCircle,
  FileText,
  ClipboardPaste,
  Info
} from 'lucide-react';
import { WorkOrder, ContentPlanItem, ClientData, UserAccount, InsightReport } from '../types';
import { exportJsonDatabase, importJsonDatabase } from '../services/api';

interface DatabaseBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  workOrders: WorkOrder[];
  contentPlans: ContentPlanItem[];
  clients: ClientData[];
  usersList: UserAccount[];
  insightReports: InsightReport[];
  currentUser: UserAccount | null;
  onDataRestored?: () => void;
}

export const DatabaseBackupModal: React.FC<DatabaseBackupModalProps> = ({
  isOpen,
  onClose,
  workOrders,
  contentPlans,
  clients,
  usersList,
  insightReports,
  currentUser,
  onDataRestored
}) => {
  const [activeTab, setActiveTab] = useState<'export' | 'import' | 'guide'>('export');
  const [isExporting, setIsExporting] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  
  // Import states
  const [importInputType, setImportInputType] = useState<'file' | 'text'>('file');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [pastedJsonText, setPastedJsonText] = useState<string>('');
  const [parsedPayload, setParsedPayload] = useState<any | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [isImporting, setIsImporting] = useState(false);
  const [importSuccessResult, setImportSuccessResult] = useState<{ message: string; stats: any } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  // Build client-side fallback snapshot if API endpoint fails
  const getClientSnapshotPayload = () => {
    return {
      app: 'Work Order DesignFlow Pro',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      metadata: {
        totalWorkOrders: workOrders.length,
        totalContentPlans: contentPlans.length,
        totalClients: clients.length,
        totalUsers: usersList.length,
        totalInsightReports: insightReports.length
      },
      data: {
        workOrders,
        contentPlans,
        clients,
        users: usersList,
        insightReports
      }
    };
  };

  // Safe JSON Blob Download (100% Client-Side Safe, avoids HTML redirects)
  const handleDownloadBackup = async () => {
    setIsExporting(true);
    setExportFeedback(null);
    try {
      let exportData: any = null;
      try {
        exportData = await exportJsonDatabase();
      } catch (apiErr) {
        console.warn('API export fallback to client memory snapshot:', apiErr);
        exportData = getClientSnapshotPayload();
      }

      if (!exportData || typeof exportData !== 'object') {
        exportData = getClientSnapshotPayload();
      }

      // Generate UTF-8 JSON Blob
      const jsonString = JSON.stringify(exportData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      
      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '-');
      const filename = `Database_Backup_DesignFlow_${dateStr}_${timeStr}.json`;

      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(url), 3000);
      setExportFeedback(`File backup berhasil diunduh: ${filename}`);
      setTimeout(() => setExportFeedback(null), 5000);
    } catch (err: any) {
      console.error('Download backup error:', err);
      alert('Gagal mengunduh backup: ' + (err.message || err));
    } finally {
      setIsExporting(false);
    }
  };

  // Copy JSON to Clipboard
  const handleCopyJson = async () => {
    try {
      let exportData: any = null;
      try {
        exportData = await exportJsonDatabase();
      } catch {
        exportData = getClientSnapshotPayload();
      }
      if (!exportData) exportData = getClientSnapshotPayload();

      await navigator.clipboard.writeText(JSON.stringify(exportData, null, 2));
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 3000);
    } catch (err: any) {
      alert('Gagal menyalin JSON: ' + (err.message || err));
    }
  };

  // Validate and Parse raw text
  const parseJsonContent = (text: string, sourceName?: string) => {
    setParseError(null);
    setParsedPayload(null);
    setImportSuccessResult(null);

    const cleanText = text.trim();
    if (!cleanText) {
      setParseError('Data JSON tidak boleh kosong.');
      return;
    }

    // Check if user uploaded HTML file by mistake (<!doctype html> or <html>)
    if (cleanText.startsWith('<') || cleanText.toLowerCase().includes('<!doctype') || cleanText.toLowerCase().includes('<html')) {
      setParseError(
        '⚠️ File ini berisi kode HTML (halaman web), BUKAN file data JSON yang benar. Hal ini biasanya terjadi jika unduhan sebelumnya dialihkan oleh browser. Silakan buka tab "1. Backup / Ekspor JSON" lalu klik "Unduh Backup Database (.json)" untuk mendapatkan file JSON yang valid.'
      );
      return;
    }

    try {
      const parsed = JSON.parse(cleanText);
      const data = parsed.data || parsed;

      // Check if it has any relevant collection
      const hasKnownCollections = 
        Array.isArray(data.workOrders) || 
        Array.isArray(data.contentPlans) || 
        Array.isArray(data.clients) || 
        Array.isArray(data.users) || 
        Array.isArray(data.insightReports) ||
        Array.isArray(data.dailyTasks) ||
        Array.isArray(parsed); // Array of items directly

      if (!hasKnownCollections) {
        setParseError('Format JSON tidak dikenali sebagai struktur database DesignFlow Pro. Pastikan file berisi data workOrders, contentPlans, clients, users, atau insightReports.');
        return;
      }

      setParsedPayload(parsed);
    } catch (err: any) {
      setParseError('Format JSON tidak valid: ' + (err.message || 'Sintaks JSON rusak'));
    }
  };

  // Handle File Selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processSelectedFile(file);
  };

  const processSelectedFile = (file: File) => {
    setImportFile(file);
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      parseJsonContent(text, file.name);
    };
    reader.onerror = () => {
      setParseError('Gagal membaca file dari penyimpanan lokal.');
    };
    reader.readAsText(file);
  };

  // Handle Drag and Drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  // Handle Pasted JSON text submit
  const handleProcessPastedJson = () => {
    parseJsonContent(pastedJsonText, 'Teks Paste');
  };

  // Execute Restore
  const handleExecuteRestore = async () => {
    if (!parsedPayload) return;

    if (importMode === 'replace') {
      const confirmReplace = window.confirm(
        '⚠️ PERINGATAN: Anda memilih Mode Timpa Penuh (Replace).\nSemua data saat ini di aplikasi akan digantikan dengan data dari file backup.\n\nApakah Anda yakin ingin melanjutkan?'
      );
      if (!confirmReplace) return;
    }

    setIsImporting(true);
    setParseError(null);
    try {
      const res = await importJsonDatabase(parsedPayload, importMode);
      setImportSuccessResult(res);
      if (onDataRestored) {
        onDataRestored();
      }
    } catch (err: any) {
      setParseError(err.message || 'Gagal merestore database.');
    } finally {
      setIsImporting(false);
    }
  };

  const detectedData = parsedPayload ? (parsedPayload.data || parsedPayload) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        id="database-backup-modal-card"
        className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-600/90 text-white shadow-md">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-white tracking-tight">
                  Backup & Migrasi Database
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/30 text-indigo-300 border border-indigo-500/40">
                  JSON Engine
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Ekspor data lengkap, backup snapshot, atau migrasi antar akun Google
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-slate-50/80 px-5 pt-2 gap-2 text-xs font-bold shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'export'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>1. Backup / Ekspor JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'import'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>2. Restore / Impor JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`pb-2.5 px-3 border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'guide'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>Panduan Migrasi Akun</span>
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs text-slate-700">
          
          {/* TAB 1: EXPORT */}
          {activeTab === 'export' && (
            <div className="space-y-4">
              <div className="bg-indigo-50/70 border border-indigo-100 rounded-xl p-3.5 flex items-start gap-3">
                <FileJson className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-slate-800 text-xs">Snapshot Database Siap Unduh</h4>
                  <p className="text-slate-600 text-[11px] leading-relaxed">
                    Sistem akan membuat file cadangan <strong className="text-indigo-900">.json</strong> yang mencakup seluruh record operasional aktif, siap disimpan sebagai arsip atau di-restore kembali kapan saja.
                  </p>
                </div>
              </div>

              {exportFeedback && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{exportFeedback}</span>
                </div>
              )}

              {/* Statistics Grid */}
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                  Ringkasan Data yang Akan Diekspor:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{workOrders.length}</div>
                      <div className="text-[10px] text-slate-500 font-medium">Work Orders</div>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-pink-100 text-pink-700">
                      <CalendarDays className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{contentPlans.length}</div>
                      <div className="text-[10px] text-slate-500 font-medium">Rencana Konten</div>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-indigo-100 text-indigo-700">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{clients.length}</div>
                      <div className="text-[10px] text-slate-500 font-medium">Data Klien</div>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-amber-100 text-amber-700">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{usersList.length}</div>
                      <div className="text-[10px] text-slate-500 font-medium">Akun Pengguna</div>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700">
                      <BarChart3 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{insightReports.length}</div>
                      <div className="text-[10px] text-slate-500 font-medium">Laporan Insight</div>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-purple-100 text-purple-700">
                      <Database className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 text-sm">Semua</div>
                      <div className="text-[10px] text-slate-500 font-medium">Pengaturan & Log</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={isExporting}
                  className="flex-1 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition active:scale-98 disabled:opacity-50 cursor-pointer"
                >
                  <Download className={`w-4 h-4 ${isExporting ? 'animate-bounce' : ''}`} />
                  <span>{isExporting ? 'Menyiapkan File JSON...' : 'Unduh Backup Database (.json)'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 border border-slate-200 transition active:scale-98 cursor-pointer shrink-0"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span className="text-emerald-700">Tersalin ke Clipboard!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 text-slate-600" />
                      <span>Salin Teks JSON</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: IMPORT / RESTORE */}
          {activeTab === 'import' && (
            <div className="space-y-4">
              {importSuccessResult ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3 animate-in fade-in">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>{importSuccessResult.message}</span>
                  </div>
                  <div className="bg-white/80 p-3 rounded-lg border border-emerald-100 text-[11px] space-y-1">
                    <div className="font-semibold text-slate-700">Rincian Data yang Berhasil Dimuat:</div>
                    <ul className="grid grid-cols-2 gap-1 text-slate-600 font-medium">
                      <li>• {importSuccessResult.stats?.workOrders || 0} Work Orders</li>
                      <li>• {importSuccessResult.stats?.contentPlans || 0} Rencana Konten</li>
                      <li>• {importSuccessResult.stats?.clients || 0} Data Klien</li>
                      <li>• {importSuccessResult.stats?.users || 0} Akun Pengguna</li>
                      <li>• {importSuccessResult.stats?.insightReports || 0} Laporan Insight</li>
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setImportSuccessResult(null);
                      setImportFile(null);
                      setPastedJsonText('');
                      setParsedPayload(null);
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition cursor-pointer"
                  >
                    Impor / Restore File Lain
                  </button>
                </div>
              ) : (
                <>
                  {/* Mode Input Selector: File Upload vs Direct Paste */}
                  <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setImportInputType('file')}
                      className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        importInputType === 'file'
                          ? 'bg-white text-indigo-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Unggah File .json</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportInputType('text')}
                      className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        importInputType === 'text'
                          ? 'bg-white text-indigo-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>Tempel Teks JSON (Paste)</span>
                    </button>
                  </div>

                  {/* Option A: File Upload */}
                  {importInputType === 'file' && (
                    <div
                      onDragOver={handleDragOver}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-2xl p-6 text-center transition cursor-pointer flex flex-col items-center justify-center gap-2 ${
                        importFile
                          ? 'border-indigo-400 bg-indigo-50/40'
                          : 'border-slate-300 hover:border-indigo-400 bg-slate-50/50 hover:bg-indigo-50/20'
                      }`}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,application/json,text/plain"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <div className="p-3 rounded-2xl bg-indigo-100 text-indigo-600 shadow-xs">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-800 text-xs">
                          {importFile ? importFile.name : 'Klik untuk Pilih File JSON atau Tarik ke Sini'}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Format file: <span className="font-mono text-slate-700">.json</span> hasil backup dari sistem ini
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Option B: Direct Paste Textarea */}
                  {importInputType === 'text' && (
                    <div className="space-y-2">
                      <div className="relative">
                        <textarea
                          rows={6}
                          value={pastedJsonText}
                          onChange={(e) => setPastedJsonText(e.target.value)}
                          placeholder='Tempel (Paste) teks JSON backup di sini, contoh: {"app": "Work Order DesignFlow Pro", "data": { ... }}'
                          className="w-full p-3 font-mono text-[11px] bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white resize-y"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        {pastedJsonText && (
                          <button
                            type="button"
                            onClick={() => setPastedJsonText('')}
                            className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700"
                          >
                            Bersihkan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleProcessPastedJson}
                          disabled={!pastedJsonText.trim()}
                          className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-xs transition disabled:opacity-50 cursor-pointer"
                        >
                          Periksa & Proses Teks JSON
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Parse Error Display with Helpful Hint */}
                  {parseError && (
                    <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-800 text-xs animate-in fade-in">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <span className="font-bold block">Gagal Membaca Data:</span>
                        <p className="leading-relaxed text-[11px]">{parseError}</p>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setActiveTab('export')}
                            className="text-[11px] font-bold text-indigo-700 hover:underline inline-flex items-center gap-1"
                          >
                            ➜ Buka Tab Ekspor untuk Mengunduh Backup JSON yang Valid
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Detected File Content Preview */}
                  {detectedData && (
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 animate-in fade-in">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          Data JSON Valid Terdeteksi
                        </span>
                        {parsedPayload.exportedAt && (
                          <span className="text-[10px] text-slate-500 font-medium">
                            Dibuat: {new Date(parsedPayload.exportedAt).toLocaleDateString('id-ID')}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <span className="text-slate-500">Work Orders:</span> <strong className="text-slate-800">{detectedData.workOrders?.length || 0}</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <span className="text-slate-500">Rencana Konten:</span> <strong className="text-slate-800">{detectedData.contentPlans?.length || 0}</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <span className="text-slate-500">Klien:</span> <strong className="text-slate-800">{detectedData.clients?.length || 0}</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <span className="text-slate-500">Akun Pengguna:</span> <strong className="text-slate-800">{detectedData.users?.length || 0}</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-200">
                          <span className="text-slate-500">Insight Reports:</span> <strong className="text-slate-800">{detectedData.insightReports?.length || 0}</strong>
                        </div>
                      </div>

                      {/* Mode Selection */}
                      <div className="pt-2 border-t border-slate-200">
                        <label className="block font-bold text-slate-700 mb-1.5">Metode Restore:</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className={`p-2.5 rounded-xl border flex items-start gap-2 cursor-pointer transition ${
                            importMode === 'merge'
                              ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}>
                            <input
                              type="radio"
                              name="importMode"
                              value="merge"
                              checked={importMode === 'merge'}
                              onChange={() => setImportMode('merge')}
                              className="mt-0.5 text-indigo-600"
                            />
                            <div>
                              <div className="font-bold text-xs">Gabung Data (Merge)</div>
                              <p className="text-[10px] text-slate-500 leading-tight">
                                Tambahkan data baru tanpa menghapus data lain yang sudah ada di database saat ini.
                              </p>
                            </div>
                          </label>

                          <label className={`p-2.5 rounded-xl border flex items-start gap-2 cursor-pointer transition ${
                            importMode === 'replace'
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}>
                            <input
                              type="radio"
                              name="importMode"
                              value="replace"
                              checked={importMode === 'replace'}
                              onChange={() => setImportMode('replace')}
                              className="mt-0.5 text-amber-600"
                            />
                            <div>
                              <div className="font-bold text-xs text-amber-900">Timpa Penuh (Replace)</div>
                              <p className="text-[10px] text-slate-500 leading-tight">
                                Gantikan seluruh database dengan file ini (cocok saat memindahkan data ke app/project baru).
                              </p>
                            </div>
                          </label>
                        </div>
                      </div>

                      {/* Submit Restore Button */}
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={handleExecuteRestore}
                          disabled={isImporting}
                          className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition active:scale-98 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`w-4 h-4 ${isImporting ? 'animate-spin' : ''}`} />
                          <span>{isImporting ? 'Memproses Impor & Sinkronisasi...' : 'Mulai Restore Database Sekarang'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 3: GUIDE */}
          {activeTab === 'guide' && (
            <div className="space-y-4">
              <div className="bg-slate-900 text-white rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-indigo-300 font-bold text-xs">
                  <Sparkles className="w-4 h-4" />
                  <span>3 Langkah Cepat Migrasi ke Akun Google Lain:</span>
                </div>
                <p className="text-slate-300 text-[11px] leading-relaxed">
                  Ikuti langkah mudah berikut untuk menduplikasi aplikasi beserta seluruh datanya ke akun Google baru Anda:
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0 text-xs">
                    1
                  </span>
                  <div>
                    <h5 className="font-bold text-slate-800">Unduh Backup Data (Akun Lama)</h5>
                    <p className="text-slate-600 text-[11px] mt-0.5">
                      Di aplikasi ini (akun lama), buka tab <strong className="text-indigo-700">1. Backup / Ekspor JSON</strong>, lalu klik tombol <strong>"Unduh Backup Database (.json)"</strong> untuk menyimpan file snapshot ke komputer Anda, atau klik <strong>"Salin Teks JSON"</strong>.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0 text-xs">
                    2
                  </span>
                  <div>
                    <h5 className="font-bold text-slate-800">Share / Fork Aplikasi ke Akun Baru</h5>
                    <p className="text-slate-600 text-[11px] mt-0.5">
                      Klik tombol <strong>Share</strong> di kanan atas Google AI Studio ➜ salin tautan ➜ buka di browser dengan akun Google baru ➜ klik <strong>"Fork"</strong> untuk menduplikasi seluruh aplikasi.
                    </p>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0 text-xs">
                    3
                  </span>
                  <div>
                    <h5 className="font-bold text-slate-800">Restore File JSON di Aplikasi Akun Baru</h5>
                    <p className="text-slate-600 text-[11px] mt-0.5">
                      Di aplikasi hasil fork pada akun baru, buka menu ini ➜ tab <strong className="text-indigo-700">2. Restore / Impor JSON</strong> ➜ upload file .json tadi (atau tempel teks JSON) ➜ pilih <strong>"Timpa Penuh (Replace)"</strong> ➜ klik <strong>Mulai Restore</strong>. Selesai! Seluruh data Anda telah berpindah.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
          <span>Format: Standard UTF-8 JSON Snapshot</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
