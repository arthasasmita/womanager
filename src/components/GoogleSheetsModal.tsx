import React, { useState } from 'react';
import { 
  X, 
  FileSpreadsheet, 
  PlusCircle, 
  RefreshCw, 
  CheckCircle2, 
  ExternalLink, 
  Database, 
  AlertCircle,
  Sparkles,
  Code2,
  Copy,
  Check,
  Zap,
  Globe
} from 'lucide-react';
import { GoogleSheetsConfig } from '../types';
import { fetchWithRetry } from '../services/api';

interface GoogleSheetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: GoogleSheetsConfig;
  onSaveConfig: (config: Partial<GoogleSheetsConfig>) => Promise<void>;
  onCreateNewSheet: () => Promise<{ spreadsheetId: string; spreadsheetUrl: string; message: string }>;
  onForceSync: () => Promise<void>;
}

const APPS_SCRIPT_CODE = `function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // Support multi-sheet array (Work Orders & Data Users)
    if (data.sheets && Array.isArray(data.sheets)) {
      for (var s = 0; s < data.sheets.length; s++) {
        var shData = data.sheets[s];
        writeSheetData(ss, shData.name, shData.headers, shData.rows);
      }
    } else {
      // Single sheet fallback
      var sheetName = data.sheetName || "Work Orders";
      writeSheetData(ss, sheetName, data.headers, data.rows);

      // Support Users sheet tab if present
      if (data.userHeaders && data.userRows) {
        writeSheetData(ss, "Data Users", data.userHeaders, data.userRows);
      }
    }

    return ContentService
      .createTextOutput(JSON.stringify({ status: "success", message: "Work Orders & Data Users berhasil disinkronkan!" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: "error", message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function writeSheetData(ss, sheetName, headers, rows) {
  if (!headers || !rows) return;
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  sheet.clear(); // Bersihkan isi lama
  
  var allData = [headers].concat(rows);
  var numRows = allData.length;
  var numCols = headers.length;
  
  sheet.getRange(1, 1, numRows, numCols).setValues(allData);
  
  // Header Styling (Navy Dark Header)
  var headerRange = sheet.getRange(1, 1, 1, numCols);
  headerRange.setFontWeight("bold");
  headerRange.setBackground("#0f172a");
  headerRange.setFontColor("#ffffff");
  
  sheet.setFrozenRows(1);
}

function doGet(e) {
  return ContentService.createTextOutput("Webhook WorkOrder DesignFlow Aktif!").setMimeType(ContentService.MimeType.TEXT);
}`;

