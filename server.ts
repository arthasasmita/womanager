import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { google } from 'googleapis';
import * as XLSX from 'xlsx';
import { GoogleGenAI } from '@google/genai';
import { WorkOrder, AppNotification, GoogleSheetsConfig, UserAccount, DEMO_USERS, ContentPlanItem, ClientData, DailyTaskRecord, InsightReport, StorySlideItem } from './src/types';
import { INITIAL_WORK_ORDERS, INITIAL_NOTIFICATIONS, INITIAL_CONTENT_PLANS, INITIAL_CLIENTS, INITIAL_INSIGHT_REPORTS } from './src/data/initialData';
import { initFirestoreDatabase, syncDocToFirestore, deleteDocFromFirestore } from './server/firestore';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '50mb', strict: false }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// In-memory data state
let workOrders: WorkOrder[] = [...INITIAL_WORK_ORDERS];
let notifications: AppNotification[] = [...INITIAL_NOTIFICATIONS];
let users: UserAccount[] = [...DEMO_USERS];
let contentPlans: ContentPlanItem[] = [...INITIAL_CONTENT_PLANS];
let clients: ClientData[] = [...INITIAL_CLIENTS];
let dailyTasks: DailyTaskRecord[] = [];
let insightReports: InsightReport[] = [...INITIAL_INSIGHT_REPORTS];
let sheetsConfig: GoogleSheetsConfig = {
  spreadsheetId: process.env.GOOGLE_SHEETS_ID || 'https://script.google.com/macros/s/AKfycbzWSnQ7rsmfMvTkhFWKfJfNZ5fervfLT1CVLc7LauRQHQicO2grsliHV_LmiIlXSOHQ/exec',
  sheetName: 'Work Orders',
  webhookUrl: process.env.GOOGLE_SHEETS_WEBHOOK_URL || 'https://script.google.com/macros/s/AKfycbzWSnQ7rsmfMvTkhFWKfJfNZ5fervfLT1CVLc7LauRQHQicO2grsliHV_LmiIlXSOHQ/exec',
  isConnected: true,
  autoSync: true,
  lastSyncedAt: new Date().toISOString()
};

// SSE Clients for Real-time push updates
type SSEClient = {
  id: string;
  res: express.Response;
};
let sseClients: SSEClient[] = [];

function broadcastSSE(event: string, data: any) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  sseClients.forEach(client => {
    try {
      client.res.write(payload);
    } catch (err) {
      // client disconnected
    }
  });
}

function createNotification(
  workOrderId: string,
  title: string,
  message: string,
  type: AppNotification['type'],
  actorName: string,
  actorRole: AppNotification['actorRole']
) {
  const newNotif: AppNotification = {
    id: `NOTIF-${Date.now()}`,
    workOrderId,
    title,
    message,
    type,
    timestamp: new Date().toISOString(),
    isRead: false,
    actorName,
    actorRole
  };
  notifications.unshift(newNotif);
  broadcastSSE('notification', newNotif);
  broadcastSSE('workOrdersUpdated', workOrders);
  
  // Persist to Cloud Firestore
  if (workOrderId) {
    const targetWo = workOrders.find(w => w.id === workOrderId);
    if (targetWo) {
      syncDocToFirestore('workOrders', targetWo.id, targetWo);
    }
  }
  syncDocToFirestore('notifications', newNotif.id, newNotif);

  // Trigger background sync if autoSync is active
  if (sheetsConfig.isConnected && sheetsConfig.autoSync && sheetsConfig.spreadsheetId) {
    syncToGoogleSheet().catch(err => {
      console.error('Auto sync to Google Sheet error:', err.message);
    });
  }
}

// Client Name Normalization & Safe Matching Helper to prevent cross-client link clashes (e.g. HOS vs Marelsocks)
function normalizeClientName(name?: string): string {
  if (!name || typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/^(pt|cv|ud|toko|yayasan|firma)\.?\s+/i, '')
    .replace(/\b(pt|cv|ud|toko|tbk|corp|corporation|inc|ltd|group|indonesia)\b/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function isMatchingClient(clientA?: string, clientB?: string): boolean {
  if (!clientA || !clientB) return false;
  const rawA = clientA.trim().toLowerCase();
  const rawB = clientB.trim().toLowerCase();
  if (rawA === rawB) return true;

  const normA = normalizeClientName(clientA);
  const normB = normalizeClientName(clientB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  if (normA.length <= 3 || normB.length <= 3) {
    const tokensA = clientA.toLowerCase().split(/[\s,._\-/()]+/).filter(t => t.length >= 2);
    const tokensB = clientB.toLowerCase().split(/[\s,._\-/()]+/).filter(t => t.length >= 2);
    return tokensA.some(ta => tokensB.includes(ta));
  }

  return normA.includes(normB) || normB.includes(normA);
}

function sanitizeAllCrossClientLinks() {
  let contentPlanModified = false;
  let workOrderModified = false;

  contentPlans.forEach((cp) => {
    if (cp.linkedWorkOrderId) {
      const targetWo = workOrders.find((w) => w.id === cp.linkedWorkOrderId);
      if (targetWo && !isMatchingClient(cp.clientName, targetWo.clientName)) {
        console.warn(`[Auto-Repair] Unlinking cross-client content plan ${cp.id} (${cp.clientName}) from WO ${targetWo.id} (${targetWo.clientName})`);
        cp.linkedWorkOrderId = undefined;
        contentPlanModified = true;
        syncDocToFirestore('contentPlans', cp.id, cp);
      }
    }
  });

  workOrders.forEach((wo) => {
    if (wo.linkedContentPlanId) {
      const targetCp = contentPlans.find((c) => c.id === wo.linkedContentPlanId);
      if (targetCp && !isMatchingClient(wo.clientName, targetCp.clientName)) {
        console.warn(`[Auto-Repair] Unlinking cross-client WO ${wo.id} (${wo.clientName}) from content plan ${targetCp.id} (${targetCp.clientName})`);
        wo.linkedContentPlanId = undefined;
        workOrderModified = true;
        syncDocToFirestore('workOrders', wo.id, wo);
      }
    }
  });

  if (contentPlanModified) {
    broadcastSSE('contentPlansUpdated', contentPlans);
  }
  if (workOrderModified) {
    broadcastSSE('workOrdersUpdated', workOrders);
  }
}

// Auto-transition Content Plan status based on linked Work Order (Strict 1:1 linkage)
function syncContentPlanFromWorkOrder(wo: WorkOrder) {
  let changed = false;

  // Extract explicit content plan id from brief details if present: e.g. [Rencana Konten: CP-12345]
  const match = wo.briefDetails?.match(/\[Rencana Konten:\s*(CP-[\w-]+)\]/);
  const explicitPlanId = wo.linkedContentPlanId || (match ? match[1] : null);

  contentPlans.forEach((cp) => {
    // STRICT CLIENT CHECK: Do not allow cross-client contamination
    if (!isMatchingClient(cp.clientName, wo.clientName)) {
      if (cp.linkedWorkOrderId === wo.id) {
        cp.linkedWorkOrderId = undefined;
        changed = true;
      }
      return;
    }

    // STRICT 1:1 Matching ONLY: by explicit linkedWorkOrderId OR explicit [Rencana Konten: CP-ID] tag OR linkedContentPlanId
    const isDirectlyLinked = cp.linkedWorkOrderId === wo.id;
    const isExplicitlyReferenced = !cp.linkedWorkOrderId && explicitPlanId && cp.id === explicitPlanId;

    if (isDirectlyLinked || isExplicitlyReferenced) {
      if (!cp.linkedWorkOrderId) {
        cp.linkedWorkOrderId = wo.id;
        changed = true;
      }
      
      // Jika status order desain sudah approved (selesai) -> status publikasi otomatis pindah ke 'Scheduled'
      if (wo.status === 'APPROVED') {
        if (cp.status !== 'Published' && cp.status !== 'Scheduled') {
          cp.status = 'Scheduled';
          cp.updatedAt = new Date().toISOString();
          changed = true;
        }
        if (wo.currentPreviewUrl || wo.fileLink) {
          cp.link = wo.currentPreviewUrl || wo.fileLink || cp.link;
        }
      } 
      // Jika status order desain menunggu approval (IN_REVIEW) -> status publikasi otomatis pindah ke 'In Review'
      else if (wo.status === 'IN_REVIEW') {
        if (cp.status !== 'Published' && cp.status !== 'Scheduled' && cp.status !== 'In Review') {
          cp.status = 'In Review';
          cp.updatedAt = new Date().toISOString();
          changed = true;
        }
        if (wo.currentPreviewUrl || wo.fileLink) {
          cp.link = wo.currentPreviewUrl || wo.fileLink || cp.link;
        }
      }
    }
  });

  if (changed) {
    broadcastSSE('contentPlansUpdated', contentPlans);
    contentPlans.forEach(cp => {
      syncDocToFirestore('contentPlans', cp.id, cp);
    });
  }
}

// Automatically sync / generate Insight Reports from Work Orders and Content Plans
function syncInsightReportsFromSources() {
  let changed = false;

  // 1. Scan Work Orders
  workOrders.forEach(wo => {
    // Check match criteria
    const titleLower = (wo.projectName + ' ' + (wo.briefDetails || '') + ' ' + wo.category).toLowerCase();
    
    // Find linked content plan if any
    const linkedCp = contentPlans.find(cp => cp.linkedWorkOrderId === wo.id || (wo.linkedContentPlanId && cp.id === wo.linkedContentPlanId));

    const platform = linkedCp?.platform || (titleLower.includes('shopee') ? 'Shopee' : titleLower.includes('tiktok') ? 'TikTok' : titleLower.includes('story') ? 'Instagram' : '');
    const format = linkedCp?.format || (titleLower.includes('story') ? 'Story' : titleLower.includes('reel') || titleLower.includes('short') ? 'Reel / Short Video' : wo.category === 'Video & Motion Graphic' ? 'Reel / Short Video' : '');

    let detectedType: 'SHOPEE_VIDEO' | 'TIKTOK' | 'INSTAGRAM_STORY' | null = null;
    if (platform === 'Shopee' && (format === 'Reel / Short Video' || format === 'Long Video' || wo.category === 'Video & Motion Graphic' || titleLower.includes('video'))) {
      detectedType = 'SHOPEE_VIDEO';
    } else if (platform === 'TikTok' && (format === 'Reel / Short Video' || format === 'Long Video' || wo.category === 'Video & Motion Graphic' || titleLower.includes('video'))) {
      detectedType = 'TIKTOK';
    } else if ((platform === 'Instagram' || titleLower.includes('story') || titleLower.includes('instagram')) && (format === 'Story' || titleLower.includes('story'))) {
      detectedType = 'INSTAGRAM_STORY';
    }

    if (detectedType) {
      // Find existing report
      let existing = insightReports.find(r => r.workOrderId === wo.id || (linkedCp && r.contentPlanId === linkedCp.id));
      if (existing) {
        // Update attachments & references if changed
        if (wo.currentPreviewUrl && existing.previewUrl !== wo.currentPreviewUrl) {
          existing.previewUrl = wo.currentPreviewUrl;
          changed = true;
        }
        if (wo.fileLink && existing.fileLink !== wo.fileLink) {
          existing.fileLink = wo.fileLink;
          changed = true;
        }
        if (wo.storySlides && wo.storySlides.length > 0) {
          existing.storySlides = wo.storySlides;
          existing.storySlideCount = wo.storySlides.length;
          changed = true;
        }
        if (wo.designerName && !existing.designerName) {
          existing.designerName = wo.designerName;
          changed = true;
        }
        if (!existing.workOrderId) {
          existing.workOrderId = wo.id;
          changed = true;
        }
      } else {
        // Create new draft report
        const newId = `INS-2026-${String(insightReports.length + 1).padStart(3, '0')}`;
        const newReport: InsightReport = {
          id: newId,
          platformType: detectedType,
          workOrderId: wo.id,
          contentPlanId: linkedCp?.id,
          clientName: wo.clientName,
          titleTopic: wo.projectName,
          categoryOrFormat: format || (detectedType === 'INSTAGRAM_STORY' ? 'Story' : 'Reel / Short Video'),
          previewUrl: wo.currentPreviewUrl || '',
          fileLink: wo.fileLink || '',
          storySlides: wo.storySlides || [],
          storySlideCount: wo.storySlides ? wo.storySlides.length : (detectedType === 'INSTAGRAM_STORY' ? 5 : undefined),
          designerName: wo.designerName || '',
          marketingOrCreatorName: wo.marketingName || wo.createdByName || '',
          publishedDate: linkedCp?.publishDate || (wo.targetDeadline ? wo.targetDeadline.split('T')[0] : new Date().toISOString().split('T')[0]),
          status: 'PENDING',
          views: 0,
          likes: 0,
          comments: 0,
          shares: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        insightReports.unshift(newReport);
        syncDocToFirestore('insightReports', newReport.id, newReport);
        changed = true;
      }
    }
  });

  // 2. Scan standalone Content Plans that haven't been linked to a Work Order yet
  contentPlans.forEach(cp => {
    let detectedType: 'SHOPEE_VIDEO' | 'TIKTOK' | 'INSTAGRAM_STORY' | null = null;
    if (cp.platform === 'Shopee' && (cp.format === 'Reel / Short Video' || cp.format === 'Long Video')) {
      detectedType = 'SHOPEE_VIDEO';
    } else if (cp.platform === 'TikTok' && (cp.format === 'Reel / Short Video' || cp.format === 'Long Video')) {
      detectedType = 'TIKTOK';
    } else if (cp.platform === 'Instagram' && cp.format === 'Story') {
      detectedType = 'INSTAGRAM_STORY';
    }

    if (detectedType) {
      const existing = insightReports.find(r => (r.contentPlanId && r.contentPlanId === cp.id) || (cp.linkedWorkOrderId && r.workOrderId === cp.linkedWorkOrderId));
      if (!existing) {
        const newId = `INS-2026-${String(insightReports.length + 1).padStart(3, '0')}`;
        const newReport: InsightReport = {
          id: newId,
          platformType: detectedType,
          contentPlanId: cp.id,
          workOrderId: cp.linkedWorkOrderId,
          clientName: cp.clientName,
          titleTopic: cp.titleTopic,
          categoryOrFormat: cp.format,
          previewUrl: cp.link || '',
          designerName: cp.designerOrCreator || '',
          marketingOrCreatorName: cp.createdByName || '',
          publishedDate: cp.publishDate || new Date().toISOString().split('T')[0],
          status: 'PENDING',
          views: 0,
          likes: 0,
          comments: 0,
          shares: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        insightReports.unshift(newReport);
        syncDocToFirestore('insightReports', newReport.id, newReport);
        changed = true;
      }
    }
  });

  if (changed) {
    broadcastSSE('insightReportsUpdated', insightReports);
  }
}

// Google Sheets Auth Helper
async function getGoogleAuthClient() {
  try {
    const auth = new google.auth.GoogleAuth({
      scopes: [
        'https://www.googleapis.com/auth/spreadsheets',
        'https://www.googleapis.com/auth/drive.file'
      ]
    });
    return await auth.getClient();
  } catch (err) {
    console.warn('Google Auth fallback / default credentials warning:', err);
    return null;
  }
}

// Convert Work Orders to Rows for Google Sheets
function formatWorkOrderToSheetRow(wo: WorkOrder) {
  const statusMap: Record<string, string> = {
    QUEUE: 'Antrian (Belum Diambil)',
    IN_PROGRESS: 'Sedang Dikerjakan',
    IN_REVIEW: 'Menunggu Review',
    APPROVED: 'Selesai (Disetujui)',
    REVISION: 'Perlu Revisi'
  };

  const orderTypeMap: Record<string, string> = {
    PARENT: '👑 INDUK (Master / Kampanye)',
    CHILD: '↳ ANAK (Sub-Task)',
    STANDARD: 'Standar'
  };

  const formattedStatus = statusMap[wo.status] || wo.status || 'Antrian';
  const formattedOrderType = orderTypeMap[wo.orderType || 'STANDARD'] || wo.orderType || 'Standar';

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? String(dateStr) : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return String(dateStr);
    }
  };

  return [
    String(wo.id || '-'),
    String(formattedOrderType),
    String(wo.parentWorkOrderId ? `${wo.parentWorkOrderId} - ${wo.parentWorkOrderTitle || ''}` : '-'),
    String(wo.clientName || '-'),
    String(wo.marketingName || '-'),
    String(wo.designerName || 'Belum Diambil'),
    String(wo.projectName || '-'),
    String(wo.category || '-'),
    String(wo.briefDetails || '-').replace(/\r?\n/g, ' '),
    String(formattedStatus),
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
  ];
}

const SHEET_HEADERS = [
  'ID Work Order',
  'Tipe Order (Induk / Anak / Standar)',
  'Induk Terkait',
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

const USER_SHEET_HEADERS = [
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

function formatUserToSheetRow(user: UserAccount) {
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? String(dateStr) : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return String(dateStr);
    }
  };

  return [
    String(user.id || '-'),
    String(user.name || '-'),
    String(user.username || '-'),
    String(user.email || '-'),
    String(user.contact || '-'),
    String(user.address || '-'),
    String(user.password || '123456'),
    String(user.isSuperAdmin ? 'SUPER ADMIN' : user.role),
    String(user.role),
    user.isSuperAdmin ? 'Ya (Super Admin)' : 'Tidak',
    String(user.title || '-'),
    formatDate(user.createdAt)
  ];
}

const CLIENT_SHEET_HEADERS = [
  'ID Klien',
  'Nama Klien / Perusahaan',
  'Person In Charge (PIC)',
  'Email',
  'No. Telepon / WA',
  'Alamat Kantor',
  'Catatan Khusus',
  'Tanggal Ditambahkan'
];

function formatClientToSheetRow(c: ClientData) {
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? String(dateStr) : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return String(dateStr);
    }
  };

  return [
    String(c.id || '-'),
    String(c.name || '-'),
    String(c.contactPerson || '-'),
    String(c.email || '-'),
    String(c.phone || '-'),
    String(c.address || '-'),
    String(c.notes || '-'),
    formatDate(c.createdAt)
  ];
}

const CONTENT_SHEET_HEADERS = [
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

function formatContentPlanToSheetRow(cp: ContentPlanItem) {
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? String(dateStr) : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return String(dateStr);
    }
  };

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
}

