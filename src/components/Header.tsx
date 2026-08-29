import React, { useState, useRef, useEffect } from 'react';
import { 
  Palette, 
  Plus, 
  Bot, 
  FileSpreadsheet, 
  Bell, 
  UserCheck, 
  RefreshCw, 
  Radio, 
  CheckCircle2, 
  Clock, 
  Sparkles, 
  LogOut, 
  ShieldAlert, 
  UserPlus, 
  User as UserIcon, 
  Menu, 
  X, 
  Download, 
  Building2,
  KeyRound,
  ChevronDown,
  ShieldCheck,
  SlidersHorizontal,
  MoreVertical,
  Database
} from 'lucide-react';
import { UserRole, GoogleSheetsConfig, AppNotification, UserAccount } from '../types';

export type AppView = 'kanban' | 'table' | 'timeline' | 'workload' | 'dependency' | 'analytics' | 'content_plan' | 'daily_task' | 'insights';

interface HeaderProps {
  currentRole: UserRole;
  currentUser: UserAccount | null;
  onRoleChange: (role: UserRole) => void;
  sheetsConfig: GoogleSheetsConfig;
  onOpenSheetsModal: () => void;
  onOpenCreateModal: () => void;
  onOpenAutoPickModal: () => void;
  onOpenNotificationDrawer: () => void;
  onOpenUserManagementModal?: () => void;
  onOpenClientManagementModal?: () => void;
  onOpenChangePasswordModal?: () => void;
  onOpenDatabaseBackupModal?: () => void;
  onDownloadExcel?: () => void;
  notifications: AppNotification[];
  unreadCount: number;
  isRealtimeConnected: boolean;
  onSyncSheets: () => void;
  isSyncingSheets: boolean;
  activeView: AppView;
  onViewChange: (view: AppView) => void;
  onLogout: () => void;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  currentUser,
  onRoleChange,
  sheetsConfig,
  onOpenSheetsModal,
  onOpenCreateModal,
  onOpenAutoPickModal,
  onOpenNotificationDrawer,
  onOpenUserManagementModal,
  onOpenClientManagementModal,
  onOpenChangePasswordModal,
  onOpenDatabaseBackupModal,
  onDownloadExcel,
  unreadCount,
  isRealtimeConnected,
  onSyncSheets,
  isSyncingSheets,
  activeView,
  onViewChange,
  onLogout,
  isMobileMenuOpen,
  onToggleMobileMenu
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDropdownOpen]);

  return (
    <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-3 sm:px-6 shrink-0 text-xs shadow-xs z-30 relative">
      <div className="flex items-center gap-2 min-w-0 shrink">
        {/* Mobile Sidebar Hamburger Toggle */}
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition border border-slate-200 shrink-0"
            aria-label="Toggle Navigation"
          >
            {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        )}

        <h1 className="text-xs sm:text-base font-bold text-slate-800 tracking-tight truncate min-w-0 flex items-center gap-1.5">
          <span className="hidden sm:inline">Work Order Management</span>
          <span className="sm:hidden">WO System</span>
        </h1>

        {currentUser?.isSuperAdmin && (
          <span className="hidden sm:flex items-center gap-1 bg-amber-50 text-amber-800 rounded-full px-2 py-0.5 border border-amber-200 text-[10px] font-bold shrink-0">
            <ShieldAlert className="w-3 h-3 text-amber-600" />
            SUPER ADMIN
          </span>
        )}
      </div>

      {/* Header Actions Area */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Primary Action Buttons (Always Fast Access) */}
        {(currentRole === 'MARKETING' || currentRole === 'SUPERVISOR' || currentRole === 'CONTENT_CREATOR') && (
          <button
            onClick={onOpenCreateModal}
            className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1.5 rounded-lg font-semibold text-[11px] flex items-center gap-1 shadow-xs transition active:scale-95 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Order</span>
          </button>
        )}

        {(currentRole === 'DESIGNER' || currentRole === 'SUPERVISOR' || currentRole === 'CONTENT_CREATOR') && (
          <button
            onClick={onOpenAutoPickModal}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded-lg font-semibold text-[11px] flex items-center gap-1 shadow-xs transition active:scale-95 shrink-0"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>Klaim</span>
          </button>
        )}

        {/* Desktop Quick Tools */}
        <div className="hidden lg:flex items-center gap-1.5">
          {/* Google Sheets Status Pill (Super Admin Only) */}
          {currentUser?.isSuperAdmin && (
            <div className="flex items-center gap-1">
              <button
                onClick={onOpenSheetsModal}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg font-semibold text-[11px] border transition shrink-0 ${
                  sheetsConfig.isConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                }`}
                title="Google Sheets Status (Khusus Super Admin)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{sheetsConfig.isConnected ? 'Sheets Live' : 'Sheets'}</span>
              </button>

              {sheetsConfig.isConnected && (
                <button
                  onClick={onSyncSheets}
                  disabled={isSyncingSheets}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition border border-slate-200 shrink-0"
                  title="Sinkronkan Sekarang"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin text-blue-600' : ''}`} />
                </button>
              )}
            </div>
          )}

          {/* Super Admin Quick Manage Users */}
          {currentUser?.isSuperAdmin && onOpenUserManagementModal && (
            <button
              onClick={onOpenUserManagementModal}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 px-2 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-xs transition active:scale-95 border border-amber-600/30 shrink-0"
              title="Kelola & Tambah Akun Pengguna (Super Admin)"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ Akun</span>
            </button>
          )}

          {/* Super Admin / Admin Quick Database JSON Backup & Migration */}
          {currentUser?.isSuperAdmin && onOpenDatabaseBackupModal && (
            <button
              type="button"
              onClick={onOpenDatabaseBackupModal}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-xs transition active:scale-95 cursor-pointer shrink-0 border border-indigo-500/30"
              title="Backup & Migrasi Database JSON (Ekspor/Impor Snapshot)"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Backup JSON</span>
            </button>
          )}

          {/* Super Admin Quick Download Excel */}
          {currentUser?.isSuperAdmin && onDownloadExcel && (
            <button
              type="button"
              onClick={onDownloadExcel}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-xs transition active:scale-95 cursor-pointer shrink-0"
              title="Unduh Rekap Spreadsheet Excel (Super Admin)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
          )}

          {/* Client Management for Supervisor & Marketing */}
          {(currentRole === 'MARKETING' || currentRole === 'SUPERVISOR' || currentUser?.isSuperAdmin) && onOpenClientManagementModal && (
            <button
              onClick={onOpenClientManagementModal}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-2 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-xs transition active:scale-95 border border-indigo-500/30 shrink-0"
              title="Kelola Data Klien & PIC (Supervisor & Marketing)"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Data Klien</span>
            </button>
          )}
        </div>

        {/* Notification Bell */}
        <button
          onClick={onOpenNotificationDrawer}
          className="relative p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition border border-slate-200 shrink-0"
          title="Notifikasi"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center animate-pulse">
              {unreadCount}
            </span>
          )}
        </button>

        {/* Dropdown Menu Container (For Mobile & Desktop User Navigation) */}
        {currentUser && (
          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className={`flex items-center gap-1.5 pl-2 pr-2 py-1 rounded-xl border transition active:scale-95 ${
                isDropdownOpen
                  ? 'bg-slate-100 border-slate-300 ring-2 ring-indigo-500/20'
                  : 'bg-white hover:bg-slate-50 border-slate-200'
              }`}
              title="Menu Akun & Pengaturan"
            >
              <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-xs">
                {currentUser.name.charAt(0).toUpperCase()}
              </div>

              <div className="hidden sm:flex flex-col text-left text-[11px] leading-tight max-w-[120px]">
                <span className="font-bold text-slate-800 truncate">{currentUser.name}</span>
                <span className="text-[10px] text-slate-500 font-medium truncate">
                  {currentUser.isSuperAdmin ? 'Super Admin' : currentUser.title || currentUser.role}
                </span>
              </div>

              <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown Card */}
            {isDropdownOpen && (
              <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 z-50 divide-y divide-slate-100">
                {/* User Identity Header */}
                <div className="p-3.5 bg-slate-900 text-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-bold flex items-center justify-center text-sm shadow-md">
                        {currentUser.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-xs truncate text-white">{currentUser.name}</h4>
                        <p className="text-[11px] text-slate-300 truncate">@{currentUser.username}</p>
                      </div>
                    </div>
                    {currentUser.isSuperAdmin && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1 shrink-0">
                        <ShieldCheck className="w-3 h-3 text-amber-400" />
                        SUPER ADMIN
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
                    <span>Peran: <strong className="text-slate-200">{currentUser.role}</strong></span>
                    {currentUser.companyName && (
                      <span className="truncate max-w-[130px]">{currentUser.companyName}</span>
                    )}
                  </div>
                </div>

                {/* Management Actions (Highlighted for Super Admin & Mobile) */}
                <div className="p-2 space-y-1">
                  {currentUser.isSuperAdmin && onOpenUserManagementModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onOpenUserManagementModal();
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-amber-900 flex items-center gap-2.5 transition"
                    >
                      <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700">
                        <UserPlus className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold flex items-center gap-1.5">
                          Kelola & Tambah Akun
                          <span className="text-[9px] font-bold bg-amber-200/80 text-amber-900 px-1.5 py-0.2 rounded">Admin</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-normal">Buat akun tim desainer & marketing</p>
                      </div>
                    </button>
                  )}

                  {currentUser.isSuperAdmin && onDownloadExcel && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onDownloadExcel();
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 flex items-center gap-2.5 transition"
                    >
                      <div className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700">
                        <Download className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold flex items-center gap-1.5">
                          Unduh Database Excel (.xlsx)
                          <span className="text-[9px] font-bold bg-emerald-200/80 text-emerald-900 px-1.5 py-0.2 rounded">Export</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-normal">4 Sheets (Work Orders, Users, Clients, Content)</p>
                      </div>
                    </button>
                  )}

                  {onOpenDatabaseBackupModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onOpenDatabaseBackupModal();
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 flex items-center gap-2.5 transition"
                    >
                      <div className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700">
                        <Database className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold flex items-center gap-1.5">
                          Backup & Migrasi Database (.json)
                          <span className="text-[9px] font-bold bg-indigo-200/80 text-indigo-900 px-1.5 py-0.2 rounded">JSON Backup</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-normal">Ekspor & restore data untuk migrasi akun Google</p>
                      </div>
                    </button>
                  )}

                  {(currentRole === 'MARKETING' || currentRole === 'SUPERVISOR' || currentUser?.isSuperAdmin) && onOpenClientManagementModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onOpenClientManagementModal();
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 flex items-center gap-2.5 transition"
                    >
                      <div className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold">Data Klien & Kontak PIC</div>
                        <p className="text-[10px] text-slate-500 font-normal">Kelola database perusahaan & klien</p>
                      </div>
                    </button>
                  )}

                  {currentUser?.isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onOpenSheetsModal();
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2.5 transition"
                    >
                      <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
                        <FileSpreadsheet className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold flex items-center justify-between">
                          <span>Google Sheets Sync</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${sheetsConfig.isConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {sheetsConfig.isConnected ? 'Terhubung' : 'Belum Konfigurasi'}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-normal">Sinkronisasi otomatis spreadsheet (Super Admin)</p>
                      </div>
                    </button>
                  )}
                </div>

                {/* Account Security & Logout */}
                <div className="p-2 space-y-1 bg-slate-50/50">
                  {onOpenChangePasswordModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onOpenChangePasswordModal();
                      }}
                      className="w-full px-3 py-2 text-left rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2.5 transition"
                    >
                      <div className="p-1.5 rounded-lg bg-slate-200/80 text-slate-700">
                        <KeyRound className="w-4 h-4" />
                      </div>
                      <span>Ganti Kata Sandi Akun</span>
                    </button>
                  )}

                  {/* High Visibility Logout Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3 py-2.5 text-left rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-100/90 bg-rose-50 border border-rose-200/80 flex items-center gap-2.5 transition active:scale-98 cursor-pointer mt-1"
                  >
                    <div className="p-1.5 rounded-lg bg-rose-600 text-white shadow-xs">
                      <LogOut className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-rose-900">Keluar dari Akun</div>
                      <p className="text-[10px] text-rose-600/90 font-normal">Logout dari sesi dashboard</p>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};


