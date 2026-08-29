import React, { useState } from 'react';
import { 
  X, 
  UserPlus, 
  ShieldCheck, 
  User, 
  AtSign, 
  Mail, 
  Lock, 
  Briefcase, 
  CheckCircle2, 
  AlertCircle, 
  Users, 
  ShieldAlert, 
  FileSpreadsheet,
  Key,
  Eye,
  EyeOff,
  RefreshCw,
  Code2,
  Copy,
  Check,
  Phone,
  MapPin,
  Edit3,
  Trash2,
  Save,
  RotateCcw
} from 'lucide-react';
import { UserAccount, UserRole } from '../types';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { Pagination } from './Pagination';

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount | null;
  usersList: UserAccount[];
  onForceSync?: () => Promise<void>;
  onCreateUser: (userData: {
    name: string;
    username: string;
    email?: string;
    contact?: string;
    address?: string;
    password?: string;
    role: UserRole;
    isSuperAdmin?: boolean;
    title?: string;
  }) => Promise<UserAccount>;
  onUpdateUser?: (id: string, userData: {
    name?: string;
    username?: string;
    email?: string;
    contact?: string;
    address?: string;
    password?: string;
    role?: UserRole;
    isSuperAdmin?: boolean;
    title?: string;
  }) => Promise<UserAccount>;
  onDeleteUser?: (id: string) => Promise<boolean>;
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