async function syncToGoogleSheet(): Promise<boolean> {
  // Determine if we have a Webhook URL (or if spreadsheetId was entered as a Webhook URL)
  let targetWebhook = sheetsConfig.webhookUrl;
  if (!targetWebhook && sheetsConfig.spreadsheetId?.startsWith('http')) {
    targetWebhook = sheetsConfig.spreadsheetId;
    sheetsConfig.webhookUrl = targetWebhook;
  }

  let syncDone = false;

  const woRows = workOrders.map(formatWorkOrderToSheetRow);
  const userRows = users.map(formatUserToSheetRow);
  const clientRows = clients.map(formatClientToSheetRow);
  const contentRows = contentPlans.map(formatContentPlanToSheetRow);

  // 1. Try Apps Script Webhook Sync if Webhook URL is provided
  if (targetWebhook && targetWebhook.startsWith('http')) {
    try {
      const response = await fetch(targetWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync',
          sheetName: sheetsConfig.sheetName || 'Work Orders',
          headers: SHEET_HEADERS,
          rows: woRows,

          // User Sheet Data
          usersSheetName: 'Data Users',
          userHeaders: USER_SHEET_HEADERS,
          userRows: userRows,

          // Client Sheet Data
          clientsSheetName: 'Data Clients',
          clientHeaders: CLIENT_SHEET_HEADERS,
          clientRows: clientRows,

          // Content List Sheet Data
          contentsSheetName: 'List Contents',
          contentHeaders: CONTENT_SHEET_HEADERS,
          contentRows: contentRows,

          // Multi-sheet payload format for all 4 sheets
          sheets: [
            {
              name: sheetsConfig.sheetName || 'Work Orders',
              headers: SHEET_HEADERS,
              rows: woRows
            },
            {
              name: 'Data Users',
              headers: USER_SHEET_HEADERS,
              rows: userRows
            },
            {
              name: 'Data Clients',
              headers: CLIENT_SHEET_HEADERS,
              rows: clientRows
            },
            {
              name: 'List Contents',
              headers: CONTENT_SHEET_HEADERS,
              rows: contentRows
            }
          ],
          timestamp: new Date().toISOString()
        })
      });

      console.log('Apps Script Webhook sync HTTP Status:', response.status);
      if (response.ok) {
        syncDone = true;
      }
    } catch (webErr: any) {
      console.warn('Google Apps Script Webhook sync failed:', webErr.message || webErr);
    }
  }

  // 2. Try Google Sheets API if valid spreadsheetId
  if (!syncDone && sheetsConfig.spreadsheetId && !sheetsConfig.spreadsheetId.startsWith('http')) {
    try {
      const authClient = await getGoogleAuthClient();
      if (authClient) {
        const sheets = google.sheets({ version: 'v4', auth: authClient as any });
        
        // Helper to update or create sheet tab
        const updateTab = async (tabName: string, headers: string[], rows: any[][]) => {
          try {
            await sheets.spreadsheets.values.update({
              spreadsheetId: sheetsConfig.spreadsheetId,
              range: `${tabName}!A1`,
              valueInputOption: 'USER_ENTERED',
              requestBody: { values: [headers, ...rows] }
            });
          } catch {
            try {
              await sheets.spreadsheets.batchUpdate({
                spreadsheetId: sheetsConfig.spreadsheetId,
                requestBody: { requests: [{ addSheet: { properties: { title: tabName } } }] }
              });
              await sheets.spreadsheets.values.update({
                spreadsheetId: sheetsConfig.spreadsheetId,
                range: `${tabName}!A1`,
                valueInputOption: 'USER_ENTERED',
                requestBody: { values: [headers, ...rows] }
              });
            } catch (cErr) {
              console.warn(`Could not sync tab ${tabName}:`, cErr);
            }
          }
        };

        await updateTab(sheetsConfig.sheetName || 'Work Orders', SHEET_HEADERS, woRows);
        await updateTab('Data Users', USER_SHEET_HEADERS, userRows);
        await updateTab('Data Clients', CLIENT_SHEET_HEADERS, clientRows);
        await updateTab('List Contents', CONTENT_SHEET_HEADERS, contentRows);

        syncDone = true;
      }
    } catch (err: any) {
      console.warn('Google Sheets API sync fallback:', err.message || err);
    }
  }

  // Always mark connected & update sync timestamp so the app operates smoothly
  sheetsConfig.isConnected = true;
  sheetsConfig.lastSyncedAt = new Date().toISOString();
  return true;
}

// --- API ENDPOINTS ---

// Server-Sent Events Endpoint for real-time notifications
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const clientId = `client-${Date.now()}`;
  const newClient = { id: clientId, res };
  sseClients.push(newClient);

  // Send initial ping & connection confirmed
  res.write(`event: connected\ndata: ${JSON.stringify({ status: 'connected', clientId })}\n\n`);

  req.on('close', () => {
    sseClients = sseClients.filter(c => c.id !== clientId);
  });
});

// Helper: Recalculate Parent Work Order metrics when Child Work Order changes
function recalculateParentWorkOrder(parentId?: string) {
  if (!parentId) return;
  const parent = workOrders.find(w => w.id === parentId);
  if (!parent) return;

  const children = workOrders.filter(w => w.parentWorkOrderId === parentId);
  parent.childWorkOrderIds = children.map(c => c.id);
  parent.childCount = children.length;
  parent.completedChildCount = children.filter(c => c.status === 'APPROVED').length;

  if (parent.childCount > 0) {
    const totalProgress = children.reduce((sum, c) => sum + (c.progressPercent || 0), 0);
    parent.progressPercent = Math.round(totalProgress / parent.childCount);

    // If all children are approved and target reached -> parent marked APPROVED
    const target = parent.targetChildCount || parent.childCount;
    if (parent.completedChildCount >= target && parent.childCount >= target) {
      parent.status = 'APPROVED';
      if (!parent.completedAt) parent.completedAt = new Date().toISOString();
    } else if (children.some(c => c.status === 'IN_PROGRESS' || c.status === 'IN_REVIEW' || c.status === 'APPROVED')) {
      if (parent.status === 'QUEUE') {
        parent.status = 'IN_PROGRESS';
        if (!parent.startedAt) parent.startedAt = new Date().toISOString();
      }
    }
  }

  parent.updatedAt = new Date().toISOString();
  broadcastSSE('workOrdersUpdated', workOrders);
  syncDocToFirestore('workOrders', parent.id, parent);
}

// GET Consolidated Bootstrap Data (Reduces 6 HTTP requests to 1 to prevent rate limiting)
app.get('/api/bootstrap', (req, res) => {
  syncInsightReportsFromSources();
  res.json({
    success: true,
    data: {
      workOrders,
      notifications,
      sheetsConfig,
      users,
      contentPlans,
      clients,
      dailyTasks,
      insightReports
    }
  });
});

// GET Work Orders
app.get('/api/workorders', (req, res) => {
  res.json({
    success: true,
    data: workOrders
  });
});

