import React, { useState } from 'react';
import { 
  X, 
  Building2, 
  Plus, 
  Search, 
  Edit3, 
  Trash2, 
  UserCheck, 
  Mail, 
  Phone, 
  MapPin, 
  FileText, 
  Lock, 
  Key, 
  Eye, 
  EyeOff, 
  ShieldAlert, 
  CheckCircle2, 
  AlertCircle,
  Users,
  AtSign,
  Sparkles
} from 'lucide-react';
import { ClientData, UserAccount, UserRole } from '../types';
import { Pagination } from './Pagination';

interface ClientManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount | null;
  clients: ClientData[];
  usersList: UserAccount[];
  onAddClient: (data: {
    name: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
  }) => Promise<void>;
  onUpdateClient: (id: string, data: {
    name?: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
    password?: string;
  }) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
}

export const ClientManagementModal: React.FC<ClientManagementModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  clients,
  usersList,
  onAddClient,
  onUpdateClient,
  onDeleteClient
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientData | null>(null);
  const [deletingClientId, setDeletingClientId] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [password, setPassword] = useState('123');

  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!isOpen) return null;

  const currentRole = currentUser?.role || 'MARKETING';
  const isSuperAdmin = currentUser?.isSuperAdmin || false;
  // User Requirement: "yang bisa melakukan itu hanya supervisor dan marketing"
  const canManageClient = currentRole === 'SUPERVISOR' || currentRole === 'MARKETING' || isSuperAdmin;

  const toggleShowPassword = (id: string) => {
    setShowPasswords(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOpenAddForm = () => {
    setName('');
    setContactPerson('');
    setEmail('');
    setPhone('');
    setAddress('');
    setNotes('');
    setPassword('123');
    setEditingClient(null);
    setStatusMsg(null);
    setShowAddForm(true);
  };

  const handleOpenEditForm = (c: ClientData) => {
    setEditingClient(c);
    setName(c.name);
    setContactPerson(c.contactPerson || '');
    setEmail(c.email || '');
    setPhone(c.phone || '');
    setAddress(c.address || '');
    setNotes(c.notes || '');

    // Find linked user password if any
    const linkedUser = usersList.find(u => 
      u.role === 'CLIENT' && 
      (u.name.toLowerCase().includes(c.name.toLowerCase().trim()) || 
       c.name.toLowerCase().includes(u.name.toLowerCase().trim().replace(' (klien)', '')))
    );
    setPassword(linkedUser?.password || '123');

    setStatusMsg(null);
    setShowAddForm(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageClient) {
      setStatusMsg({ type: 'error', text: 'Akses Ditolak: Hanya Supervisor dan Marketing yang dapat menambah atau mengedit data klien!' });
      return;
    }

    if (!name.trim()) {
      setStatusMsg({ type: 'error', text: 'Nama Perusahaan/Klien wajib diisi!' });
      return;
    }

    setIsSubmitting(true);
    setStatusMsg(null);

    try {
      if (editingClient) {
        await onUpdateClient(editingClient.id, {
          name: name.trim(),
          contactPerson: contactPerson.trim() || undefined,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
          notes: notes.trim() || undefined,
          password: password.trim() || '123'
        });
        setStatusMsg({ type: 'success', text: `Data Klien "${name}" dan akun user berhasil diperbarui!` });
      } else {
        await onAddClient({
          name: name.trim(),
          contactPerson: contactPerson.trim() || undefined,
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          address: address.trim() || undefined,
          notes: notes.trim() || undefined
        });
        setStatusMsg({ type: 'success', text: `Klien "${name}" berhasil ditambahkan & akun user CLIENT (Password: 123) otomatis dibuat!` });
      }

      setShowAddForm(false);
      setEditingClient(null);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Gagal menyimpan data klien.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async (id: string) => {
    if (!canManageClient) {
      setStatusMsg({ type: 'error', text: 'Akses Ditolak: Hanya Supervisor dan Marketing yang dapat menghapus data klien!' });
      return;
    }

    setIsSubmitting(true);
    setStatusMsg(null);
    try {
      await onDeleteClient(id);
      setStatusMsg({ type: 'success', text: 'Data Klien & akun user terhubung berhasil dihapus.' });
      setDeletingClientId(null);
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Gagal menghapus data klien.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredClients = clients.filter(c => {
    const q = searchTerm.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.contactPerson && c.contactPerson.toLowerCase().includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q)) ||
      (c.phone && c.phone.toLowerCase().includes(q)) ||
      (c.address && c.address.toLowerCase().includes(q))
    );
  });

  const totalClientPages = Math.max(1, Math.ceil(filteredClients.length / pageSize));
  const safeClientPage = Math.min(currentPage, totalClientPages);
  const startClientIndex = (safeClientPage - 1) * pageSize;
  const paginatedClients = filteredClients.slice(startClientIndex, startClientIndex + pageSize);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                Kelola Data Klien & Akun Perusahaan
                <span className="px-2 py-0.5 bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-bold text-[10px] rounded-full">
                  Supervisor & Marketing
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Tambah klien baru, ganti PIC/kontak, edit data perusahaan & akun login otomatis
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
                <span className="font-semibold leading-relaxed">{statusMsg.text}</span>
              </div>
              <button 
                onClick={() => setStatusMsg(null)}
                className="text-xs opacity-60 hover:opacity-100 font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {/* Access Warning Notice if not Supervisor/Marketing */}
          {!canManageClient && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="font-bold">Akses Terbatas (Peran: {currentRole}):</p>
                <p className="text-amber-800 text-[11px]">
                  Hanya akun dengan peran <strong>SUPERVISOR</strong> atau <strong>MARKETING</strong> yang diizinkan untuk menambah, mengedit PIC, atau menghapus data klien.
                </p>
              </div>
            </div>
          )}

          {/* Controls Bar: Search + Add Button */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Cari nama klien, PIC, email, atau no. telepon..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition"
              />
            </div>

            {canManageClient && (
              <button
                onClick={handleOpenAddForm}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-600/20 transition flex items-center gap-1.5 active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>+ Tambah Klien Baru</span>
              </button>
            )}
          </div>

          {/* Modal / Form Create/Edit Client */}
          {showAddForm && (
            <div className="p-5 bg-indigo-50/50 border border-indigo-200/80 rounded-2xl space-y-4 animate-in fade-in duration-200">
              <div className="flex items-center justify-between border-b border-indigo-200/60 pb-2">
                <h3 className="text-xs font-bold text-indigo-950 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <span>{editingClient ? `Edit Data Klien: ${editingClient.name}` : 'Form Tambah Klien Baru'}</span>
                </h3>
                <button
                  onClick={() => setShowAddForm(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-indigo-100 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveClient} className="space-y-3.5 text-xs">
                {/* Notice Auto-User Creation */}
                <div className="p-3 bg-white rounded-xl border border-indigo-200 text-[11px] text-indigo-900 space-y-1">
                  <p className="font-bold flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Otomatisasi Akun Login Klien:</span>
                  </p>
                  <p className="text-slate-600 leading-relaxed">
                    Setiap klien yang ditambahkan akan <strong>otomatis dibuatkan data akun pengguna (Peran: CLIENT)</strong> dengan password default <code>123</code> (dapat disesuaikan) agar klien dapat login & memberikan review desain.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Klien / Perusahaan <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="cth: PT Nusantara Food & Beverage"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs font-medium"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Person In Charge (PIC) / Nama Kontak <span className="text-slate-400 font-normal">(Dapat Diubah)</span>
                    </label>
                    <div className="relative">
                      <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="cth: Ibu Ratna / Pak Budi"
                        value={contactPerson}
                        onChange={(e) => setContactPerson(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Email Klien <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        placeholder="cth: ratna@nusantarafood.co.id"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      No. Telepon / WhatsApp PIC <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="cth: 081234567800"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs font-medium"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Alamat Kantor / Perusahaan <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="cth: Kawasan Industri Cikarang Block C2, Bekasi"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs font-medium"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Catatan / Brief Klien <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <div className="relative">
                      <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="cth: Brand F&B aktif promo bulanan"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Password Login Akun Klien <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="Default password '123'"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs font-mono font-bold"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-md transition disabled:opacity-50"
                  >
                    {isSubmitting ? 'Memproses...' : (editingClient ? 'Simpan Perubahan' : 'Tambah & Buat Akun Klien')}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Client List Table / Cards */}
          <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
            {filteredClients.length === 0 ? (
              <div className="p-12 text-center text-slate-400 bg-slate-50 border border-dashed rounded-2xl">
                <Building2 className="w-10 h-10 mx-auto mb-2 opacity-40 text-slate-500" />
                <p className="text-xs font-semibold">Tidak ada data klien yang ditemukan.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {searchTerm ? 'Coba gunakan kata kunci pencarian lain.' : 'Klik "+ Tambah Klien Baru" untuk mendaftarkan klien baru.'}
                </p>
              </div>
            ) : (
              paginatedClients.map((client) => {
                // Find associated User account
                const linkedUser = usersList.find(u => 
                  u.role === 'CLIENT' && 
                  (u.name.toLowerCase().includes(client.name.toLowerCase().trim()) || 
                   client.name.toLowerCase().includes(u.name.toLowerCase().trim().replace(' (klien)', '')))
                );

                return (
                  <div
                    key={client.id}
                    className="p-4 bg-white border border-slate-200 rounded-2xl hover:border-slate-300 transition shadow-xs space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                          {client.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-bold text-xs text-slate-900">{client.name}</h4>
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-mono font-semibold rounded">
                              {client.id}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                            PIC (Person In Charge): <strong className="text-slate-800">{client.contactPerson || 'Belum diatur'}</strong>
                          </p>
                        </div>
                      </div>

                      {/* Actions for Supervisor & Marketing */}
                      {canManageClient && (
                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                          <button
                            onClick={() => handleOpenEditForm(client)}
                            className="px-2.5 py-1.5 text-xs font-bold bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 rounded-xl flex items-center gap-1 transition"
                            title="Edit Data Klien & PIC"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit PIC/Data</span>
                          </button>

                          <button
                            onClick={() => setDeletingClientId(client.id)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl transition"
                            title="Hapus Klien"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Contact details & Auto User Account Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-[11px] text-slate-600">
                      <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{client.email || 'Tanpa Email'}</span>
                      </div>

                      <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{client.phone || 'Tanpa No. Telepon'}</span>
                      </div>

                      <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-100 sm:col-span-2 md:col-span-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{client.address || 'Tanpa Alamat'}</span>
                      </div>
                    </div>

                    {/* Linked Client User Account Login Details */}
                    <div className="p-3 bg-indigo-50/70 border border-indigo-200/80 rounded-xl flex items-center justify-between gap-3 text-xs flex-wrap">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                        <div>
                          <span className="text-[10px] text-indigo-800 font-bold block uppercase tracking-wider">
                            Akun User Client Login:
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-800">
                            @{linkedUser?.username || `client_${client.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-600 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-2xs">
                          <Key className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-slate-500">Password:</span>
                          <span className="font-bold text-slate-900">
                            {showPasswords[client.id] ? (linkedUser?.password || '123') : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleShowPassword(client.id)}
                            className="p-0.5 text-slate-400 hover:text-slate-700 transition"
                            title="Tampilkan / Sembunyikan Password"
                          >
                            {showPasswords[client.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[10px] rounded border border-emerald-300">
                          PERAN: CLIENT
                        </span>
                      </div>
                    </div>

                    {/* Delete Confirmation Alert inline */}
                    {deletingClientId === client.id && (
                      <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 animate-in fade-in duration-150">
                        <div className="flex items-center gap-2 text-xs text-rose-900 font-semibold">
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Yakin ingin menghapus data klien "{client.name}" & akun terhubung?</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setDeletingClientId(null)}
                            className="px-3 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs rounded-lg transition"
                          >
                            Batal
                          </button>
                          <button
                            onClick={() => handleDeleteConfirm(client.id)}
                            disabled={isSubmitting}
                            className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg transition shadow-xs"
                          >
                            {isSubmitting ? 'Menghapus...' : 'Ya, Hapus'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <Pagination
            currentPage={safeClientPage}
            totalItems={filteredClients.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            itemLabel="klien"
          />
        </div>

        {/* Footer */}
        <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-indigo-600" />
            <span>Perubahan data klien akan langsung diperbarui di Google Sheets & sistem Work Order.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl transition"
          >
            Tutup Modal
          </button>
        </div>

      </div>
    </div>
  );
};
