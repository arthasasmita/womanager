import React from 'react';
import { X, Bell, CheckCheck, Circle, Clock, ArrowRight, Sparkles } from 'lucide-react';
import { AppNotification } from '../types';
import { formatDateIndonesian } from '../lib/formatters';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onSelectNotification: (workOrderId: string) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  onMarkAllRead,
  onSelectNotification
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="bg-slate-900 text-white p-4 px-6 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-600/30 text-indigo-400 rounded-lg">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Pusat Notifikasi Real-time</h2>
              <p className="text-xs text-slate-400">Pembaruan status, hasil upload & revisi</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Header */}
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600">
            {notifications.filter(n => !n.isRead).length} Notifikasi Belum Dibaca
          </span>
          <button
            onClick={onMarkAllRead}
            className="text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 transition"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Tandai Dibaca Semua
          </button>
        </div>

        {/* Notifications Feed List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notifications.length > 0 ? (
            notifications.map((notif) => (
              <div
                key={notif.id}
                onClick={() => {
                  onSelectNotification(notif.workOrderId);
                  onClose();
                }}
                className={`p-3.5 rounded-2xl border transition cursor-pointer group hover:shadow-md ${
                  notif.isRead
                    ? 'bg-slate-50/80 border-slate-200/80 text-slate-700'
                    : 'bg-indigo-50/60 border-indigo-200 text-slate-900 shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900">
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse shrink-0" />
                    )}
                    <span>{notif.title}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {formatDateIndonesian(notif.timestamp)}
                  </span>
                </div>

                <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                  {notif.message}
                </p>

                <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[10px]">
                  <span className="text-slate-500 font-medium">
                    Oleh: <span className="font-semibold text-indigo-700">{notif.actorName}</span> ({notif.actorRole})
                  </span>
                  <span className="text-indigo-600 font-bold group-hover:translate-x-1 transition flex items-center gap-0.5">
                    Lihat WO <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="p-12 text-center text-slate-400">
              <Bell className="w-10 h-10 mx-auto mb-2 opacity-40" />
              <p className="text-xs">Belum ada notifikasi.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-200 text-center text-[10px] text-slate-400 bg-slate-50">
          Notifikasi terhubung via Server-Sent Events (SSE)
        </div>
      </div>
    </div>
  );
};