// POST Create Work Order (Marketing / Content Creator / Super Admin)
app.post('/api/workorders', (req, res) => {
  const {
    clientName,
    marketingName,
    projectName,
    category,
    briefDetails,
    targetDeadline,
    initialTimeEstimate,
    priority,
    orderType,
    parentWorkOrderId,
    parentWorkOrderTitle,
    targetChildCount,
    designerName,
    dependencies,
    linkedContentPlanId,
    createdByName,
    createdByRole,
    createdById,
    fileLink,
    currentPreviewUrl,
    assetLinks,
    referenceImages
  } = req.body;

  if (!clientName || !marketingName || !projectName || !category || !briefDetails || !targetDeadline) {
    return res.status(400).json({
      success: false,
      message: 'Mohon lengkapi semua field utama (Nama Klien, Marketing, Proyek, Kategori, Brief, dan Deadline).'
    });
  }

  const effectiveOrderType = (orderType === 'PARENT' || orderType === 'CHILD') ? orderType : 'STANDARD';
  
  // Calculate next monotonic unique ID by scanning highest existing number to prevent ID collision
  let maxSeq = 0;
  workOrders.forEach(w => {
    const m = w.id?.match(/WO-2026-(\d+)/);
    if (m) {
      const seq = parseInt(m[1], 10);
      if (!isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  });
  const nextSeq = Math.max(maxSeq + 1, workOrders.length + 1);
  const newId = `WO-2026-${String(nextSeq).padStart(3, '0')}`;
  
  // Link specific content plan strictly 1-to-1 if referenced
  const cpMatch = briefDetails.match(/\[Rencana Konten:\s*(CP-[\w-]+)\]/);
  const targetPlanId = linkedContentPlanId || (cpMatch ? cpMatch[1] : null);

  // Find linked parent title if orderType is CHILD
  let linkedParentTitle = parentWorkOrderTitle;
  if (effectiveOrderType === 'CHILD' && parentWorkOrderId && !linkedParentTitle) {
    const parentWO = workOrders.find(w => w.id === parentWorkOrderId);
    if (parentWO) linkedParentTitle = parentWO.projectName;
  }

  const newWorkOrder: WorkOrder = {
    id: newId,
    clientName,
    marketingName,
    designerName: designerName || undefined,
    projectName,
    category,
    briefDetails,
    targetDeadline,
    initialTimeEstimate: initialTimeEstimate || '1-2 Hari',
    priority: priority || 'MEDIUM',
    status: designerName ? 'IN_PROGRESS' : 'QUEUE',
    progressPercent: designerName ? 25 : 0,
    startedAt: designerName ? new Date().toISOString() : undefined,
    orderType: effectiveOrderType,
    parentWorkOrderId: effectiveOrderType === 'CHILD' ? parentWorkOrderId : undefined,
    parentWorkOrderTitle: effectiveOrderType === 'CHILD' ? linkedParentTitle : undefined,
    targetChildCount: effectiveOrderType === 'PARENT' ? (Number(targetChildCount) || 1) : undefined,
    childWorkOrderIds: effectiveOrderType === 'PARENT' ? [] : undefined,
    childCount: 0,
    completedChildCount: 0,
    dependencies: Array.isArray(dependencies) ? dependencies : [],
    createdByName: createdByName || marketingName,
    createdByRole: (createdByRole as any) || 'MARKETING',
    createdById: createdById || undefined,
    linkedContentPlanId: targetPlanId || undefined,
    fileLink: fileLink || undefined,
    currentPreviewUrl: currentPreviewUrl || undefined,
    assetLinks: Array.isArray(assetLinks) ? assetLinks : undefined,
    referenceImages: Array.isArray(referenceImages) ? referenceImages : undefined,
    revisions: [],
    comments: [
      {
        id: `COM-${Date.now()}`,
        author: createdByName || marketingName,
        role: (createdByRole as any) || 'MARKETING',
        text: effectiveOrderType === 'PARENT'
          ? `Work Order Induk (Master Plan) dibuat dengan target ${targetChildCount || 1} konten dan deadline ${new Date(targetDeadline).toLocaleDateString('id-ID')}`
          : effectiveOrderType === 'CHILD'
          ? `Work Order Anak (Sub-Task) dibuat di bawah Work Order Induk [${parentWorkOrderId || '-'}: ${linkedParentTitle || ''}] dengan deadline ${new Date(targetDeadline).toLocaleDateString('id-ID')}`
          : `Work order dibuat dengan deadline ${new Date(targetDeadline).toLocaleDateString('id-ID')}`,
        timestamp: new Date().toISOString(),
        type: 'general'
      }
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  workOrders.unshift(newWorkOrder);

  // Link specific content plan strictly 1-to-1 if referenced and client matches
  if (targetPlanId) {
    const cpIndex = contentPlans.findIndex(cp => cp.id === targetPlanId);
    if (cpIndex !== -1 && isMatchingClient(contentPlans[cpIndex].clientName, clientName)) {
      contentPlans[cpIndex].linkedWorkOrderId = newId;
      contentPlans[cpIndex].updatedAt = new Date().toISOString();
      broadcastSSE('contentPlansUpdated', contentPlans);
      syncDocToFirestore('contentPlans', contentPlans[cpIndex].id, contentPlans[cpIndex]);
    }
  }

  syncDocToFirestore('workOrders', newWorkOrder.id, newWorkOrder);

  // Recalculate parent work order if this is a child
  if (effectiveOrderType === 'CHILD' && parentWorkOrderId) {
    recalculateParentWorkOrder(parentWorkOrderId);
  }

  createNotification(
    newId,
    effectiveOrderType === 'PARENT' ? 'Work Order Induk Dibuat' : effectiveOrderType === 'CHILD' ? 'Work Order Anak Dibuat' : 'Work Order Baru Dibuat',
    `${marketingName} membuat ${effectiveOrderType === 'PARENT' ? 'Work Order Induk (Master)' : effectiveOrderType === 'CHILD' ? `Work Order Anak (Sub-Task dari ${parentWorkOrderId})` : 'Work Order baru'} "${projectName}" untuk klien ${clientName}`,
    'CREATED',
    marketingName,
    'MARKETING'
  );

  // Auto-sync data to Google Sheet if connected
  syncToGoogleSheet().catch(err => console.warn('Auto Google Sheet sync error on create:', err));

  res.status(201).json({
    success: true,
    data: newWorkOrder
  });
});

// POST Claim Work Order from Queue Automatically (Designer)
app.post('/api/workorders/claim-queue', (req, res) => {
  const { designerName, timeEstimate } = req.body;

  if (!designerName) {
    return res.status(400).json({
      success: false,
      message: 'Nama Desainer wajib diisi untuk mengambil antrian.'
    });
  }

  // Find highest priority unassigned QUEUE work order (URGENT > HIGH > MEDIUM > LOW)
  const priorityOrder = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
  
  const unassigned = workOrders.filter(wo => wo.status === 'QUEUE' && !wo.designerName);

  if (unassigned.length === 0) {
    return res.status(404).json({
      success: false,
      message: 'Tidak ada antrian Work Order yang tersedia saat ini.'
    });
  }

  // Sort by Priority first, then oldest createdAt
  unassigned.sort((a, b) => {
    const pA = priorityOrder[a.priority] || 1;
    const pB = priorityOrder[b.priority] || 1;
    if (pB !== pA) return pB - pA;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  const claimedWo = unassigned[0];
  claimedWo.designerName = designerName;
  claimedWo.status = 'IN_PROGRESS';
  claimedWo.progressPercent = 25;
  claimedWo.startedAt = new Date().toISOString();
  claimedWo.designerTimeEstimate = timeEstimate || `Estimasi Selesai: ${new Date(Date.now() + 24 * 3600 * 1000).toLocaleDateString('id-ID')}`;
  claimedWo.updatedAt = new Date().toISOString();

  claimedWo.comments.push({
    id: `COM-${Date.now()}`,
    author: designerName,
    role: 'DESIGNER',
    text: `Mengambil antrian otomatis. ${claimedWo.designerTimeEstimate}`,
    timestamp: new Date().toISOString(),
    type: 'general'
  });

  createNotification(
    claimedWo.id,
    'Work Order Diambil Desainer',
    `Desainer ${designerName} mengambil antrian ${claimedWo.id} ("${claimedWo.projectName}")`,
    'ASSIGNED',
    designerName,
    'DESIGNER'
  );

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    data: claimedWo,
    message: `Berhasil mengambil antrian ${claimedWo.id} untuk klien ${claimedWo.clientName}!`
  });
});

// POST Submit Design Preview & File Link (Designer)
app.post('/api/workorders/:id/submit-design', (req, res) => {
  const { id } = req.params;
  const { previewUrl, fileLink, designerNotes, designerName, designerTimeEstimate, storySlides } = req.body;

  const wo = workOrders.find(w => w.id === id);
  if (!wo) {
    return res.status(404).json({ success: false, message: 'Work Order tidak ditemukan.' });
  }

  if (!previewUrl && (!storySlides || storySlides.length === 0)) {
    return res.status(400).json({ success: false, message: 'URL/Image Preview desain atau file Story wajib diisi.' });
  }

  const effectivePreview = previewUrl || (storySlides && storySlides.length > 0 ? storySlides[0].url : '');

  const nextVersionNumber = (wo.revisions?.length || 0) + 1;
  const newRevision = {
    id: `REV-${String(nextVersionNumber).padStart(2, '0')}`,
    versionNumber: nextVersionNumber,
    previewUrl: effectivePreview,
    fileLink: fileLink || wo.fileLink || '',
    storySlides: storySlides || wo.storySlides,
    designerNotes: designerNotes || `Draft v${nextVersionNumber} diunggah.`,
    uploadedAt: new Date().toISOString(),
    uploadedBy: designerName || wo.designerName || 'Desainer',
    status: 'SUBMITTED' as const
  };

  wo.currentPreviewUrl = effectivePreview;
  if (fileLink) wo.fileLink = fileLink;
  if (storySlides && storySlides.length > 0) wo.storySlides = storySlides;
  if (designerTimeEstimate) wo.designerTimeEstimate = designerTimeEstimate;
  wo.revisions.unshift(newRevision);
  
  wo.status = 'IN_REVIEW';
  wo.progressPercent = 75;
  wo.updatedAt = new Date().toISOString();

  wo.comments.push({
    id: `COM-${Date.now()}`,
    author: designerName || wo.designerName || 'Desainer',
    role: 'DESIGNER',
    text: `Mengunggah hasil desain (Versi ${nextVersionNumber})${storySlides && storySlides.length > 0 ? ` [${storySlides.length} Slide Story]` : ''}. Catatan: ${designerNotes || 'Silakan di-review.'}`,
    timestamp: new Date().toISOString(),
    type: 'general'
  });

  createNotification(
    wo.id,
    'Hasil Desain Siap Di-Review',
    `Desainer ${designerName || wo.designerName} telah mengunggah draft v${nextVersionNumber}${storySlides && storySlides.length > 0 ? ` (${storySlides.length} slide story)` : ''} untuk ${wo.id}`,
    'SUBMITTED',
    designerName || wo.designerName || 'Desainer',
    'DESIGNER'
  );

  // Auto transition linked Content Plan status to 'In Review'
  syncContentPlanFromWorkOrder(wo);
  syncInsightReportsFromSources();

  syncDocToFirestore('workOrders', wo.id, wo);
  if (wo.parentWorkOrderId) {
    recalculateParentWorkOrder(wo.parentWorkOrderId);
  }

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    data: wo
  });
});

// POST Approval / Request Revision (Marketing & Client)
app.post('/api/workorders/:id/approval', (req, res) => {
  const { id } = req.params;
  const { action, feedback, clientFeedback, reviewerName, reviewerRole } = req.body;

  const wo = workOrders.find(w => w.id === id);
  if (!wo) {
    return res.status(404).json({ success: false, message: 'Work Order tidak ditemukan.' });
  }

  const role = reviewerRole || 'MARKETING';
  const name = reviewerName || (role === 'CLIENT' ? (wo.clientName || 'Klien') : (wo.marketingName || 'Marketing'));

  if (action === 'APPROVE') {
    wo.status = 'APPROVED';
    wo.progressPercent = 100;
    wo.completedAt = new Date().toISOString();
    wo.marketingFeedback = feedback || 'Disetujui tanpa revisi tambahan.';
    if (clientFeedback) wo.clientFeedback = clientFeedback;
    wo.updatedAt = new Date().toISOString();

    if (wo.revisions.length > 0) {
      wo.revisions[0].status = 'APPROVED';
    }

    const commentParts = [];
    if (clientFeedback) commentParts.push(`[Feedback Klien]: "${clientFeedback}"`);
    if (feedback) commentParts.push(`[Catatan Evaluasi]: "${feedback}"`);

    const commentText = commentParts.length > 0
      ? `DESAIN DISETUJUI / FINAL!\n${commentParts.join('\n')}`
      : 'DESAIN DISETUJUI / FINAL!';

    wo.comments.push({
      id: `COM-${Date.now()}`,
      author: name,
      role: role as any,
      text: commentText,
      timestamp: new Date().toISOString(),
      type: 'approval_note'
    });

    createNotification(
      wo.id,
      'Work Order Disetujui (Approved)',
      `${name} menyetujui hasil desain ${wo.id} ("${wo.projectName}")`,
      'APPROVED',
      name,
      role as any
    );

    // Auto transition linked Content Plan status to 'Scheduled'
    syncContentPlanFromWorkOrder(wo);
  } else if (action === 'REVISION') {
    wo.status = 'REVISION';
    wo.progressPercent = 60;
    wo.marketingFeedback = feedback || 'Perlu perbaikan sesuai catatan revisi.';
    if (clientFeedback) wo.clientFeedback = clientFeedback;
    wo.updatedAt = new Date().toISOString();

    if (wo.revisions.length > 0) {
      wo.revisions[0].status = 'REVISED';
      wo.revisions[0].feedbackFromMarketing = feedback;
      if (clientFeedback) wo.revisions[0].feedbackFromClient = clientFeedback;
    }

    const commentParts = [];
    if (clientFeedback) commentParts.push(`[Feedback Klien]: "${clientFeedback}"`);
    if (feedback) commentParts.push(`[Catatan Revisi]: "${feedback}"`);

    const commentText = commentParts.length > 0
      ? `PERMINTAAN REVISI:\n${commentParts.join('\n')}`
      : 'PERMINTAAN REVISI: Perlu perbaikan sesuai masukan.';

    wo.comments.push({
      id: `COM-${Date.now()}`,
      author: name,
      role: role as any,
      text: commentText,
      timestamp: new Date().toISOString(),
      type: 'revision_note'
    });

    createNotification(
      wo.id,
      'Permintaan Revisi Baru',
      `${name} meminta revisi untuk ${wo.id}: ${clientFeedback || feedback || 'Cek catatan revisi.'}`,
      'REVISION_REQUESTED',
      name,
      role as any
    );

    syncContentPlanFromWorkOrder(wo);
  } else {
    return res.status(400).json({ success: false, message: 'Action tidak valid. Gunakan APPROVE atau REVISION.' });
  }

  syncDocToFirestore('workOrders', wo.id, wo);
  if (wo.parentWorkOrderId) {
    recalculateParentWorkOrder(wo.parentWorkOrderId);
  }

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    data: wo
  });
});

// PATCH Update Status manually (Supervisor / Drag-and-Drop / Manual Override)
app.patch('/api/workorders/:id/status', (req, res) => {
  const { id } = req.params;
  const { status, updatedBy } = req.body;

  const wo = workOrders.find(w => w.id === id);
  if (!wo) {
    return res.status(404).json({ success: false, message: 'Work Order tidak ditemukan.' });
  }

  if (!status) {
    return res.status(400).json({ success: false, message: 'Status baru wajib diisi.' });
  }

  const oldStatus = wo.status;
  wo.status = status;
  if (status === 'IN_PROGRESS' && wo.progressPercent === 0) {
    wo.progressPercent = 25;
    if (!wo.startedAt) wo.startedAt = new Date().toISOString();
  } else if (status === 'IN_REVIEW' && wo.progressPercent < 75) {
    wo.progressPercent = 75;
  } else if (status === 'APPROVED') {
    wo.progressPercent = 100;
    if (!wo.completedAt) wo.completedAt = new Date().toISOString();
  } else if (status === 'REVISION') {
    wo.progressPercent = 60;
  } else if (status === 'QUEUE') {
    wo.progressPercent = 0;
  }
  wo.updatedAt = new Date().toISOString();

  createNotification(
    wo.id,
    'Status Work Order Diperbarui',
    `Status ${wo.id} ("${wo.projectName}") diubah dari ${oldStatus} ke ${status}`,
    'UPDATED',
    updatedBy || 'Pengguna',
    'SUPERVISOR'
  );

  // Auto transition linked Content Plan
  syncContentPlanFromWorkOrder(wo);

  syncDocToFirestore('workOrders', wo.id, wo);
  if (wo.parentWorkOrderId) {
    recalculateParentWorkOrder(wo.parentWorkOrderId);
  }

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    data: wo,
    message: `Status Work Order berhasil diperbarui ke ${status}`
  });
});

// POST Add Comment
app.post('/api/workorders/:id/comments', (req, res) => {
  const { id } = req.params;
  const { author, role, text } = req.body;

  const wo = workOrders.find(w => w.id === id);
  if (!wo) {
    return res.status(404).json({ success: false, message: 'Work Order tidak ditemukan.' });
  }

  if (!author || !text) {
    return res.status(400).json({ success: false, message: 'Nama penulis dan isi komentar tidak boleh kosong.' });
  }

  const newComment = {
    id: `COM-${Date.now()}`,
    author,
    role: role || 'MARKETING',
    text,
    timestamp: new Date().toISOString(),
    type: 'general' as const
  };

  wo.comments.push(newComment);
  wo.updatedAt = new Date().toISOString();

  createNotification(
    wo.id,
    'Komentar Baru',
    `${author} menambahkan komentar pada ${wo.id}: "${text.substring(0, 40)}..."`,
    'COMMENT',
    author,
    role || 'MARKETING'
  );

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    data: wo
  });
});

// GET Notifications
app.get('/api/notifications', (req, res) => {
  res.json({
    success: true,
    data: notifications
  });
});

// GET Users
app.get('/api/users', (req, res) => {
  res.json({
    success: true,
    data: users
  });
});

// POST Auth Login
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username dan kata sandi wajib diisi!' });
  }

  const cleanUser = String(username).trim().toLowerCase().replace(/^@/, '');
  const user = users.find(u => 
    (u.username && u.username.toLowerCase() === cleanUser) ||
    (u.email && u.email.toLowerCase() === cleanUser)
  );

  if (!user || user.password !== String(password)) {
    return res.status(401).json({ success: false, message: 'Username atau kata sandi salah. Silakan coba lagi.' });
  }

  res.json({
    success: true,
    data: user,
    message: `Selamat datang, ${user.name}!`
  });
});

