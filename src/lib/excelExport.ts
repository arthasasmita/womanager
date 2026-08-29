import * as XLSX from 'xlsx';
import { WorkOrder, UserAccount, ClientData, ContentPlanItem } from '../types';

export function exportDatabaseToExcel(data: {
  workOrders: WorkOrder[];
  users?: UserAccount[];
  clients?: ClientData[];
  contentPlans?: ContentPlanItem[];
}) {
  try {
    const wb = XLSX.utils.book_new();

    const formatDate = (dateStr?: string) => {
      if (!dateStr) return '-';
      try {
        const d = new Date(dateStr);
        return isNaN(d.getTime()) ? String(dateStr) : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
      } catch {
        return String(dateStr);
      }
    };

    const statusMap: Record<string, string> = {
      QUEUE: 'Dalam Antrian',
      IN_PROGRESS: 'Sedang Dikerjakan',
      IN_REVIEW: 'Menunggu Review',
      APPROVED: 'Selesai (Disetujui)',
      REVISION: 'Perlu Revisi'
    };

    // 1. Work Orders Sheet
    const woHeaders = [
      'ID Work Order',
      'Nama Klien',
      'Nama Marketing',
      'Nama Desainer',
      'Nama Proyek',
      'Kategori',
      'Rincian Brief',
      'Status Task',
      'Prioritas',
      'Deadline Target',
      'Estimasi Selesai',
      'Link File Master (Drive/Figma)',
      'Preview URL Design',
      'Feedback Klien',
      'Feedback Marketing',
      'Progres (%)',
      'Jumlah Revisi',
      'Jumlah Edit/Revisi Form',
      'Tanggal Dibuat',
      'Terakhir Diperbarui'
    ];

    const woRows = (data.workOrders || []).map((wo) => [
      String(wo.id || '-'),
      String(wo.clientName || '-'),
      String(wo.marketingName || '-'),
      String(wo.designerName || 'Belum Diambil'),
      String(wo.projectName || '-'),
      String(wo.category || '-'),
      String(wo.briefDetails || '-').replace(/\r?\n/g, ' '),
      String(statusMap[wo.status] || wo.status || 'Antrian'),
      String(wo.priority || 'MEDIUM'),
      formatDate(wo.targetDeadline),
      String(wo.designerTimeEstimate || wo.initialTimeEstimate || '-'),
      String(wo.fileLink || '-'),
      String(wo.currentPreviewUrl || '-'),
      String(wo.clientFeedback || '-'),
      String(wo.marketingFeedback || '-'),
      String((wo.progressPercent ?? 0) + '%'),
      Number(wo.revisions?.length || 0),
      Number(wo.editCount || 0),
      formatDate(wo.createdAt),
      formatDate(wo.updatedAt)
    ]);

    const wsWO = XLSX.utils.aoa_to_sheet([woHeaders, ...woRows]);
    // Set column widths
    wsWO['!cols'] = [
      { wch: 12 }, { wch: 25 }, { wch: 20 }, { wch: 20 },
      { wch: 30 }, { wch: 22 }, { wch: 45 }, { wch: 18 },
      { wch: 12 }, { wch: 18 }, { wch: 18 }, { wch: 30 },
      { wch: 30 }, { wch: 30 }, { wch: 30 }, { wch: 12 },
      { wch: 14 }, { wch: 16 }, { wch: 20 }, { wch: 20 }
    ];
    XLSX.utils.book_append_sheet(wb, wsWO, 'Work Orders');

    // 2. Data Users Sheet
    const userHeaders = [
      'ID User',
      'Nama Lengkap',
      'Username',
      'Email (Opsional)',
      'Kontak / No. HP (Opsional)',
      'Alamat (Opsional)',
      'Kata Sandi',
      'Level / Tipe Akses',
      'Peran Utama',
      'Super Admin',
      'Jabatan / Title',
      'Tanggal Dibuat'
    ];

    const userRows = (data.users || []).map((u) => [
      String(u.id || '-'),
      String(u.name || '-'),
      String(u.username || '-'),
      String(u.email || '-'),
      String(u.contact || '-'),
      String(u.address || '-'),
      String(u.password || '123456'),
      String(u.isSuperAdmin ? 'SUPER ADMIN' : u.role),
      String(u.role),
      u.isSuperAdmin ? 'Ya (Super Admin)' : 'Tidak',
      String(u.title || '-'),
      formatDate(u.createdAt)
    ]);

    const wsUsers = XLSX.utils.aoa_to_sheet([userHeaders, ...userRows]);
    wsUsers['!cols'] = [
      { wch: 15 }, { wch: 25 }, { wch: 18 }, { wch: 25 },
      { wch: 20 }, { wch: 30 }, { wch: 16 }, { wch: 18 },
      { wch: 18 }, { wch: 18 }, { wch: 25 }, { wch: 20 }
    ];
    XLSX.utils.book_append_sheet(wb, wsUsers, 'Data Users');

    // 3. Data Clients Sheet
    const clientHeaders = [
      'ID Klien',
      'Nama Klien / Perusahaan',
      'Person In Charge (PIC)',
      'Email',
      'No. Telepon / WA',
      'Alamat Kantor',
      'Catatan Khusus',
      'Tanggal Ditambahkan'
    ];

    const clientRows = (data.clients || []).map((c) => [
      String(c.id || '-'),
      String(c.name || '-'),
      String(c.contactPerson || '-'),
      String(c.email || '-'),
      String(c.phone || '-'),
      String(c.address || '-'),
      String(c.notes || '-'),
      formatDate(c.createdAt)
    ]);

    const wsClients = XLSX.utils.aoa_to_sheet([clientHeaders, ...clientRows]);
    wsClients['!cols'] = [
      { wch: 12 }, { wch: 30 }, { wch: 22 }, { wch: 25 },
      { wch: 20 }, { wch: 35 }, { wch: 30 }, { wch: 20 }
    ];
    XLSX.utils.book_append_sheet(wb, wsClients, 'Data Clients');

    // 4. List Contents Sheet
    const contentHeaders = [
      'ID Content Plan',
      'Tanggal Rilis',
      'Nama Klien',
      'Platform',
      'Pilar Konten',
      'Judul / Topik Konten',
      'Format Konten',
      'Penanggung Jawab (Creator/Designer)',
      'Status Rencana',
      'Link Asset / Drive',
      'Catatan Brief',
      'Dibuat Oleh',
      'Peran Pembuat',
      'Work Order Terkait',
      'Tanggal Dibuat',
      'Terakhir Diperbarui'
    ];

    const contentRows = (data.contentPlans || []).map((cp) => {
      const formattedLinks = (cp.links && cp.links.length > 0)
        ? cp.links.map(l => typeof l === 'string' ? l : `${l.title ? l.title + ': ' : ''}${l.url}`).join(' | ')
        : (cp.link || '-');

      return [
        String(cp.id || '-'),
        String(cp.publishDate || '-'),
        String(cp.clientName || '-'),
        String(cp.platform || '-'),
        String(cp.pillar || '-'),
        String(cp.titleTopic || '-'),
        String(cp.format || '-'),
        String(cp.designerOrCreator || '-'),
        String(cp.status || '-'),
        String(formattedLinks),
        String(cp.notes || '-').replace(/\r?\n/g, ' '),
        String(cp.createdByName || '-'),
        String(cp.createdByRole || '-'),
        String(cp.linkedWorkOrderId || '-'),
        formatDate(cp.createdAt),
        formatDate(cp.updatedAt)
      ];
    });

    const wsContent = XLSX.utils.aoa_to_sheet([contentHeaders, ...contentRows]);
    wsContent['!cols'] = [
      { wch: 14 }, { wch: 15 }, { wch: 25 }, { wch: 15 },
      { wch: 18 }, { wch: 30 }, { wch: 20 }, { wch: 22 },
      { wch: 16 }, { wch: 30 }, { wch: 40 }, { wch: 20 },
      { wch: 16 }, { wch: 18 }, { wch: 20 }, { wch: 20 }
    ];
    XLSX.utils.book_append_sheet(wb, wsContent, 'List Contents');

    const dateStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(wb, `Database_DesignFlow_Pro_${dateStr}.xlsx`);
    return true;
  } catch (err) {
    console.error('Failed to export excel:', err);
    throw err;
  }
}