export const GoogleSheetsModal: React.FC<GoogleSheetsModalProps> = ({
  isOpen,
  onClose,
  config,
  onSaveConfig,
  onCreateNewSheet,
  onForceSync
}) => {
  const [spreadsheetId, setSpreadsheetId] = useState(config.spreadsheetId || '');
  const [webhookUrl, setWebhookUrl] = useState(config.webhookUrl || (config.spreadsheetId?.startsWith('http') ? config.spreadsheetId : ''));
  const [sheetName, setSheetName] = useState(config.sheetName || 'Work Orders');
  const [autoSync, setAutoSync] = useState(config.autoSync ?? true);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  
  const [createdUrl, setCreatedUrl] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!isOpen) return null;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(APPS_SCRIPT_CODE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 3000);
  };

  const handleTestWebhook = async () => {
    const targetUrl = webhookUrl.trim() || spreadsheetId.trim();
    if (!targetUrl || !targetUrl.startsWith('http')) {
      setStatusMsg({
        type: 'error',
        text: 'Masukkan Webhook URL Apps Script terlebih dahulu (harus diawali https://script.google.com/macros/s/...)'
      });
      return;
    }

    setIsTestingWebhook(true);
    setStatusMsg(null);
    try {
      const json = await fetchWithRetry('/api/sheets/test-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: targetUrl })
      });

      if (json.success) {
        setStatusMsg({ type: 'success', text: json.message });
      } else {
        setStatusMsg({ type: 'error', text: json.message });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Gagal mengetes koneksi webhook.' });
    } finally {
      setIsTestingWebhook(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setStatusMsg(null);
    try {
      await onSaveConfig({
        spreadsheetId: spreadsheetId.trim(),
        webhookUrl: webhookUrl.trim(),
        sheetName: sheetName.trim() || 'Work Orders',
        autoSync
      });
      setStatusMsg({ type: 'success', text: 'Konfigurasi Google Sheets berhasil disimpan!' });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Gagal menyimpan konfigurasi.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateSheet = async () => {
    setIsCreating(true);
    setStatusMsg(null);
    try {
      const res = await onCreateNewSheet();
      setSpreadsheetId(res.spreadsheetId);
      setCreatedUrl(res.spreadsheetUrl);
      setStatusMsg({ type: 'success', text: res.message });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Gagal membuat Google Sheet baru.' });
    } finally {
      setIsCreating(false);
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    setStatusMsg(null);
    try {
      await onForceSync();
      setStatusMsg({ type: 'success', text: 'Data Work Order berhasil disinkronkan ke Google Sheets!' });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Gagal melakukan sinkronisasi.' });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-600/30 text-emerald-400 border border-emerald-500/30">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Integrasi Google Sheets & Webhook</h2>
              <p className="text-xs text-slate-400">Sinkronisasi Otomatis Work Order, Status, Deadline & Feedback</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Status Message Alert */}
          {statusMsg && (
            <div className={`p-3.5 rounded-xl text-xs flex items-center justify-between gap-2 border ${
              statusMsg.type === 'success' 
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900' 
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}>
              <div className="flex items-start gap-2">
                {statusMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span className="font-medium leading-relaxed">{statusMsg.text}</span>
              </div>
            </div>
          )}

          {/* Section 1: Google Apps Script Webhook (Recommended) */}
          <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400 uppercase tracking-wider">
                <Zap className="w-4 h-4 text-amber-400" />
                METODE 1: Webhook Google Apps Script (Termudah)
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold text-[11px] rounded-lg transition flex items-center gap-1.5"
              >
                {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedScript ? 'Tersalin!' : 'Salin Kode Script'}
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Tempelkan URL Web App Apps Script Anda di sini untuk sinkronisasi instant tanpa perlu setting API key GCP.
            </p>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Webhook Web App URL (script.google.com)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-amber-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={handleTestWebhook}
                  disabled={isTestingWebhook}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1 shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isTestingWebhook ? 'animate-spin' : ''}`} />
                  Tes Webhook
                </button>
              </div>
            </div>

            {/* Checklist Guide */}
            <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 text-[11px] space-y-1.5 text-slate-300">
              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-amber-400" />
                <span>Syarat Penting Agar Webhook Berhasil:</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-400 pl-1">
                <li>Buka Google Sheet Anda &rarr; Klik <strong className="text-slate-200">Extensions &rarr; Apps Script</strong>.</li>
                <li>Hapus kode bawaan dan tempelkan Kode Script (tombol di atas).</li>
                <li>Klik <strong className="text-slate-200">Deploy &rarr; New deployment</strong>. Pilih type <strong className="text-slate-200">Web app</strong>.</li>
                <li className="text-amber-300 font-semibold">
                  SANGAT PENTING: Pada bagian <span className="underline">Who has access</span>, pilih <span className="text-white bg-amber-600 px-1 rounded">Siapa saja (Anyone)</span> agar server dapat mengirim data!
                </li>
              </ul>
            </div>
          </div>

          {/* Section 2: Automatic Sheet Creation or Sheet ID */}
          <form onSubmit={handleSave} className="space-y-4 pt-2 border-t border-slate-200">
            <div className="p-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white rounded-2xl border border-emerald-700/50 shadow-md">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 uppercase tracking-wider">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    METODE 2: Pembuatan Otomatis (Rekomendasi Google Sheet ID)
                  </div>
                  <h3 className="text-sm font-bold mt-1">Buat Google Sheet Database Baru</h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Sistem akan membuat spreadsheet baru dengan header kolom siap pakai.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCreateSheet}
                  disabled={isCreating}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg transition flex items-center gap-2 shrink-0 active:scale-95 disabled:opacity-50"
                >
                  <PlusCircle className="w-4 h-4" />
                  {isCreating ? 'Membuat Sheet...' : 'Buat Sheet Otomatis'}
                </button>
              </div>

              {(createdUrl || (config.spreadsheetId && config.isConnected)) && (
                <div className="mt-3 pt-3 border-t border-emerald-800/80 flex items-center justify-between text-xs">
                  <span className="text-emerald-300 font-medium">Link Google Sheet Terhubung:</span>
                  <a
                    href={createdUrl || `https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-200 border border-emerald-700 rounded-lg font-semibold flex items-center gap-1 transition"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Buka Google Sheet
                  </a>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Spreadsheet ID Google Sheet (Manual)
              </label>
              <input
                type="text"
                placeholder="cth: 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                value={spreadsheetId}
                onChange={(e) => setSpreadsheetId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Tab Sheet
                </label>
                <input
                  type="text"
                  value={sheetName}
                  onChange={(e) => setSheetName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sinkronisasi Otomatis (Auto-Sync)
                </label>
                <label className="flex items-center gap-2 p-2 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 text-xs">
                  <input
                    type="checkbox"
                    checked={autoSync}
                    onChange={(e) => setAutoSync(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500"
                  />
                  <span className="font-medium text-slate-700">Sync Otomatis Setiap Ada Tugas Baru / Status Berubah</span>
                </label>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
              <div>
                {config.isConnected && (
                  <button
                    type="button"
                    onClick={handleManualSync}
                    disabled={isSyncing}
                    className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold text-xs rounded-xl transition flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    {isSyncing ? 'Proses Sync...' : 'Sinkronkan Sekarang'}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-lg shadow-indigo-600/30 transition disabled:opacity-50"
                >
                  {isSubmitting ? 'Menyimpan...' : 'Simpan Konfigurasi'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