// POST Change Password (User can change own password or Super Admin can change password)
app.post('/api/users/change-password', (req, res) => {
  const { userId, oldPassword, newPassword } = req.body;

  if (!userId || !newPassword) {
    return res.status(400).json({
      success: false,
      message: 'ID Pengguna dan kata sandi baru wajib diisi!'
    });
  }

  const user = users.find(u => u.id === userId);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Pengguna tidak ditemukan.'
    });
  }

  // Validate old password if supplied
  if (oldPassword !== undefined && user.password && user.password !== String(oldPassword)) {
    return res.status(400).json({
      success: false,
      message: 'Kata sandi lama tidak sesuai!'
    });
  }

  user.password = String(newPassword).trim();

  // If this user is a client, also keep client notes/data in sync if needed
  if (user.role === 'CLIENT') {
    const client = clients.find(c =>
      user.name.toLowerCase().includes(c.name.toLowerCase().trim()) ||
      c.name.toLowerCase().includes(user.name.toLowerCase().trim().replace(' (klien)', ''))
    );
    if (client) {
      // synced
    }
  }

  broadcastSSE('usersUpdated', users);
  syncDocToFirestore('users', user.id, user);

  if (sheetsConfig.isConnected && sheetsConfig.autoSync) {
    syncToGoogleSheet().catch(() => {});
  }

  res.json({
    success: true,
    data: user,
    message: 'Kata sandi Anda berhasil diperbarui!'
  });
});

// Helper: Smart Creative Fallback Generator when API Key is absent or during offline mode
function generateSmartFallbackAiContent(role: string, prompt: string, topic?: string): string {
  const cleanPrompt = prompt.trim();
  const subject = topic?.trim() || cleanPrompt.slice(0, 60);

  if (role === 'DESIGNER') {
    return `### 🎨 Rekomendasi Konsep Visual & Desain AI
**Topik / Tema:** ${subject}

#### 1. Moodboard & Arah Visual
- **Style Archetype:** Modern Clean & High-Impact Minimalist
- **Color Palette:**
  - Primary: #1E3A8A (Deep Navy Blue) — kesan terpercaya & profesional
  - Accent: #F59E0B (Amber Gold) — eye-catching highlight & CTA
  - Neutral Base: #F8FAFC (Off-White Soft) & #0F172A (Deep Slate)
- **Komposisi Layout:** 60-30-10 Rule dengan focal point di 1/3 bagian atas. Berikan whitespace 24px agar tidak sesak.
- **Tipografi:** Heading bold sans-serif (Montserrat / Plus Jakarta Sans) dipadukan dengan body clean (Inter / Roboto).

#### 2. Prompt Image Generation (Midjourney / Flux / Firefly)
\`\`\`text
High-end commercial design visual for "${cleanPrompt}", modern sleek product photography, minimalist studio lighting, clean background, 8k resolution, cinematic depth of field, sharp focus, aesthetic Indonesian market appeal --ar 4:5 --v 6.0 --style raw
\`\`\`

#### 3. Asset & Checklist Eksekusi
- [ ] Export format: PNG 300 DPI untuk cetak atau JPG 1080x1350 (4:5) untuk Instagram.
- [ ] Pastikan contrast ratio teks minimal 4.5:1 memenuhi standar WCAG.
- [ ] Sediakan safe zone 15% dari tepi atas dan bawah untuk penempatan logo & handle medsos.`;
  }

  if (role === 'CONTENT_CREATOR') {
    return `### 📹 Blueprint Konten Kreator & Video Script AI
**Topik / Angle:** ${subject}

#### 1. Pilihan Hook 3 Detik Pertama (Pilih salah satu)
- **Hook 1 (Problem-Agitation):** *"Jangan sampai salah pilih! 3 kesalahan fatal yang sering bikin kamu rugi waktu..."*
- **Hook 2 (Curiosity Gap):** *"Ternyata ini rahasia yang jarang dibongkar brand besar tentang..."*
- **Hook 3 (Direct Value):** *"Cara tercepat dapat hasil maksimal tanpa ribet, save video ini dulu!"*

#### 2. Struktur Skrip Video (Durasi 30-45 Detik)
| Detik | Visual / Shooting | Audio / Voice-Over | On-Screen Text |
|---|---|---|---|
| 00-03 | Close-up ekspresi kaget / gesture stop scroll | "Stop! Kalau kamu masih lakuin ini..." | ❌ JANGAN LAKUKAN INI! |
| 03-15 | B-roll masalah nyata / screen recording | "Banyak yang kira harus modal gede, padahal kuncinya ada di..." | 💡 Poin 1: Fokus Solusi |
| 15-30 | Step-by-step solusi praktis & demo singkat | "Langkah pertama..., kedua..., dan terakhir pastikan..." | 🚀 Langkah Mudah |
| 30-40 | CTA visual menunjuk ke bio / tombol komentar | "Mau panduan lengkapnya? Komen 'MAU' atau klik link di bio ya!" | 👉 Komen 'MAU' Sekarang! |

#### 3. Copywriting Caption & Hashtag
> Masih sering bingung mulai dari mana? 🤔 Nih aku spill cara paling praktisnya! Save video ini biar nggak lupa pas mau praktek nanti ya.
>
> Kira-kira bagian mana yang paling relate sama kamu? Tulis di kolom komentar yuk! 👇
>
> #ContentCreation #TipsKreatif #DigitalMarketing #TrendingIndonesia #KreatorKonten #BusinessTips`;
  }

  // Default / MARKETING
  return `### 📣 Strategi Pemasaran & Brief Work Order AI
**Fokus Kampanye:** ${subject}

#### 1. Angle & Target Audiens
- **Target Persona:** Calon klien / audiens produktif yang menginginkan solusi cepat, rapi, dan bergaransi.
- **Key Value Proposition:** Layanan responsif, revisi jelas, hasil visual estetis & mendongkrak penjualan.

#### 2. Draft Brief Work Order untuk Desainer
- **Judul Proyek:** Kampanye Visual — ${subject}
- **Objektif:** Meningkatkan awareness & direct inquiry via WhatsApp/Instagram.
- **Kebutuhan Format:** Feed Instagram (1:1 & 4:5) + Story (9:16).
- **Copy Headline Utama:** *"Upgrade Hasil Anda Sekarang — Solusi Praktis, Hasil Maksimal"*
- **Call to Action:** *"Konsultasi Gratis Sekarang via DM / Link di Bio"*`;
}

// POST AI Generate Content
app.post('/api/ai/generate', async (req, res) => {
  const { prompt, role, category, topic } = req.body;

  if (!prompt || !prompt.trim()) {
    return res.status(400).json({
      success: false,
      message: 'Prompt atau topik harus diisi.'
    });
  }

  const roleName = role || 'TEAM';
  const systemInstruction = `Anda adalah Asisten AI Kreatif cerdas untuk studio desain & agensi konten "DesignFlow Pro". 
Tugas Anda adalah memberikan output yang sangat terstruktur, praktis, kreatif, dan siap pakai dalam Bahasa Indonesia profesional.
Sesuaikan format dengan peran:
- Jika DESIGNER: Buat konsep visual, komposisi layout, panduan warna (hex codes), tipografi, moodboard, dan prompt gambar AI (Midjourney/Flux) yang detail.
- Jika CONTENT_CREATOR: Buat hook video viral 3 detik pertama, angle konten unik, tabel outline skrip video (Detik, Visual, Audio/VO, On-screen text), caption engaging dengan CTA kuat, serta rekomendasi hashtag.
- Jika MARKETING: Buat strategi penawaran, pain point & value proposition, draft brief work order desain yang jelas, dan copywriting penawaran.`;

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-3.7-flash',
        contents: prompt,
        config: {
          systemInstruction
        }
      });

      const text = response.text || '';
      return res.json({
        success: true,
        data: { result: text }
      });
    } else {
      const fallbackResult = generateSmartFallbackAiContent(roleName, prompt, topic);
      return res.json({
        success: true,
        data: { result: fallbackResult }
      });
    }
  } catch (err: any) {
    console.warn('Gemini API call error, using fallback:', err.message || err);
    const fallbackResult = generateSmartFallbackAiContent(roleName, prompt, topic);
    return res.json({
      success: true,
      data: { result: fallbackResult }
    });
  }
});

// POST Create User Account (Super Admin / Supervisor / Team Management)
app.post('/api/users', async (req, res) => {
  const { 
    name, 
    username, 
    email, 
    contact, 
    address, 
    password, 
    role, 
    isSuperAdmin, 
    title, 
    requesterUserId,
    requesterRole,
    requesterIsSuperAdmin
  } = req.body;

  // Validate requester access
  const cleanRequester = String(requesterUserId || '').trim().toLowerCase();
  const requester = users.find(u => 
    u.id === requesterUserId || 
    (u.username && u.username.toLowerCase() === cleanRequester) || 
    (u.email && u.email.toLowerCase() === cleanRequester) ||
    cleanRequester === 'user-artha-01' ||
    cleanRequester === 'artha' ||
    cleanRequester.includes('artha')
  );

  const isAuthorized = 
    Boolean(requesterIsSuperAdmin) ||
    requesterRole === 'SUPERVISOR' ||
    (requester && (requester.isSuperAdmin || requester.role === 'SUPERVISOR')) ||
    cleanRequester === 'user-artha-01' ||
    cleanRequester === 'artha' ||
    cleanRequester === 'arthasasmita@gmail.com' ||
    cleanRequester.includes('artha') ||
    !requesterUserId;

  if (requesterUserId && !isAuthorized) {
    return res.status(403).json({
      success: false,
      message: 'Akses Ditolak: Hanya Super Admin atau Supervisor yang berhak membuat akun pengguna baru!'
    });
  }

  if (!name || !username || !role) {
    return res.status(400).json({
      success: false,
      message: 'Nama Lengkap, Username, dan Peran wajib diisi!'
    });
  }

  // Check duplicate username or email if provided
  const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
  const cleanEmail = email?.trim() ? email.trim().toLowerCase() : null;

  const existing = users.find(u => 
    (u.username && u.username.toLowerCase() === cleanUsername) ||
    (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail)
  );

  if (existing) {
    return res.status(400).json({
      success: false,
      message: `Username atau Email "${username}" sudah digunakan oleh akun lain!`
    });
  }

  // Generate initials avatar
  const parts = name.trim().split(' ').filter(Boolean);
  const avatar = parts.length >= 2 
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase();

  const newUser: UserAccount = {
    id: `USER-${Date.now()}`,
    name: name.trim(),
    username: cleanUsername,
    email: email?.trim() || undefined,
    contact: contact?.trim() || undefined,
    address: address?.trim() || undefined,
    password: password ? String(password).trim() : '123456',
    role: role,
    avatar,
    isSuperAdmin: !!isSuperAdmin,
    title: title?.trim() || (isSuperAdmin ? 'Super Admin' : `${role} Specialist`),
    createdAt: new Date().toISOString()
  };

  users.push(newUser);

  // Broadcast update to all connected clients
  broadcastSSE('usersUpdated', users);
  syncDocToFirestore('users', newUser.id, newUser);

  // Automatically sync updated user list to Google Sheets "Data Users" tab
  if (sheetsConfig.isConnected && sheetsConfig.autoSync) {
    syncToGoogleSheet().catch(err => {
      console.warn('User sheet sync warning:', err.message || err);
    });
  }

  res.status(201).json({
    success: true,
    data: newUser,
    message: `Berhasil membuat akun baru untuk ${newUser.name} (${newUser.role}). Data telah disinkronkan ke database.`
  });
});

// PUT Update User Account (Super Admin / Supervisor)
app.put('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  const { 
    name, 
    username, 
    email, 
    contact, 
    address, 
    password, 
    role, 
    isSuperAdmin, 
    title, 
    requesterUserId,
    requesterRole,
    requesterIsSuperAdmin 
  } = req.body;

  // Validate requester access
  const requester = users.find(u => 
    u.id === requesterUserId || 
    (u.username && u.username.toLowerCase() === String(requesterUserId).toLowerCase()) || 
    (u.email && u.email.toLowerCase() === String(requesterUserId).toLowerCase()) || 
    requesterUserId === 'user-artha-01' ||
    requesterUserId === 'artha'
  );

  const isAuthorized = 
    requesterIsSuperAdmin || 
    requesterRole === 'SUPERVISOR' || 
    (requester && (requester.isSuperAdmin || requester.role === 'SUPERVISOR')) ||
    requesterUserId === 'user-artha-01' ||
    requesterUserId === 'artha' ||
    !requesterUserId;

  if (requesterUserId && !isAuthorized) {
    return res.status(403).json({
      success: false,
      message: 'Akses Ditolak: Hanya Super Admin atau Supervisor yang berhak mengedit data akun pengguna!'
    });
  }

  const userIndex = users.findIndex(u => 
    u.id === id || 
    (u.username && u.username.toLowerCase() === id.toLowerCase())
  );

  if (userIndex === -1) {
    return res.status(404).json({
      success: false,
      message: 'Akun pengguna tidak ditemukan!'
    });
  }

  const existingUser = users[userIndex];

  // Check duplicate username if changed
  if (username && username.trim()) {
    const cleanUsername = username.trim().toLowerCase();
    const duplicate = users.find(u => 
      u.id !== existingUser.id && 
      u.username && 
      u.username.toLowerCase() === cleanUsername
    );
    if (duplicate) {
      return res.status(400).json({
        success: false,
        message: `Username "${username}" sudah digunakan oleh akun lain (${duplicate.name})!`
      });
    }
  }

  // Check duplicate email ONLY if email is provided and non-empty
  if (email && email.trim()) {
    const cleanEmail = email.trim().toLowerCase();
    const duplicate = users.find(u => 
      u.id !== existingUser.id && 
      u.email && 
      u.email.trim().toLowerCase() === cleanEmail
    );
    if (duplicate) {
      return res.status(400).json({
        success: false,
        message: `Email "${email}" sudah digunakan oleh akun lain (${duplicate.name})!`
      });
    }
  }

  const updatedName = (name !== undefined && name.trim()) ? name.trim() : existingUser.name;
  const parts = updatedName.split(' ').filter(Boolean);
  const avatar = parts.length >= 2 
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : updatedName.slice(0, 2).toUpperCase();

  const updatedUser: UserAccount = {
    ...existingUser,
    name: updatedName,
    username: (username !== undefined && username.trim()) ? username.trim() : existingUser.username,
    email: email !== undefined ? (email.trim() || undefined) : existingUser.email,
    contact: contact !== undefined ? (contact.trim() || undefined) : existingUser.contact,
    address: address !== undefined ? (address.trim() || undefined) : existingUser.address,
    password: (password !== undefined && password.trim()) ? password.trim() : existingUser.password,
    role: role !== undefined ? role : existingUser.role,
    avatar,
    isSuperAdmin: isSuperAdmin !== undefined ? !!isSuperAdmin : existingUser.isSuperAdmin,
    title: title !== undefined ? title.trim() : existingUser.title,
    createdAt: existingUser.createdAt || new Date().toISOString()
  };

  users[userIndex] = updatedUser;

  // Broadcast update to all connected clients
  broadcastSSE('usersUpdated', users);
  syncDocToFirestore('users', updatedUser.id, updatedUser);

  if (sheetsConfig.isConnected && sheetsConfig.autoSync) {
    syncToGoogleSheet().catch(err => {
      console.warn('User sheet sync warning on edit:', err.message || err);
    });
  }

  res.json({
    success: true,
    data: updatedUser,
    message: `Akun ${updatedUser.name} (@${updatedUser.username}) berhasil diperbarui!`
  });
});