export const UserManagementModal: React.FC<UserManagementModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  usersList,
  onForceSync,
  onCreateUser,
  onUpdateUser,
  onDeleteUser
}) => {
  // Editing state
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserAccount | null>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [contact, setContact] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('123456');
  const [role, setRole] = useState<UserRole>('MARKETING');
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [title, setTitle] = useState('');

  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  if (!isOpen) return null;

  const isCurrentSuperAdmin = !!(
    currentUser?.isSuperAdmin || 
    currentUser?.role === 'SUPERVISOR' || 
    currentUser?.username?.toLowerCase() === 'artha' ||
    currentUser?.email?.toLowerCase()?.includes('artha')
  );

  const handleCopyCode = () => {
    navigator.clipboard.writeText(APPS_SCRIPT_CODE);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleManualSync = async () => {
    if (!onForceSync) return;
    setIsSyncing(true);
    setStatusMsg(null);
    try {
      await onForceSync();
      setStatusMsg({
        type: 'success',
        text: '⚡ Data berhasil dikirim ke Google Sheet! Jika tab "Data Users" belum muncul, pastikan Anda sudah memperbarui Kode Apps Script di Google Sheet.'
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: `Gagal sinkronisasi: ${err.message || 'Periksa koneksi Google Sheets'}`
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const toggleShowPassword = (id: string) => {
    setShowPasswords(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleStartEdit = (usr: UserAccount) => {
    setEditingUser(usr);
    setName(usr.name);
    setUsername(usr.username);
    setEmail(usr.email || '');
    setContact(usr.contact || '');
    setAddress(usr.address || '');
    setPassword(usr.password || '123456');
    setRole(usr.role);
    setIsSuperAdmin(!!usr.isSuperAdmin);
    setTitle(usr.title || '');
    setStatusMsg({
      type: 'success',
      text: `Sedang mengedit akun: ${usr.name} (@${usr.username}). Silakan sesuaikan data lalu simpan.`
    });
  };

  const handleCancelEdit = () => {
    setEditingUser(null);
    setName('');
    setUsername('');
    setEmail('');
    setContact('');
    setAddress('');
    setPassword('123456');
    setRole('MARKETING');
    setIsSuperAdmin(false);
    setTitle('');
    setStatusMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCurrentSuperAdmin) {
      setStatusMsg({ type: 'error', text: 'Akses Ditolak: Hanya Super Admin atau Supervisor yang berhak mengelola akun pengguna!' });
      return;
    }

    if (!name.trim() || !username.trim()) {
      setStatusMsg({ type: 'error', text: 'Nama Lengkap dan Username wajib diisi!' });
      return;
    }

    setIsSubmitting(true);
    setStatusMsg(null);

    try {
      if (editingUser) {
        if (!onUpdateUser) throw new Error('Fitur edit akun belum tersedia');
        const updated = await onUpdateUser(editingUser.id, {
          name: name.trim(),
          username: username.trim(),
          email: email.trim() || undefined,
          contact: contact.trim() || undefined,
          address: address.trim() || undefined,
          password: password.trim() || undefined,
          role,
          isSuperAdmin,
          title: title.trim()
        });

        // Reset form fields
        setEditingUser(null);
        setName('');
        setUsername('');
        setEmail('');
        setContact('');
        setAddress('');
        setPassword('123456');
        setRole('MARKETING');
        setIsSuperAdmin(false);
        setTitle('');

        setStatusMsg({
          type: 'success',
          text: `Akun "${updated.name}" (@${updated.username}) berhasil diperbarui & disimpan!`
        });
      } else {
        const created = await onCreateUser({
          name: name.trim(),
          username: username.trim(),
          email: email.trim() || undefined,
          contact: contact.trim() || undefined,
          address: address.trim() || undefined,
          password: password.trim() || '123456',
          role,
          isSuperAdmin,
          title: title.trim()
        });

        // Reset form
        setName('');
        setUsername('');
        setEmail('');
        setContact('');
        setAddress('');
        setPassword('123456');
        setRole('MARKETING');
        setIsSuperAdmin(false);
        setTitle('');

        setStatusMsg({
          type: 'success',
          text: `Akun "${created.name}" (@${created.username}) berhasil dibuat & tersimpan!`
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Gagal menyimpan data akun pengguna.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete || !onDeleteUser) return;
    setIsSubmitting(true);
    try {
      await onDeleteUser(userToDelete.id);
      setStatusMsg({
        type: 'success',
        text: `Akun ${userToDelete.name} (@${userToDelete.username}) berhasil dihapus!`
      });
      if (editingUser?.id === userToDelete.id) {
        handleCancelEdit();
      }
      setUserToDelete(null);
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Gagal menghapus akun pengguna.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredUsers = usersList.filter(u => {
    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      (u.username && u.username.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      u.role.toLowerCase().includes(q) ||
      (u.title && u.title.toLowerCase().includes(q))
    );
  });

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
  const safeUserPage = Math.min(currentPage, totalUserPages);
  const startUserIndex = (safeUserPage - 1) * pageSize;
  const paginatedUsers = filteredUsers.slice(startUserIndex, startUserIndex + pageSize);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                Manajemen Akun Pengguna
                <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold text-[10px] rounded-full">
                  Khusus Super Admin
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Buat, edit, hapus akun pengguna & sinkronkan otomatis ke tab "Data Users" di Google Sheets
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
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
                <span className="font-semibold leading-relaxed">{statusMsg.text}</span>
              </div>
            </div>
          )}

          {/* Google Sheets Sync Guide Notice */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-bold text-slate-900">Petunjuk Sinkronisasi Ke Tab "Data Users" di Google Sheets</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCode(!showCode)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg flex items-center gap-1.5 transition"
                >
                  <Code2 className="w-3.5 h-3.5 text-blue-600" />
                  {showCode ? 'Sembunyikan Script' : 'Lihat/Salin Kode Apps Script'}
                </button>
                {onForceSync && (
                  <button
                    type="button"
                    onClick={handleManualSync}
                    disabled={isSyncing}
                    className="px-3 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
                  </button>
                )}
              </div>
            </div>

            <p className="text-slate-600 leading-relaxed">
              Agar tab <strong>"Data Users"</strong> dan tab <strong>"Work Orders"</strong> terisi secara otomatis di Google Sheet Anda:
            </p>
            <ol className="list-decimal list-inside space-y-1 text-slate-700 font-medium pl-1">
              <li>Salin <strong>Kode Apps Script terbaru</strong> (klik tombol di atas).</li>
              <li>Buka Google Sheet Anda &gt; menu <strong>Ekstensi &gt; Apps Script</strong>, ganti seluruh kode lama dengan kode baru ini, lalu klik <strong>Simpan (💾)</strong>.</li>
              <li>Klik <strong>Deploy &gt; New deployment</strong> &gt; pilih tipe <strong>Web App</strong> &gt; set <strong>Who has access: Anyone (Siapa Saja)</strong> &gt; klik <strong>Deploy</strong>.</li>
              <li>Salin URL Web App yang baru ke menu <strong>Integrasi Google Sheets</strong> di aplikasi.</li>
            </ol>

            {showCode && (
              <div className="mt-3 p-3 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11px] space-y-2 border border-slate-800">
                <div className="flex items-center justify-between text-slate-400 pb-2 border-b border-slate-800">
                  <span className="font-semibold text-amber-400">Google Apps Script Kode Terbaru (Multi-Sheet)</span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white font-sans text-xs font-bold rounded flex items-center gap-1 transition"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCode ? 'Tersalin!' : 'Salin Kode'}
                  </button>
                </div>
                <pre className="overflow-x-auto max-h-48 scrollbar-thin text-emerald-300 whitespace-pre">
                  {APPS_SCRIPT_CODE}
                </pre>
              </div>
            )}
          </div>

          {/* Super Admin Access Check Notice */}
          {!isCurrentSuperAdmin && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-3">
              <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0" />
              <div>
                <p className="font-bold">Akses Terbatas:</p>
                <p className="text-amber-800">
                  Anda saat ini login sebagai <strong className="uppercase">{currentUser?.role}</strong>. Hanya akun berstatus <strong>Super Admin</strong> yang dapat membuat, mengedit, atau menghapus pengguna.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Form Column */}
            <div className="lg:col-span-5 bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  {editingUser ? (
                    <>
                      <Edit3 className="w-4 h-4 text-amber-600" />
                      <span>Edit Akun Pengguna</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4 text-blue-600" />
                      <span>Formulir Tambah Akun Baru</span>
                    </>
                  )}
                </div>
                {editingUser && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Batal Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="cth: Rian Hidayat"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={!isCurrentSuperAdmin || isSubmitting}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Username Log In <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <AtSign className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="cth: rian_design"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      disabled={!isCurrentSuperAdmin || isSubmitting}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      placeholder="cth: rian@designflow.com (Opsional)"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={!isCurrentSuperAdmin || isSubmitting}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kontak / No. HP <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="cth: 081234567890 (Opsional)"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      disabled={!isCurrentSuperAdmin || isSubmitting}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Alamat Lengkap <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="cth: Jl. Asia Afrika No. 8, Jakarta (Opsional)"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      disabled={!isCurrentSuperAdmin || isSubmitting}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kata Sandi (Password) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Masukkan kata sandi"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={!isCurrentSuperAdmin || isSubmitting}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-mono"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Peran Pengguna (Role) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const newRole = e.target.value as UserRole;
                      setRole(newRole);
                      if (newRole === 'SUPERVISOR') setIsSuperAdmin(true);
                    }}
                    disabled={!isCurrentSuperAdmin || isSubmitting}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-semibold"
                  >
                    <option value="MARKETING">📣 MARKETING (Buat & Tinjau Brief)</option>
                    <option value="CONTENT_CREATOR">📹 KONTEN KREATOR (Jadwal, Konsep & Request Desain)</option>
                    <option value="DESIGNER">🎨 DESIGNER (Ambil Task & Upload Desain)</option>
                    <option value="CLIENT">👁️ CLIENT (Review & Berikan Umpan Balik)</option>
                    <option value="SUPERVISOR">⚡ SUPERVISOR (Kontrol Penuh Work Order)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jabatan / Title Singkat
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="cth: Junior Graphic Designer"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      disabled={!isCurrentSuperAdmin || isSubmitting}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium"
                    />
                  </div>
                </div>

                {/* Super Admin Checkbox */}
                <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 space-y-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSuperAdmin}
                      onChange={(e) => setIsSuperAdmin(e.target.checked)}
                      disabled={!isCurrentSuperAdmin || isSubmitting}
                      className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500"
                    />
                    <span className="font-bold text-amber-950 text-xs">Akses Super Admin Penuh</span>
                  </label>
                  <p className="text-[10px] text-amber-800 leading-tight pl-6">
                    Mencakup izin untuk menambah/mengedit/menghapus pengguna, mengedit sistem, dan mengelola Google Sheets.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!isCurrentSuperAdmin || isSubmitting}
                    className={`flex-1 py-2.5 font-bold text-xs rounded-xl shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50 text-white ${
                      editingUser 
                        ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/30' 
                        : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/30'
                    }`}
                  >
                    {editingUser ? (
                      <>
                        <Save className="w-4 h-4" />
                        <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan Akun'}</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>{isSubmitting ? 'Memproses Akun...' : 'Buat Akun & Sync Sheets'}</span>
                      </>
                    )}
                  </button>
                  {editingUser && (
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="px-3 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-xs transition"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* List Column */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Users className="w-4 h-4 text-indigo-600" />
                  <span>Daftar Akun Terdaftar ({filteredUsers.length} / {usersList.length})</span>
                </div>
                <input
                  type="text"
                  placeholder="Cari nama, username, role..."
                  value={searchFilter}
                  onChange={(e) => {
                    setSearchFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1 text-xs bg-slate-100 border border-slate-300 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 w-full sm:w-48"
                />
              </div>

              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {filteredUsers.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    Tidak ada akun pengguna yang sesuai dengan pencarian.
                  </div>
                ) : (
                  paginatedUsers.map((usr) => {
                    const isSelf = currentUser?.id === usr.id;
                    const isCurrentlyEditing = editingUser?.id === usr.id;

                    return (
                      <div
                        key={usr.id}
                        className={`p-3.5 bg-white border rounded-xl transition shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isCurrentlyEditing 
                            ? 'border-amber-400 ring-2 ring-amber-400/20 bg-amber-50/20' 
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-md ${
                              usr.isSuperAdmin
                                ? 'bg-amber-500'
                                : usr.role === 'MARKETING'
                                ? 'bg-indigo-600'
                                : usr.role === 'CONTENT_CREATOR'
                                ? 'bg-pink-600'
                                : usr.role === 'DESIGNER'
                                ? 'bg-emerald-600'
                                : 'bg-purple-600'
                            }`}
                          >
                            {usr.avatar}
                          </div>

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="font-bold text-xs text-slate-900 truncate">{usr.name}</h4>
                              <span className="font-mono text-[10px] text-blue-600 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                                @{usr.username || 'user'}
                              </span>
                              {usr.isSuperAdmin && (
                                <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[9px] rounded shrink-0">
                                  SUPER ADMIN
                                </span>
                              )}
                              {isSelf && (
                                <span className="px-1.5 py-0.2 bg-blue-100 text-blue-800 border border-blue-300 font-bold text-[9px] rounded shrink-0">
                                  Akun Anda
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                              {usr.email ? `Email: ${usr.email}` : 'Tanpa Email'}
                            </p>
                            {usr.contact && (
                              <p className="text-[10px] text-slate-600 flex items-center gap-1 font-medium truncate">
                                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{usr.contact}</span>
                              </p>
                            )}
                            {usr.address && (
                              <p className="text-[10px] text-slate-600 flex items-center gap-1 font-medium truncate">
                                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                <span>{usr.address}</span>
                              </p>
                            )}
                            <p className="text-[10px] font-semibold text-slate-400 mt-0.5">{usr.title || usr.role}</p>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 text-[11px] gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[9px] bg-slate-100 text-slate-700 border border-slate-200">
                              {usr.role}
                            </span>
                            
                            {/* Action Buttons: Edit & Delete */}
                            {isCurrentSuperAdmin && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(usr)}
                                  className="p-1.5 text-amber-700 hover:text-white hover:bg-amber-600 rounded-lg border border-amber-200 transition"
                                  title="Edit Akun Pengguna"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setUserToDelete(usr)}
                                  disabled={usr.isSuperAdmin && usersList.filter(u => u.isSuperAdmin).length <= 1}
                                  className="p-1.5 text-rose-700 hover:text-white hover:bg-rose-600 rounded-lg border border-rose-200 transition disabled:opacity-30"
                                  title={
                                    usr.isSuperAdmin && usersList.filter(u => u.isSuperAdmin).length <= 1
                                      ? 'Tidak dapat menghapus Super Admin utama terakhir'
                                      : 'Hapus Akun Pengguna'
                                  }
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                          
                          <div className="flex items-center gap-1.5 text-slate-500 font-mono text-[10px]">
                            <Key className="w-3 h-3 text-slate-400" />
                            <span>Password:</span>
                            <span className="font-semibold text-slate-800">
                              {showPasswords[usr.id] ? (usr.password || '123456') : '••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleShowPassword(usr.id)}
                              className="p-0.5 text-slate-400 hover:text-slate-700 transition"
                              title="Tampilkan / Sembunyikan Password"
                            >
                              {showPasswords[usr.id] ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <Pagination
                currentPage={safeUserPage}
                totalItems={filteredUsers.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                itemLabel="pengguna"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Setiap perubahan atau penghapusan pengguna otomatis disinkronkan ke tab <strong>"Data Users"</strong> di Google Sheets.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl transition"
          >
            Tutup Modal
          </button>
        </div>
      </div>

      {/* Delete User Confirmation Modal */}
      {userToDelete && (
        <DeleteConfirmModal
          isOpen={!!userToDelete}
          onClose={() => setUserToDelete(null)}
          onConfirm={handleConfirmDelete}
          title={`Hapus Akun ${userToDelete.name}?`}
          message={`Apakah Anda yakin ingin menghapus akun pengguna "${userToDelete.name}" (@${userToDelete.username})? Tindakan ini akan menghapus akses login dan data akun dari tab Google Sheets.`}
          confirmLabel="Hapus Akun Pengguna"
        />
      )}
    </div>
  );
};
