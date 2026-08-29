import { WorkOrderStatus, PriorityLevel } from '../types';

export function getStatusBadge(status: WorkOrderStatus) {
  switch (status) {
    case 'QUEUE':
      return {
        label: 'Antrian',
        color: 'bg-amber-100 text-amber-800 border-amber-300',
        dot: 'bg-amber-500',
        bgLight: 'bg-amber-50',
        progressColor: 'bg-amber-500'
      };
    case 'IN_PROGRESS':
      return {
        label: 'Dalam Pengerjaan',
        color: 'bg-indigo-100 text-indigo-800 border-indigo-300',
        dot: 'bg-indigo-500 animate-pulse',
        bgLight: 'bg-indigo-50',
        progressColor: 'bg-indigo-600'
      };
    case 'IN_REVIEW':
      return {
        label: 'Menunggu Approval',
        color: 'bg-purple-100 text-purple-800 border-purple-300',
        dot: 'bg-purple-500 animate-ping',
        bgLight: 'bg-purple-50',
        progressColor: 'bg-purple-600'
      };
    case 'REVISION':
      return {
        label: 'Perlu Revisi',
        color: 'bg-rose-100 text-rose-800 border-rose-300',
        dot: 'bg-rose-500',
        bgLight: 'bg-rose-50',
        progressColor: 'bg-rose-500'
      };
    case 'APPROVED':
      return {
        label: 'Disetujui / Selesai',
        color: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        dot: 'bg-emerald-500',
        bgLight: 'bg-emerald-50',
        progressColor: 'bg-emerald-600'
      };
  }
}

export function getPriorityBadge(priority: PriorityLevel) {
  switch (priority) {
    case 'URGENT':
      return {
        label: 'URGENT',
        color: 'bg-red-600 text-white font-bold animate-pulse',
        badge: 'bg-red-100 text-red-800 border-red-300'
      };
    case 'HIGH':
      return {
        label: 'Tinggi',
        color: 'bg-orange-500 text-white font-semibold',
        badge: 'bg-orange-100 text-orange-800 border-orange-300'
      };
    case 'MEDIUM':
      return {
        label: 'Sedang',
        color: 'bg-sky-500 text-white',
        badge: 'bg-sky-100 text-sky-800 border-sky-300'
      };
    case 'LOW':
      return {
        label: 'Rendah',
        color: 'bg-slate-400 text-white',
        badge: 'bg-slate-100 text-slate-700 border-slate-300'
      };
  }
}

export function formatDateIndonesian(dateString?: string): string {
  if (!dateString) return '-';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch (err) {
    return dateString;
  }
}

export function getTimeRemaining(targetDeadlineStr: string): { text: string; isOverdue: boolean; isNear: boolean } {
  try {
    const deadline = new Date(targetDeadlineStr).getTime();
    const now = Date.now();
    const diffMs = deadline - now;

    if (diffMs < 0) {
      const hoursOver = Math.abs(Math.floor(diffMs / (1000 * 60 * 60)));
      return {
        text: `Terlewat ${hoursOver > 24 ? `${Math.floor(hoursOver / 24)} hari` : `${hoursOver} jam`}`,
        isOverdue: true,
        isNear: false
      };
    }

    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) {
      return {
        text: `${diffDays} hari lagi`,
        isOverdue: false,
        isNear: diffDays <= 1
      };
    }

    return {
      text: `${diffHours} jam lagi`,
      isOverdue: false,
      isNear: true
    };
  } catch {
    return { text: targetDeadlineStr, isOverdue: false, isNear: false };
  }
}

export function formatCurrencyIDR(val?: number): string {
  if (val === undefined || val === null || isNaN(val)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(val);
}

export function getDirectImageUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  // 1. Convert Google Drive share links
  const driveMatch = trimmed.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
  }

  // 2. Convert Imgur view links
  const imgurMatch = trimmed.match(/imgur\.com\/(?:a\/)?([a-zA-Z0-9]+)$/);
  if (imgurMatch && imgurMatch[1] && !trimmed.includes('i.imgur.com')) {
    return `https://i.imgur.com/${imgurMatch[1]}.jpg`;
  }

  // 3. Convert Dropbox share links
  if (trimmed.includes('dropbox.com') && trimmed.includes('dl=0')) {
    return trimmed.replace('dl=0', 'raw=1');
  }

  // 4. Convert ImgBB viewer links (e.g. ibb.co/XYZ or ibb.co.com/XYZ -> i.ibb.co/XYZ or i.ibb.co.com/XYZ)
  if (/^https?:\/\/(www\.)?ibb\.co(\.com)?\/[a-zA-Z0-9]+$/.test(trimmed)) {
    return trimmed.replace(/^https?:\/\/(www\.)?ibb\.co(\.com)?\//, 'https://i.ibb.co/');
  }

  return trimmed;
}

export function getProxiedImageUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
  return `/api/proxy-image?url=${encodeURIComponent(trimmed)}`;
}