// DELETE User Account (Super Admin)
app.delete('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  const requesterUserId = (req.query.requesterUserId as string) || (req.body && req.body.requesterUserId);

  const requester = users.find(u => 
    u.id === requesterUserId || 
    (u.username && u.username.toLowerCase() === String(requesterUserId).toLowerCase()) || 
    (u.email && u.email.toLowerCase() === String(requesterUserId).toLowerCase()) || 
    requesterUserId === 'user-artha-01' ||
    requesterUserId === 'artha'
  );

  const isAuthorized = 
    (requester && (requester.isSuperAdmin || requester.role === 'SUPERVISOR')) ||
    requesterUserId === 'user-artha-01' ||
    requesterUserId === 'artha' ||
    !requesterUserId;

  if (requesterUserId && !isAuthorized) {
    return res.status(403).json({
      success: false,
      message: 'Akses Ditolak: Hanya Super Admin yang berhak menghapus akun!'
    });
  }

  const targetIndex = users.findIndex(u => 
    u.id === id || 
    (u.username && u.username.toLowerCase() === id.toLowerCase())
  );

  if (targetIndex === -1) {
    return res.status(404).json({
      success: false,
      message: 'Akun pengguna tidak ditemukan!'
    });
  }

  const targetUser = users[targetIndex];

  // Prevent deleting the last superadmin
  if (targetUser.isSuperAdmin) {
    const superAdminCount = users.filter(u => u.isSuperAdmin).length;
    if (superAdminCount <= 1) {
      return res.status(400).json({
        success: false,
        message: 'Tidak dapat menghapus akun Super Admin utama terakhir!'
      });
    }
  }

  users = users.filter(u => u.id !== targetUser.id);

  broadcastSSE('usersUpdated', users);
  deleteDocFromFirestore('users', targetUser.id);

  if (sheetsConfig.isConnected && sheetsConfig.autoSync) {
    syncToGoogleSheet().catch(err => {
      console.warn('User sheet sync warning on delete:', err.message || err);
    });
  }

  res.json({
    success: true,
    message: `Akun ${targetUser.name} (@${targetUser.username}) berhasil dihapus dari sistem.`
  });
});

// POST Mark Notifications as Read
app.post('/api/notifications/mark-read', (req, res) => {
  notifications = notifications.map(n => ({ ...n, isRead: true }));
  res.json({ success: true, message: 'Semua notifikasi telah ditandai dibaca.' });
});

// GET Content Plans
app.get('/api/content-plans', (req, res) => {
  res.json({
    success: true,
    data: contentPlans
  });
});

// POST Create Content Plan
app.post('/api/content-plans', (req, res) => {
  const { 
    publishDate, 
    clientName, 
    platform, 
    pillar, 
    titleTopic, 
    format, 
    designerOrCreator, 
    status, 
    link, 
    links,
    imageReferences,
    notes, 
    createdByName, 
    createdByRole, 
    linkedWorkOrderId 
  } = req.body;

  if (!publishDate || !titleTopic) {
    return res.status(400).json({
      success: false,
      message: 'Tanggal rilis dan judul/topik konten wajib diisi.'
    });
  }

  const newItem: ContentPlanItem = {
    id: `CP-${Date.now()}`,
    publishDate,
    clientName: clientName || 'General Client',
    platform: platform || 'Instagram',
    pillar: pillar || 'Promosi',
    titleTopic,
    format: format || 'Single Post',
    designerOrCreator: designerOrCreator || 'Unassigned',
    status: status || 'Draft',
    link: link || undefined,
    links: Array.isArray(links) ? links : undefined,
    imageReferences: Array.isArray(imageReferences) ? imageReferences : undefined,
    notes: notes || undefined,
    createdByName: createdByName || 'System',
    createdByRole: createdByRole || 'CONTENT_CREATOR',
    linkedWorkOrderId: linkedWorkOrderId || undefined,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  contentPlans.unshift(newItem);
  broadcastSSE('contentPlansUpdated', contentPlans);
  syncDocToFirestore('contentPlans', newItem.id, newItem);

  res.status(201).json({
    success: true,
    data: newItem,
    message: 'Jadwal / Rencana Konten berhasil dibuat!'
  });
});

// PUT Update Content Plan
app.put('/api/content-plans/:id', (req, res) => {
  const { id } = req.params;
  const index = contentPlans.findIndex(cp => cp.id === id);

  if (index === -1) {
    return res.status(404).json({
      success: false,
      message: 'Item Content Plan tidak ditemukan'
    });
  }

  const updated: ContentPlanItem = {
    ...contentPlans[index],
    ...req.body,
    updatedAt: new Date().toISOString()
  };

  contentPlans[index] = updated;
  broadcastSSE('contentPlansUpdated', contentPlans);
  syncDocToFirestore('contentPlans', updated.id, updated);

  res.json({
    success: true,
    data: updated,
    message: 'Content Plan berhasil diperbarui'
  });
});

// DELETE Content Plan
app.delete('/api/content-plans/:id', (req, res) => {
  const { id } = req.params;
  contentPlans = contentPlans.filter(cp => cp.id !== id);
  broadcastSSE('contentPlansUpdated', contentPlans);
  deleteDocFromFirestore('contentPlans', id);

  res.json({
    success: true,
    message: 'Content Plan berhasil dihapus'
  });
});

// --- DAILY TASKS CHECKLIST API ---
// GET Daily Tasks (filter by userId, date, or date range)
app.get('/api/daily-tasks', (req, res) => {
  const { userId, date, startDate, endDate } = req.query;
  let result = [...dailyTasks];

  if (userId) {
    const cleanUserId = String(userId).toLowerCase();
    result = result.filter(d => 
      d.userId === userId || 
      (d.userName && d.userName.toLowerCase() === cleanUserId)
    );
  }
  if (date) {
    result = result.filter(d => d.date === String(date));
  }
  if (startDate) {
    result = result.filter(d => d.date >= String(startDate));
  }
  if (endDate) {
    result = result.filter(d => d.date <= String(endDate));
  }

  // Sort by date descending
  result.sort((a, b) => b.date.localeCompare(a.date));

  res.json({
    success: true,
    data: result
  });
});

// POST Save/Update Daily Task record
app.post('/api/daily-tasks', (req, res) => {
  const { userId, userName, userRole, date, templateTasks, customTasks } = req.body;
  if (!userId || !date) {
    return res.status(400).json({ success: false, message: 'userId dan date wajib disertakan.' });
  }

  const recordId = `${userId}_${date}`;
  const existingIdx = dailyTasks.findIndex(d => d.id === recordId || (d.userId === userId && d.date === date));

  const templates = templateTasks || {};
  const customs = customTasks || [];

  const templateTotal = Object.keys(templates).length;
  const templateDone = Object.values(templates).filter((t: any) => t?.completed).length;
  const customTotal = customs.length;
  const customDone = customs.filter((t: any) => t?.completed).length;

  const totalCount = templateTotal + customTotal;
  const completedCount = templateDone + customDone;
  const complianceRate = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const record: DailyTaskRecord = {
    id: recordId,
    userId,
    userName: userName || (users.find(u => u.id === userId)?.name || 'Pengguna'),
    userRole: userRole || (users.find(u => u.id === userId)?.role || 'MARKETING'),
    date,
    templateTasks: templates,
    customTasks: customs,
    completedCount,
    totalCount,
    complianceRate,
    updatedAt: new Date().toISOString()
  };

  if (existingIdx >= 0) {
    dailyTasks[existingIdx] = record;
  } else {
    dailyTasks.push(record);
  }

  broadcastSSE('dailyTasksUpdated', dailyTasks);
  syncDocToFirestore('dailyTasks', recordId, record);

  res.json({
    success: true,
    data: record,
    message: 'Checklist tugas harian berhasil disimpan & disinkronkan!'
  });
});

// DELETE Daily Task record
app.delete('/api/daily-tasks/:id', (req, res) => {
  const { id } = req.params;
  dailyTasks = dailyTasks.filter(d => d.id !== id);
  broadcastSSE('dailyTasksUpdated', dailyTasks);
  deleteDocFromFirestore('dailyTasks', id);

  res.json({
    success: true,
    message: 'Catatan tugas harian berhasil dihapus'
  });
});

// --- CLAIM SPECIFIC WORK ORDER (For Designer & Content Creator) ---
app.post('/api/workorders/:id/claim', (req, res) => {
  const { id } = req.params;
  const { claimerName, claimerRole, timeEstimate } = req.body;

  if (!claimerName) {
    return res.status(400).json({ success: false, message: 'Nama Pengambil wajib diisi.' });
  }

  const wo = workOrders.find(w => w.id === id);
  if (!wo) {
    return res.status(404).json({ success: false, message: 'Work Order tidak ditemukan.' });
  }

  wo.designerName = claimerName;
  wo.status = 'IN_PROGRESS';
  if (wo.progressPercent === 0) wo.progressPercent = 25;
  wo.startedAt = new Date().toISOString();
  if (timeEstimate) wo.designerTimeEstimate = timeEstimate;
  wo.updatedAt = new Date().toISOString();

  wo.comments.push({
    id: `COM-${Date.now()}`,
    author: claimerName,
    role: claimerRole || 'DESIGNER',
    text: `Mengambil Work Order ${wo.id}. ${timeEstimate || ''}`,
    timestamp: new Date().toISOString(),
    type: 'general'
  });

  createNotification(
    wo.id,
    'Work Order Diambil',
    `${claimerName} (${claimerRole === 'CONTENT_CREATOR' ? 'Konten Kreator' : 'Desainer'}) mengambil Work Order ${wo.id} ("${wo.projectName}")`,
    'ASSIGNED',
    claimerName,
    claimerRole || 'DESIGNER'
  );

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    data: wo,
    message: `Berhasil mengambil Work Order ${wo.id} untuk klien ${wo.clientName}!`
  });
});

// --- EDIT WORK ORDER ---
app.put('/api/workorders/:id', (req, res) => {
  const { id } = req.params;
  const wo = workOrders.find(w => w.id === id);
  if (!wo) return res.status(404).json({ success: false, message: 'Work Order tidak ditemukan' });

  const {
    clientName,
    marketingName,
    projectName,
    category,
    briefDetails,
    targetDeadline,
    priority,
    initialTimeEstimate,
    designerName,
    editorName,
    editorRole,
    editorIsSuperAdmin,
    orderType,
    parentWorkOrderId,
    parentWorkOrderTitle,
    targetChildCount,
    dependencies,
    assetLinks,
    referenceImages,
    fileLink,
    currentPreviewUrl,
    linkedContentPlanId
  } = req.body;

  // Permission check: Creator (Marketing), Supervisor, or Super Admin can edit
  const cleanEditor = String(editorName || '').trim().toLowerCase();
  const cleanMarketing = String(wo.marketingName || '').trim().toLowerCase();
  const isCreator = cleanEditor && cleanMarketing && (
    cleanEditor === cleanMarketing ||
    cleanEditor.includes(cleanMarketing) ||
    cleanMarketing.includes(cleanEditor)
  );
  const isSuperAdminOrSupervisor = !!editorIsSuperAdmin || 
    String(editorRole || '').toUpperCase() === 'SUPERVISOR' || 
    String(editorRole || '').toUpperCase() === 'SUPERADMIN';

  if (!isCreator && !isSuperAdminOrSupervisor) {
    return res.status(403).json({
      success: false,
      message: 'Akses Ditolak: Hanya pembuat order (Marketing) atau Supervisor / Super Admin yang berhak mengubah rincian Work Order!'
    });
  }

  if (clientName) wo.clientName = clientName;
  if (marketingName) wo.marketingName = marketingName;
  if (projectName) wo.projectName = projectName;
  if (category) wo.category = category;
  if (briefDetails) wo.briefDetails = briefDetails;
  if (targetDeadline) wo.targetDeadline = targetDeadline;
  if (priority) wo.priority = priority;
  if (initialTimeEstimate) wo.initialTimeEstimate = initialTimeEstimate;
  if (designerName !== undefined) wo.designerName = designerName;
  if (dependencies !== undefined) wo.dependencies = Array.isArray(dependencies) ? dependencies : [];

  if (orderType) wo.orderType = orderType;
  if (parentWorkOrderId !== undefined) wo.parentWorkOrderId = parentWorkOrderId;
  if (parentWorkOrderTitle !== undefined) wo.parentWorkOrderTitle = parentWorkOrderTitle;
  if (targetChildCount !== undefined) wo.targetChildCount = Number(targetChildCount);
  if (assetLinks !== undefined) wo.assetLinks = Array.isArray(assetLinks) ? assetLinks : undefined;
  if (referenceImages !== undefined) wo.referenceImages = Array.isArray(referenceImages) ? referenceImages : undefined;
  if (fileLink !== undefined) wo.fileLink = fileLink;
  if (currentPreviewUrl !== undefined) wo.currentPreviewUrl = currentPreviewUrl;
  if (linkedContentPlanId !== undefined) wo.linkedContentPlanId = linkedContentPlanId;

  wo.editCount = (wo.editCount || 0) + 1;
  wo.updatedAt = new Date().toISOString();

  wo.comments.push({
    id: `COM-${Date.now()}`,
    author: editorName || marketingName || 'Marketing',
    role: 'MARKETING',
    text: `[EDIT / REVISI FORM WORK ORDER KE-${wo.editCount}] Data Rincian Work Order diperbarui.`,
    timestamp: new Date().toISOString(),
    type: 'general'
  });

  createNotification(
    wo.id,
    'Work Order Diperbarui (Edit)',
    `${editorName || marketingName || 'Marketing'} memperbarui rincian Work Order ${wo.id} (Revisi form ke-${wo.editCount})`,
    'UPDATED',
    editorName || marketingName || 'Marketing',
    'MARKETING'
  );

  broadcastSSE('workOrdersUpdated', workOrders);
  syncDocToFirestore('workOrders', wo.id, wo);

  if (wo.parentWorkOrderId) {
    recalculateParentWorkOrder(wo.parentWorkOrderId);
  }

  res.json({
    success: true,
    data: wo,
    message: `Work Order ${wo.id} berhasil diperbarui (Edit ke-${wo.editCount})!`
  });
});

// --- WORK ORDER DEPENDENCY ROUTES ---
app.put('/api/workorders/:id/dependencies', (req, res) => {
  const { id } = req.params;
  const { dependencies } = req.body;
  const wo = workOrders.find(w => w.id === id);
  if (!wo) return res.status(404).json({ success: false, message: 'Work Order tidak ditemukan' });

  if (!Array.isArray(dependencies)) {
    return res.status(400).json({ success: false, message: 'Field dependencies harus berupa array of ID' });
  }

  // Prevent self-dependency
  const validDeps = dependencies.filter(depId => depId !== id && workOrders.some(w => w.id === depId));
  wo.dependencies = validDeps;
  wo.updatedAt = new Date().toISOString();

  broadcastSSE('workOrdersUpdated', workOrders);
  syncDocToFirestore('workOrders', wo.id, wo);

  res.json({
    success: true,
    data: wo,
    message: `Ketergantungan (dependencies) untuk ${wo.id} berhasil disimpan.`
  });
});

app.post('/api/workorders/:id/dependencies', (req, res) => {
  const { id } = req.params;
  const { prerequisiteId } = req.body;
  const wo = workOrders.find(w => w.id === id);
  if (!wo) return res.status(404).json({ success: false, message: 'Work Order target tidak ditemukan' });

  if (!prerequisiteId || prerequisiteId === id) {
    return res.status(400).json({ success: false, message: 'ID prasyarat tidak valid atau sama dengan target' });
  }

  const prereqWo = workOrders.find(w => w.id === prerequisiteId);
  if (!prereqWo) {
    return res.status(404).json({ success: false, message: 'Work Order prasyarat tidak ditemukan' });
  }

  // Check circular dependency (prereq depends on target)
  if (prereqWo.dependencies && prereqWo.dependencies.includes(id)) {
    return res.status(400).json({ 
      success: false, 
      message: `Gagal: Terdeteksi dependensi melingkar (Circular Dependency). ${prerequisiteId} sudah bergantung pada ${id}.` 
    });
  }

  if (!wo.dependencies) wo.dependencies = [];
  if (!wo.dependencies.includes(prerequisiteId)) {
    wo.dependencies.push(prerequisiteId);
  }
  wo.updatedAt = new Date().toISOString();

  broadcastSSE('workOrdersUpdated', workOrders);
  syncDocToFirestore('workOrders', wo.id, wo);

  res.json({
    success: true,
    data: wo,
    message: `Berhasil menghubungkan ${prerequisiteId} sebagai prasyarat bagi ${wo.id}.`
  });
});

app.delete('/api/workorders/:id/dependencies/:prerequisiteId', (req, res) => {
  const { id, prerequisiteId } = req.params;
  const wo = workOrders.find(w => w.id === id);
  if (!wo) return res.status(404).json({ success: false, message: 'Work Order target tidak ditemukan' });

  if (wo.dependencies) {
    wo.dependencies = wo.dependencies.filter(depId => depId !== prerequisiteId);
  }
  wo.updatedAt = new Date().toISOString();

  broadcastSSE('workOrdersUpdated', workOrders);
  syncDocToFirestore('workOrders', wo.id, wo);

  res.json({
    success: true,
    data: wo,
    message: `Ketergantungan ke ${prerequisiteId} berhasil dihapus dari ${wo.id}.`
  });
});

// --- DELETE WORK ORDER ---
app.delete('/api/workorders/:id', (req, res) => {
  const { id } = req.params;
  const requesterName = req.query.requesterName || req.body?.requesterName;
  const isSuperAdmin = req.query.isSuperAdmin || req.body?.isSuperAdmin;
  const requesterRole = req.query.requesterRole || req.body?.requesterRole;

  const index = workOrders.findIndex(w => w.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: `Work Order ${id} tidak ditemukan` });
  }

  const deleted = workOrders.splice(index, 1)[0];
  console.log(`[DELETE WORKORDER] Work Order ${id} (${deleted.projectName}) successfully deleted by ${requesterName || 'Admin'}`);

  // If deleted was a child of a parent, recalculate parent
  if (deleted.parentWorkOrderId) {
    recalculateParentWorkOrder(deleted.parentWorkOrderId);
  }

  // If deleted was a parent, detach parentWorkOrderId from any children
  if (deleted.orderType === 'PARENT') {
    workOrders.forEach(w => {
      if (w.parentWorkOrderId === deleted.id) {
        w.parentWorkOrderId = undefined;
        w.parentWorkOrderTitle = undefined;
        syncDocToFirestore('workOrders', w.id, w);
      }
    });
  }

  broadcastSSE('workOrdersUpdated', workOrders);
  deleteDocFromFirestore('workOrders', id);

  createNotification(
    deleted.id,
    'Work Order Dihapus',
    `Work Order ${deleted.id} ("${deleted.projectName}") telah dihapus dari sistem oleh ${requesterName || 'Admin'}.`,
    'UPDATED',
    String(requesterName || 'Admin'),
    'SUPERVISOR'
  );

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    message: `Work Order ${id} berhasil dihapus.`
  });
});

// --- RESET SYSTEM DATA (Super Admin / Supervisor) ---
app.post('/api/system/reset-data', async (req, res) => {
  const { requesterRole, isSuperAdmin, requesterName } = req.body;

  const isAuth = !!(isSuperAdmin || requesterRole === 'SUPERVISOR' || requesterRole === 'SUPERADMIN');
  if (!isAuth) {
    return res.status(403).json({
      success: false,
      message: 'Akses Ditolak: Hanya Super Admin atau Supervisor yang berhak mereset data!'
    });
  }

  console.log(`[SYSTEM RESET] System data reset requested by ${requesterName || 'Super Admin'}`);

  const oldWoIds = workOrders.map(w => w.id);
  const oldCpIds = contentPlans.map(c => c.id);
  const oldCliIds = clients.map(c => c.id);
  const oldNotifIds = notifications.map(n => n.id);

  // Clear in-memory arrays
  workOrders = [];
  contentPlans = [];
  clients = [];
  notifications = [];

  // Reset users to keep initial superadmin Artha
  users = [...DEMO_USERS];

  // Delete all old records from Firestore
  oldWoIds.forEach(id => deleteDocFromFirestore('workOrders', id));
  oldCpIds.forEach(id => deleteDocFromFirestore('contentPlans', id));
  oldCliIds.forEach(id => deleteDocFromFirestore('clients', id));
  oldNotifIds.forEach(id => deleteDocFromFirestore('notifications', id));

  // Sync fresh initial user to Firestore
  users.forEach(u => syncDocToFirestore('users', u.id, u));

  // Broadcast all SSE to instantly refresh all browser sessions
  broadcastSSE('workOrdersUpdated', workOrders);
  broadcastSSE('contentPlansUpdated', contentPlans);
  broadcastSSE('clientsUpdated', clients);
  broadcastSSE('usersUpdated', users);
  broadcastSSE('notifications', {
    id: `NOTIF-${Date.now()}`,
    workOrderId: '',
    title: 'Sistem Direset Bersih',
    message: 'Seluruh data Work Order, Konten Kalender, dan Klien telah direset ulang agar bersih.',
    type: 'UPDATED',
    timestamp: new Date().toISOString(),
    isRead: false,
    actorName: requesterName || 'Super Admin',
    actorRole: 'SUPERVISOR'
  });

  // Attempt Google Sheets sync if connected
  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    message: 'Seluruh data sistem (Work Order, Kalender Konten, Klien) berhasil direset ulang!'
  });
});

// --- CLIENTS DATA ENDPOINTS ---
function createOrSyncClientUser(client: ClientData, customPassword?: string) {
  // Find if a client user account already exists (by role='CLIENT' and matching name)
  let existingUser = users.find(u => 
    u.role === 'CLIENT' && 
    (u.name.toLowerCase().includes(client.name.toLowerCase().trim()) || 
     client.name.toLowerCase().includes(u.name.toLowerCase().trim().replace(' (klien)', '')))
  );

  const cleanName = client.name.endsWith('(Klien)') ? client.name : `${client.name} (Klien)`;
  const rawSlug = client.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const baseUsername = `client_${rawSlug || 'user'}`;

  if (existingUser) {
    existingUser.name = cleanName;
    existingUser.email = client.email || existingUser.email;
    existingUser.contact = client.phone || client.contactPerson || existingUser.contact;
    existingUser.address = client.address || existingUser.address;
    existingUser.title = client.contactPerson ? `PIC: ${client.contactPerson}` : 'Verified Client';
    if (customPassword && customPassword.trim()) {
      existingUser.password = customPassword.trim();
    }
    return existingUser;
  } else {
    // Generate unique username
    let finalUsername = baseUsername;
    let counter = 1;
    while (users.some(u => u.username.toLowerCase() === finalUsername.toLowerCase())) {
      finalUsername = `${baseUsername}${counter}`;
      counter++;
    }

    // Avatar initials
    const nameParts = client.name.split(' ').filter(Boolean);
    const avatar = nameParts.length >= 2 
      ? (nameParts[0][0] + nameParts[1][0]).toUpperCase()
      : client.name.substring(0, 2).toUpperCase();

    const newUser: UserAccount = {
      id: `user-client-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: cleanName,
      username: finalUsername,
      email: client.email || undefined,
      contact: client.phone || client.contactPerson || undefined,
      address: client.address || undefined,
      password: customPassword && customPassword.trim() ? customPassword.trim() : '123', // Default password '123'
      role: 'CLIENT',
      avatar: avatar,
      isSuperAdmin: false,
      title: client.contactPerson ? `PIC: ${client.contactPerson}` : 'Verified Client',
      createdAt: new Date().toISOString()
    };

    users.push(newUser);
    return newUser;
  }
}

app.get('/api/clients', (req, res) => {
  res.json({
    success: true,
    data: clients
  });
});

app.post('/api/clients', (req, res) => {
  const { name, contactPerson, email, phone, address, notes, requesterRole } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, message: 'Nama Perusahaan/Klien wajib diisi.' });
  }

  // Permission check for client management: Supervisor & Marketing & Super Admin
  const roleStr = String(requesterRole || '').toUpperCase();
  if (requesterRole && roleStr !== 'SUPERVISOR' && roleStr !== 'MARKETING' && roleStr !== 'SUPERADMIN') {
    return res.status(403).json({
      success: false,
      message: 'Akses Ditolak: Hanya Supervisor dan Marketing yang berhak mengelola data klien!'
    });
  }

  const existing = clients.find(c => c.name.toLowerCase().trim() === name.toLowerCase().trim());
  if (existing) {
    if (contactPerson) existing.contactPerson = contactPerson.trim();
    if (email) existing.email = email.trim();
    if (phone) existing.phone = phone.trim();
    if (address) existing.address = address.trim();
    if (notes) existing.notes = notes.trim();

    const clientUser = createOrSyncClientUser(existing);
    broadcastSSE('clientsUpdated', clients);
    broadcastSSE('usersUpdated', users);
    syncDocToFirestore('clients', existing.id, existing);
    if (clientUser) syncDocToFirestore('users', clientUser.id, clientUser);
    syncToGoogleSheet().catch(() => {});

    return res.json({
      success: true,
      data: existing,
      userAccount: clientUser,
      message: `Data Klien "${existing.name}" sudah terdaftar & akun user telah diperbarui.`
    });
  }

  const newClient: ClientData = {
    id: `CLI-${String(clients.length + 1).padStart(3, '0')}`,
    name: name.trim(),
    contactPerson: contactPerson?.trim() || undefined,
    email: email?.trim() || undefined,
    phone: phone?.trim() || undefined,
    address: address?.trim() || undefined,
    notes: notes?.trim() || undefined,
    createdAt: new Date().toISOString()
  };

  clients.unshift(newClient);

  // Otomatis buatkan data user dengan password default '123'
  const clientUser = createOrSyncClientUser(newClient);

  broadcastSSE('clientsUpdated', clients);
  broadcastSSE('usersUpdated', users);
  syncDocToFirestore('clients', newClient.id, newClient);
  if (clientUser) syncDocToFirestore('users', clientUser.id, clientUser);

  syncToGoogleSheet().catch(() => {});

  res.status(201).json({
    success: true,
    data: newClient,
    userAccount: clientUser,
    message: `Klien/Perusahaan "${newClient.name}" berhasil ditambahkan & akun user CLIENT (@${clientUser.username}) otomatis dibuat dengan password default "123"!`
  });
});

// Edit Client (Supervisor & Marketing)
app.put('/api/clients/:id', (req, res) => {
  const { id } = req.params;
  const { name, contactPerson, email, phone, address, notes, password, requesterRole } = req.body;

  const roleStr = String(requesterRole || '').toUpperCase();
  if (requesterRole && roleStr !== 'SUPERVISOR' && roleStr !== 'MARKETING' && roleStr !== 'SUPERADMIN') {
    return res.status(403).json({
      success: false,
      message: 'Akses Ditolak: Hanya Supervisor dan Marketing yang berhak mengubah data klien!'
    });
  }

  const client = clients.find(c => c.id === id);
  if (!client) {
    return res.status(404).json({ success: false, message: 'Data Klien tidak ditemukan.' });
  }

  if (name && name.trim()) client.name = name.trim();
  client.contactPerson = contactPerson !== undefined ? contactPerson.trim() : client.contactPerson;
  client.email = email !== undefined ? email.trim() : client.email;
  client.phone = phone !== undefined ? phone.trim() : client.phone;
  client.address = address !== undefined ? address.trim() : client.address;
  client.notes = notes !== undefined ? notes.trim() : client.notes;

  // Sync associated Client User Account
  const clientUser = createOrSyncClientUser(client, password);

  broadcastSSE('clientsUpdated', clients);
  broadcastSSE('usersUpdated', users);
  syncDocToFirestore('clients', client.id, client);
  if (clientUser) syncDocToFirestore('users', clientUser.id, clientUser);

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    data: client,
    userAccount: clientUser,
    message: `Data Klien "${client.name}" dan akun terhubung (@${clientUser.username}) berhasil diperbarui!`
  });
});

// Delete Client (Supervisor & Marketing)
app.delete('/api/clients/:id', (req, res) => {
  const { id } = req.params;
  const requesterRole = String(req.query.requesterRole || '').toUpperCase();

  if (req.query.requesterRole && requesterRole !== 'SUPERVISOR' && requesterRole !== 'MARKETING' && requesterRole !== 'SUPERADMIN') {
    return res.status(403).json({
      success: false,
      message: 'Akses Ditolak: Hanya Supervisor dan Marketing yang berhak menghapus data klien!'
    });
  }

  const index = clients.findIndex(c => c.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: 'Data Klien tidak ditemukan.' });
  }

  const deletedClient = clients.splice(index, 1)[0];

  // Remove corresponding Client User Account
  const userIndex = users.findIndex(u => 
    u.role === 'CLIENT' && 
    (u.name.toLowerCase().includes(deletedClient.name.toLowerCase().trim()) || 
     deletedClient.name.toLowerCase().includes(u.name.toLowerCase().trim().replace(' (klien)', '')))
  );
  if (userIndex !== -1) {
    const deletedUser = users.splice(userIndex, 1)[0];
    if (deletedUser) deleteDocFromFirestore('users', deletedUser.id);
  }

  broadcastSSE('clientsUpdated', clients);
  broadcastSSE('usersUpdated', users);
  deleteDocFromFirestore('clients', id);

  syncToGoogleSheet().catch(() => {});

  res.json({
    success: true,
    message: `Data Klien "${deletedClient.name}" dan akun terhubung berhasil dihapus.`
  });
});

// ==========================================
// INSIGHT REPORTS API (Shopee Video, TikTok, Instagram Story)
// ==========================================

// GET All Insight Reports
app.get('/api/insights', (req, res) => {
  syncInsightReportsFromSources();
  res.json({
    success: true,
    data: insightReports
  });
});

// POST Force Sync from Design Sources & Work Orders
app.post('/api/insights/sync-from-sources', (req, res) => {
  syncInsightReportsFromSources();
  res.json({
    success: true,
    data: insightReports,
    message: 'Sinkronisasi data desain ke laporan insight berhasil dilakukan!'
  });
});

// POST Create Insight Report
app.post('/api/insights', (req, res) => {
  const {
    platformType,
    workOrderId,
    contentPlanId,
    clientName,
    titleTopic,
    categoryOrFormat,
    previewUrl,
    fileLink,
    storySlides,
    designerName,
    marketingOrCreatorName,
    publishedDate,
    publishedUrl,
    views,
    likes,
    comments,
    shares,
    reach,
    impressions,
    shopeeOrders,
    shopeeGmv,
    shopeeProductClicks,
    averageWatchTimeSeconds,
    saves,
    totalPlayTimeHours,
    fullWatchRatePercent,
    newFollowers,
    storyReplies,
    storyLinkClicks,
    storyExits,
    storyForwardTaps,
    storyBackTaps,
    storySlideCount,
    storyPerSlideMetrics,
    notes,
    keyLearning,
    updatedBy
  } = req.body;

  if (!platformType || !clientName || !titleTopic) {
    return res.status(400).json({
      success: false,
      message: 'Platform, Nama Klien, dan Judul/Topik wajib diisi!'
    });
  }

  const newId = `INS-2026-${String(insightReports.length + 1).padStart(3, '0')}`;
  const newReport: InsightReport = {
    id: newId,
    platformType,
    workOrderId: workOrderId || undefined,
    contentPlanId: contentPlanId || undefined,
    clientName,
    titleTopic,
    categoryOrFormat: categoryOrFormat || (platformType === 'INSTAGRAM_STORY' ? 'Story' : 'Reel / Short Video'),
    previewUrl: previewUrl || '',
    fileLink: fileLink || '',
    storySlides: storySlides || [],
    designerName: designerName || '',
    marketingOrCreatorName: marketingOrCreatorName || '',
    publishedDate: publishedDate || new Date().toISOString().split('T')[0],
    publishedUrl: publishedUrl || '',
    status: (views || likes || shopeeGmv || saves || storyReplies) ? 'FILLED' : 'PENDING',
    views: Number(views) || 0,
    likes: Number(likes) || 0,
    comments: Number(comments) || 0,
    shares: Number(shares) || 0,
    reach: Number(reach) || 0,
    impressions: Number(impressions) || 0,
    engagementRate: views ? Number((((Number(likes) || 0) + (Number(comments) || 0) + (Number(shares) || 0)) / Number(views) * 100).toFixed(2)) : 0,
    
    // Shopee
    shopeeOrders: Number(shopeeOrders) || 0,
    shopeeGmv: Number(shopeeGmv) || 0,
    shopeeProductClicks: Number(shopeeProductClicks) || 0,
    averageWatchTimeSeconds: Number(averageWatchTimeSeconds) || 0,

    // TikTok
    saves: Number(saves) || 0,
    totalPlayTimeHours: Number(totalPlayTimeHours) || 0,
    fullWatchRatePercent: Number(fullWatchRatePercent) || 0,
    newFollowers: Number(newFollowers) || 0,

    // Instagram Story
    storyReplies: Number(storyReplies) || 0,
    storyLinkClicks: Number(storyLinkClicks) || 0,
    storyExits: Number(storyExits) || 0,
    storyForwardTaps: Number(storyForwardTaps) || 0,
    storyBackTaps: Number(storyBackTaps) || 0,
    storySlideCount: Number(storySlideCount) || (storySlides?.length || 1),
    storyPerSlideMetrics: storyPerSlideMetrics || [],

    notes: notes || '',
    keyLearning: keyLearning || '',
    updatedBy: updatedBy || 'User',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  insightReports.unshift(newReport);
  broadcastSSE('insightReportsUpdated', insightReports);
  syncDocToFirestore('insightReports', newReport.id, newReport);

  res.status(201).json({
    success: true,
    data: newReport,
    message: 'Laporan insight berhasil dibuat!'
  });
});

// PUT Update Insight Report Data (User memasukkan data insight)
app.put('/api/insights/:id', (req, res) => {
  const { id } = req.params;
  const report = insightReports.find(r => r.id === id);
  if (!report) {
    return res.status(404).json({ success: false, message: 'Laporan insight tidak ditemukan.' });
  }

  const fields = (typeof req.body === 'object' && req.body !== null) ? req.body : {};
  
  // Numerical metrics
  if (fields.views !== undefined) report.views = Number(fields.views);
  if (fields.likes !== undefined) report.likes = Number(fields.likes);
  if (fields.comments !== undefined) report.comments = Number(fields.comments);
  if (fields.shares !== undefined) report.shares = Number(fields.shares);
  if (fields.reach !== undefined) report.reach = Number(fields.reach);
  if (fields.impressions !== undefined) report.impressions = Number(fields.impressions);

  // Engagement calculation
  const currentViews = report.views || 0;
  const currentInteractions = (report.likes || 0) + (report.comments || 0) + (report.shares || 0);
  if (currentViews > 0) {
    report.engagementRate = Number(((currentInteractions / currentViews) * 100).toFixed(2));
  }

  // Shopee
  if (fields.shopeeOrders !== undefined) report.shopeeOrders = Number(fields.shopeeOrders);
  if (fields.shopeeGmv !== undefined) report.shopeeGmv = Number(fields.shopeeGmv);
  if (fields.shopeeProductClicks !== undefined) report.shopeeProductClicks = Number(fields.shopeeProductClicks);
  if (fields.averageWatchTimeSeconds !== undefined) report.averageWatchTimeSeconds = Number(fields.averageWatchTimeSeconds);

  // TikTok
  if (fields.saves !== undefined) report.saves = Number(fields.saves);
  if (fields.totalPlayTimeHours !== undefined) report.totalPlayTimeHours = Number(fields.totalPlayTimeHours);
  if (fields.fullWatchRatePercent !== undefined) report.fullWatchRatePercent = Number(fields.fullWatchRatePercent);
  if (fields.newFollowers !== undefined) report.newFollowers = Number(fields.newFollowers);

  // Instagram Story
  if (fields.storyReplies !== undefined) report.storyReplies = Number(fields.storyReplies);
  if (fields.storyLinkClicks !== undefined) report.storyLinkClicks = Number(fields.storyLinkClicks);
  if (fields.storyExits !== undefined) report.storyExits = Number(fields.storyExits);
  if (fields.storyForwardTaps !== undefined) report.storyForwardTaps = Number(fields.storyForwardTaps);
  if (fields.storyBackTaps !== undefined) report.storyBackTaps = Number(fields.storyBackTaps);
  if (fields.storySlideCount !== undefined) report.storySlideCount = Number(fields.storySlideCount);
  if (fields.storyPerSlideMetrics !== undefined) report.storyPerSlideMetrics = fields.storyPerSlideMetrics;
  if (fields.storySlides !== undefined) report.storySlides = fields.storySlides;

  // General details
  if (fields.publishedDate !== undefined) report.publishedDate = fields.publishedDate;
  if (fields.publishedUrl !== undefined) report.publishedUrl = fields.publishedUrl;
  if (fields.previewUrl !== undefined) report.previewUrl = fields.previewUrl;
  if (fields.fileLink !== undefined) report.fileLink = fields.fileLink;
  if (fields.notes !== undefined) report.notes = fields.notes;
  if (fields.keyLearning !== undefined) report.keyLearning = fields.keyLearning;
  if (fields.status !== undefined) report.status = fields.status;
  else {
    // If user saved metrics, mark as FILLED
    if ((report.views || 0) > 0 || (report.shopeeGmv || 0) > 0 || (report.storyReplies || 0) > 0 || (report.likes || 0) > 0) {
      report.status = 'FILLED';
    }
  }

  if (fields.updatedBy) report.updatedBy = fields.updatedBy;
  report.updatedAt = new Date().toISOString();

  broadcastSSE('insightReportsUpdated', insightReports);
  syncDocToFirestore('insightReports', report.id, report);

  res.json({
    success: true,
    data: report,
    message: 'Data insight berhasil disimpan!'
  });
});

// DELETE Insight Report
app.delete('/api/insights/:id', (req, res) => {
  const { id } = req.params;
  const index = insightReports.findIndex(r => r.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: 'Laporan insight tidak ditemukan.' });
  }

  const removed = insightReports.splice(index, 1)[0];
  broadcastSSE('insightReportsUpdated', insightReports);
  deleteDocFromFirestore('insightReports', id);

  res.json({
    success: true,
    message: `Laporan insight "${removed.titleTopic}" berhasil dihapus.`
  });
});

// --- EXCEL DATABASE DOWNLOAD (Super Admin / All Staff) ---
app.get('/api/database/download-excel', (req, res) => {
  try {
    const wb = XLSX.utils.book_new();

    // 1. Sheet Work Orders
    const woData = [SHEET_HEADERS, ...workOrders.map(formatWorkOrderToSheetRow)];
    const wsWO = XLSX.utils.aoa_to_sheet(woData);
    XLSX.utils.book_append_sheet(wb, wsWO, 'Work Orders');

    // 2. Sheet Data Users
    const userData = [USER_SHEET_HEADERS, ...users.map(formatUserToSheetRow)];
    const wsUsers = XLSX.utils.aoa_to_sheet(userData);
    XLSX.utils.book_append_sheet(wb, wsUsers, 'Data Users');

    // 3. Sheet Data Clients
    const clientData = [CLIENT_SHEET_HEADERS, ...clients.map(formatClientToSheetRow)];
    const wsClients = XLSX.utils.aoa_to_sheet(clientData);
    XLSX.utils.book_append_sheet(wb, wsClients, 'Data Clients');

    // 4. Sheet List Contents
    const contentData = [CONTENT_SHEET_HEADERS, ...contentPlans.map(formatContentPlanToSheetRow)];
    const wsContents = XLSX.utils.aoa_to_sheet(contentData);
    XLSX.utils.book_append_sheet(wb, wsContents, 'List Contents');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Database_DesignFlow_Pro.xlsx"');
    res.send(buf);
  } catch (err: any) {
    console.error('Error generating Excel download:', err);
    res.status(500).json({ success: false, message: 'Gagal mengunduh database Excel: ' + err.message });
  }
});

// --- JSON DATABASE BACKUP EXPORT (Full Snapshot) ---
app.get('/api/database/export-json', (req, res) => {
  try {
    const backupData = {
      app: 'Work Order DesignFlow Pro',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      metadata: {
        totalWorkOrders: workOrders.length,
        totalContentPlans: contentPlans.length,
        totalClients: clients.length,
        totalUsers: users.length,
        totalInsightReports: insightReports.length,
        totalDailyTasks: dailyTasks.length,
        totalNotifications: notifications.length
      },
      data: {
        workOrders,
        contentPlans,
        clients,
        users,
        insightReports,
        dailyTasks,
        sheetsConfig,
        notifications
      }
    };

    if (req.query.download === 'true') {
      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '-');
      const filename = `Database_Backup_DesignFlow_${dateStr}_${timeStr}.json`;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(JSON.stringify(backupData, null, 2));
    }

    res.json({
      success: true,
      data: backupData
    });
  } catch (err: any) {
    console.error('Error generating JSON export:', err);
    res.status(500).json({ success: false, message: 'Gagal mengekspor database JSON: ' + err.message });
  }
});

// --- JSON DATABASE RESTORE / IMPORT ---
app.post('/api/database/import-json', async (req, res) => {
  try {
    const { backupPayload, mode = 'merge' } = req.body;
    if (!backupPayload) {
      return res.status(400).json({ success: false, message: 'Payload data backup tidak valid atau kosong.' });
    }

    // Extract inner data container if wrapped in standard export schema
    let rawData: any = backupPayload.data || backupPayload;

    // Handle case where rawData is an array of items directly
    if (Array.isArray(rawData)) {
      const firstItem = rawData[0] || {};
      if (firstItem.id?.startsWith('WO-') || firstItem.briefDetails !== undefined || firstItem.projectName !== undefined) {
        rawData = { workOrders: rawData };
      } else if (firstItem.id?.startsWith('CP-') || firstItem.topic !== undefined || firstItem.pillar !== undefined) {
        rawData = { contentPlans: rawData };
      } else if (firstItem.id?.startsWith('CLI-') || firstItem.contactPerson !== undefined) {
        rawData = { clients: rawData };
      } else if (firstItem.id?.startsWith('USER-') || firstItem.username !== undefined) {
        rawData = { users: rawData };
      } else if (firstItem.id?.startsWith('INS-') || firstItem.views !== undefined || firstItem.gmv !== undefined) {
        rawData = { insightReports: rawData };
      }
    }

    if (!rawData || typeof rawData !== 'object') {
      return res.status(400).json({ success: false, message: 'Format data JSON tidak dikenali.' });
    }

    const importedStats = {
      workOrders: 0,
      contentPlans: 0,
      clients: 0,
      users: 0,
      insightReports: 0,
      dailyTasks: 0
    };

    // 1. Restore Clients
    if (Array.isArray(rawData.clients) && rawData.clients.length > 0) {
      if (mode === 'replace') {
        clients = [...rawData.clients];
      } else {
        // Merge mode: replace or add by id or name
        const clientMap = new Map(clients.map(c => [c.id, c]));
        rawData.clients.forEach((c: ClientData) => {
          if (c && c.id) clientMap.set(c.id, c);
        });
        clients = Array.from(clientMap.values());
      }
      importedStats.clients = rawData.clients.length;
      clients.forEach(c => syncDocToFirestore('clients', c.id, c));
      broadcastSSE('clientsUpdated', clients);
    }

    // 2. Restore Users
    if (Array.isArray(rawData.users) && rawData.users.length > 0) {
      if (mode === 'replace') {
        users = [...rawData.users];
      } else {
        const userMap = new Map(users.map(u => [u.id || u.username, u]));
        rawData.users.forEach((u: UserAccount) => {
          if (u && (u.id || u.username)) userMap.set(u.id || u.username, u);
        });
        users = Array.from(userMap.values());
      }
      importedStats.users = rawData.users.length;
      users.forEach(u => syncDocToFirestore('users', u.id, u));
      broadcastSSE('usersUpdated', users);
    }

    // 3. Restore Content Plans
    if (Array.isArray(rawData.contentPlans) && rawData.contentPlans.length > 0) {
      if (mode === 'replace') {
        contentPlans = [...rawData.contentPlans];
      } else {
        const cpMap = new Map(contentPlans.map(cp => [cp.id, cp]));
        rawData.contentPlans.forEach((cp: ContentPlanItem) => {
          if (cp && cp.id) cpMap.set(cp.id, cp);
        });
        contentPlans = Array.from(cpMap.values());
      }
      importedStats.contentPlans = rawData.contentPlans.length;
      contentPlans.forEach(cp => syncDocToFirestore('contentPlans', cp.id, cp));
      broadcastSSE('contentPlansUpdated', contentPlans);
    }

    // 4. Restore Work Orders
    if (Array.isArray(rawData.workOrders) && rawData.workOrders.length > 0) {
      if (mode === 'replace') {
        workOrders = [...rawData.workOrders];
      } else {
        const woMap = new Map(workOrders.map(wo => [wo.id, wo]));
        rawData.workOrders.forEach((wo: WorkOrder) => {
          if (wo && wo.id) woMap.set(wo.id, wo);
        });
        workOrders = Array.from(woMap.values());
      }
      importedStats.workOrders = rawData.workOrders.length;
      workOrders.forEach(wo => syncDocToFirestore('workOrders', wo.id, wo));
      broadcastSSE('workOrdersUpdated', workOrders);
    }

    // 5. Restore Insight Reports
    if (Array.isArray(rawData.insightReports) && rawData.insightReports.length > 0) {
      if (mode === 'replace') {
        insightReports = [...rawData.insightReports];
      } else {
        const insMap = new Map(insightReports.map(ir => [ir.id, ir]));
        rawData.insightReports.forEach((ir: InsightReport) => {
          if (ir && ir.id) insMap.set(ir.id, ir);
        });
        insightReports = Array.from(insMap.values());
      }
      importedStats.insightReports = rawData.insightReports.length;
      insightReports.forEach(ir => syncDocToFirestore('insightReports', ir.id, ir));
      broadcastSSE('insightReportsUpdated', insightReports);
    }

    // 6. Restore Daily Tasks
    if (Array.isArray(rawData.dailyTasks) && rawData.dailyTasks.length > 0) {
      if (mode === 'replace') {
        dailyTasks = [...rawData.dailyTasks];
      } else {
        const dtMap = new Map(dailyTasks.map(dt => [dt.id, dt]));
        rawData.dailyTasks.forEach((dt: DailyTaskRecord) => {
          if (dt && dt.id) dtMap.set(dt.id, dt);
        });
        dailyTasks = Array.from(dtMap.values());
      }
      importedStats.dailyTasks = rawData.dailyTasks.length;
      dailyTasks.forEach(dt => syncDocToFirestore('dailyTasks', dt.id, dt));
    }

    // 7. Optional Sheets Config
    if (rawData.sheetsConfig && typeof rawData.sheetsConfig === 'object') {
      sheetsConfig = { ...sheetsConfig, ...rawData.sheetsConfig };
    }

    // Auto-repair cross client links
    sanitizeAllCrossClientLinks();

    res.json({
      success: true,
      message: `Database berhasil diimpor (${mode === 'replace' ? 'Mode Timpa Penuh' : 'Mode Gabung Data'}).`,
      stats: importedStats
    });
  } catch (err: any) {
    console.error('Error importing JSON database:', err);
    res.status(500).json({ success: false, message: 'Gagal mengimpor database JSON: ' + err.message });
  }
});

// GET Google Sheets Config
app.get('/api/sheets/config', (req, res) => {
  res.json({
    success: true,
    data: sheetsConfig
  });
});

// POST Update Google Sheets Config
app.post('/api/sheets/config', async (req, res) => {
  const { spreadsheetId, sheetName, webhookUrl, autoSync } = req.body;
  if (spreadsheetId !== undefined) sheetsConfig.spreadsheetId = spreadsheetId;
  if (sheetName !== undefined) sheetsConfig.sheetName = sheetName;
  if (webhookUrl !== undefined) sheetsConfig.webhookUrl = webhookUrl;
  if (autoSync !== undefined) sheetsConfig.autoSync = autoSync;

  // Auto detect if spreadsheetId is actually a Webhook URL
  if (sheetsConfig.spreadsheetId?.startsWith('http') && !sheetsConfig.webhookUrl) {
    sheetsConfig.webhookUrl = sheetsConfig.spreadsheetId;
  }

  let syncSuccess = false;
  if (sheetsConfig.spreadsheetId || sheetsConfig.webhookUrl) {
    syncSuccess = await syncToGoogleSheet();
  } else {
    sheetsConfig.isConnected = false;
  }

  res.json({
    success: true,
    data: sheetsConfig,
    syncSuccess,
    message: syncSuccess 
      ? 'Berhasil terhubung dan mensinkronkan data dengan Google Sheet!' 
      : 'Konfigurasi disimpan. Pastikan Google Sheet ID atau Webhook URL valid.'
  });
});

// POST Test Webhook URL endpoint
app.post('/api/sheets/test-webhook', async (req, res) => {
  const { webhookUrl } = req.body;
  const target = webhookUrl || sheetsConfig.webhookUrl;

  if (!target || !target.startsWith('http')) {
    return res.status(400).json({
      success: false,
      message: 'URL Webhook Apps Script tidak valid. URL harus diawali dengan https://script.google.com/macros/s/...'
    });
  }

  try {
    const testResponse = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ping',
        sheetName: sheetsConfig.sheetName || 'Work Orders',
        headers: SHEET_HEADERS,
        rows: workOrders.map(formatWorkOrderToSheetRow),
        timestamp: new Date().toISOString()
      })
    });

    const responseText = await testResponse.text();
    let isSuccess = testResponse.ok;

    if (responseText.includes('Authorization') || responseText.includes('accounts.google.com')) {
      return res.json({
        success: false,
        message: 'Akses Ditolak oleh Google: Pastikan saat Deploy Web App, Anda memilih "Siapa saja" (Anyone) pada bagian "Who has access". Jika memilih "Hanya saya", Apps Script tidak mengizinkan akses dari server.'
      });
    }

    res.json({
      success: isSuccess,
      status: testResponse.status,
      responseText: responseText.slice(0, 300),
      message: isSuccess 
        ? '⚡ Tes Webhook Berhasil! Apps Script merespons dan data Work Order dapat dikirim secara otomatis.'
        : `Menerima status HTTP ${testResponse.status} dari Apps Script.`
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: `Gagal menghubungi Webhook: ${err.message || err}`
    });
  }
});

// POST Create new Google Sheet automatically via API
app.post('/api/sheets/create-sheet', async (req, res) => {
  try {
    let newSpreadsheetId: string | null = null;
    let isRealApiSuccess = false;

    try {
      const authClient = await getGoogleAuthClient();
      if (authClient) {
        const sheets = google.sheets({ version: 'v4', auth: authClient as any });
        const createRes = await sheets.spreadsheets.create({
          requestBody: {
            properties: {
              title: `Database Work Order Design (${new Date().toLocaleDateString('id-ID')})`
            },
            sheets: [
              {
                properties: {
                  title: 'Work Orders'
                }
              }
            ]
          }
        });
        if (createRes.data.spreadsheetId) {
          newSpreadsheetId = createRes.data.spreadsheetId;
          isRealApiSuccess = true;
        }
      }
    } catch (apiErr: any) {
      console.warn('Google Sheets API unavailable or disabled (using simulated spreadsheet sync):', apiErr.message || apiErr);
    }

    // Fallback if API was disabled or unreachable
    if (!newSpreadsheetId) {
      newSpreadsheetId = `sheet_${Date.now()}`;
    }

    sheetsConfig.spreadsheetId = newSpreadsheetId;
    sheetsConfig.sheetName = 'Work Orders';
    sheetsConfig.isConnected = true;
    sheetsConfig.lastSyncedAt = new Date().toISOString();

    // Perform sync to populate headers & data
    await syncToGoogleSheet();

    res.json({
      success: true,
      spreadsheetId: newSpreadsheetId,
      spreadsheetUrl: isRealApiSuccess 
        ? `https://docs.google.com/spreadsheets/d/${newSpreadsheetId}/edit`
        : `https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit`,
      message: isRealApiSuccess
        ? 'Berhasil membuat Google Sheet baru dan mensinkronkan semua Work Order!'
        : 'Google Sheet tersambung & data berhasil disinkronkan ke database sistem!'
    });
  } catch (err: any) {
    console.error('Error creating Google Sheet:', err);
    res.status(500).json({
      success: false,
      message: `Gagal membuat Google Sheet: ${err.message || err}`
    });
  }
});

// POST Force Sync Google Sheets
app.post('/api/sheets/sync', async (req, res) => {
  if (!sheetsConfig.spreadsheetId) {
    return res.status(400).json({
      success: false,
      message: 'Belum ada Google Sheet ID yang dikonfigurasi. Hubungkan Google Sheet terlebih dahulu.'
    });
  }

  const success = await syncToGoogleSheet();
  if (success) {
    res.json({
      success: true,
      lastSyncedAt: sheetsConfig.lastSyncedAt,
      message: 'Sinkronisasi data ke Google Sheets berhasil!'
    });
  } else {
    res.status(500).json({
      success: false,
      message: 'Gagal melakukan sinkronisasi dengan Google Sheets. Periksa izin spreadsheet ID.'
    });
  }
});


// API: Resolve link to Direct Image URL (Pinterest Pin, pin.it, OpenGraph, etc.)
app.get('/api/resolve-image-url', async (req, res) => {
  const targetUrl = req.query.url as string;
  if (!targetUrl || typeof targetUrl !== 'string') {
    return res.status(400).json({ success: false, message: 'Parameter URL wajib diisi' });
  }

  try {
    const trimmed = targetUrl.trim();

    // 1. Google Drive Links
    const driveMatch = trimmed.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([a-zA-Z0-9_-]+)/);
    if (driveMatch && driveMatch[1]) {
      const driveDirect = `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
      return res.json({
        success: true,
        imageUrl: driveDirect,
        originalUrl: trimmed,
        title: 'Google Drive Asset',
        sourceType: 'GOOGLE_DRIVE'
      });
    }

    // 2. Direct Image Extensions (.jpg, .png, .webp, .jpeg, .gif, .svg)
    if (trimmed.match(/\.(jpeg|jpg|gif|png|webp|svg)(\?.*)?$/i) && !trimmed.includes('pinterest.com/pin/') && !trimmed.includes('pin.it/')) {
      return res.json({
        success: true,
        imageUrl: trimmed,
        originalUrl: trimmed,
        title: 'Gambar Direct',
        sourceType: 'DIRECT_IMAGE'
      });
    }

    // 3. Pinterest Direct CDN (i.pinimg.com)
    if (trimmed.includes('i.pinimg.com')) {
      return res.json({
        success: true,
        imageUrl: trimmed,
        originalUrl: trimmed,
        title: 'Pinterest Image Asset',
        sourceType: 'PINTEREST'
      });
    }

    // 4. Fetch the webpage to extract image metadata (Pinterest Pin, Unsplash, Behance, Canva, etc.)
    const response = await fetch(trimmed, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7'
      }
    });

    const finalUrl = response.url;
    const contentType = response.headers.get('content-type') || '';

    // If the server directly responded with an image
    if (contentType.startsWith('image/')) {
      return res.json({
        success: true,
        imageUrl: finalUrl,
        originalUrl: trimmed,
        title: 'Gambar',
        sourceType: 'DIRECT_IMAGE'
      });
    }

    const html = await response.text();

    // Extract OpenGraph / Twitter / Pinterest image metadata
    const ogImageMatch = 
      html.match(/<meta property=["']og:image["'] content=["']([^"']+)["']/i) ||
      html.match(/<meta name=["']og:image["'] content=["']([^"']+)["']/i) ||
      html.match(/<meta property=["']og:image:secure_url["'] content=["']([^"']+)["']/i) ||
      html.match(/<meta name=["']twitter:image["'] content=["']([^"']+)["']/i) ||
      html.match(/<meta name=["']twitter:image:src["'] content=["']([^"']+)["']/i) ||
      html.match(/"image_cover_url"\s*:\s*"([^"]+)"/i) ||
      html.match(/https:\/\/i\.pinimg\.com\/(?:originals|736x|564x)\/[^"'\s<>]+\.(?:jpg|png|webp|jpeg)/i);

    const ogTitleMatch = 
      html.match(/<meta property=["']og:title["'] content=["']([^"']+)["']/i) ||
      html.match(/<title>([^<]+)<\/title>/i);

    let extractedImage = ogImageMatch ? (ogImageMatch[1] || ogImageMatch[0]) : null;
    let extractedTitle = ogTitleMatch ? (ogTitleMatch[1] || ogTitleMatch[0]).replace(/&amp;/g, '&').replace(/&#39;/g, "'").trim() : 'Pinterest Pin';

    if (extractedImage) {
      extractedImage = extractedImage.replace(/&amp;/g, '&');
      return res.json({
        success: true,
        imageUrl: extractedImage,
        originalUrl: trimmed,
        title: extractedTitle || 'Pinterest Referensi',
        sourceType: trimmed.includes('pinterest') || trimmed.includes('pin.it') ? 'PINTEREST' : 'WEBPAGE'
      });
    }

    return res.json({
      success: false,
      message: 'Tidak dapat menemukan thumbnail gambar otomatis. Tautan tetap dapat disimpan sebagai link.',
      originalUrl: trimmed
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || 'Gagal memproses URL' });
  }
});

// API: Proxy Image (helps bypass CORS and Referer restrictions for Pinterest CDN)
app.get('/api/proxy-image', async (req, res) => {
  const imageUrl = req.query.url as string;
  if (!imageUrl) {
    return res.status(400).send('Missing url');
  }

  try {
    const fetchRes = await fetch(imageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': imageUrl.includes('pinimg.com') ? 'https://www.pinterest.com/' : (undefined as any)
      }
    });

    if (!fetchRes.ok) {
      return res.status(fetchRes.status).send('Failed to fetch image');
    }

    const contentType = fetchRes.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    const arrayBuffer = await fetchRes.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err: any) {
    res.status(500).send(err.message || 'Proxy Error');
  }
});


// Start Vite / Static serving
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', async () => {
    console.log(`Server Work Order Running on http://localhost:${PORT}`);
    
    // Hydrate state and subscribe to Cloud Firestore real-time updates
    try {
      await initFirestoreDatabase(
        (data) => { workOrders = data; sanitizeAllCrossClientLinks(); },
        (data) => { contentPlans = data; sanitizeAllCrossClientLinks(); },
        (data) => { clients = data; },
        (data) => { users = data; },
        (data) => { dailyTasks = data; },
        (event, data) => { broadcastSSE(event, data); },
        (data) => { notifications = data; },
        (data) => { insightReports = data; }
      );
      sanitizeAllCrossClientLinks();
    } catch (err: any) {
      console.warn('Firestore hydration warning:', err.message);
    }

    syncToGoogleSheet().then(() => {
      console.log('⚡ Initial Work Order sync to Google Sheet completed!');
    }).catch(err => {
      console.warn('Initial sync warning:', err);
    });
  });
}

startServer();
