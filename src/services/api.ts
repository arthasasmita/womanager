import { WorkOrder, AppNotification, GoogleSheetsConfig, UserAccount, ContentPlanItem, ClientData, DailyTaskRecord, InsightReport, StorySlideItem } from '../types';

export const API_BASE = '/api';

/**
 * Robust fetch utility with automatic retries on 429 (Rate Exceeded) / 503 errors,
 * exponential backoff, and safe response parsing to prevent JSON parse crashes.
 */
export async function fetchWithRetry(url: string, options?: RequestInit, maxRetries = 3): Promise<any> {
  let attempt = 0;
  while (attempt < maxRetries) {
    attempt++;
    try {
      const res = await fetch(url, options);

      // Handle 429 Rate Exceeded or 503 Service Unavailable with exponential backoff & jitter
      if (res.status === 429 || res.status === 503) {
        if (attempt < maxRetries) {
          const delay = Math.min(1800, 250 * Math.pow(2, attempt) + Math.floor(Math.random() * 150));
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
      }

      const text = await res.text();
      let data: any;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        if (!res.ok) {
          throw new Error(`Server returned HTTP ${res.status}: ${text.slice(0, 120)}`);
        }
        throw new Error(`Invalid response format from server: ${text.slice(0, 120)}`);
      }

      if (!res.ok) {
        const errorMsg = data?.message || data?.error || `Request failed with status ${res.status}`;
        const err: any = new Error(errorMsg);
        err.status = res.status;
        err.data = data;
        throw err;
      }

      return data;
    } catch (err: any) {
      if (attempt >= maxRetries) {
        throw err;
      }
      const delay = Math.min(1800, 250 * Math.pow(2, attempt) + Math.floor(Math.random() * 150));
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export interface BootstrapData {
  workOrders: WorkOrder[];
  notifications: AppNotification[];
  sheetsConfig: GoogleSheetsConfig;
  users: UserAccount[];
  contentPlans: ContentPlanItem[];
  clients: ClientData[];
  dailyTasks?: DailyTaskRecord[];
  insightReports?: InsightReport[];
}

/**
 * Fetches all core collections in a single round-trip request.
 * This completely avoids concurrent request bursts that trigger reverse-proxy rate limits.
 */
export async function fetchBootstrapData(): Promise<BootstrapData | null> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/bootstrap`);
    if (json && json.success && json.data) {
      return json.data;
    }
    return null;
  } catch (err) {
    console.warn('fetchBootstrapData warning:', err);
    return null;
  }
}

export async function fetchClients(): Promise<ClientData[]> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/clients`);
    if (json && json.success) return json.data || [];
    return [];
  } catch (err) {
    console.warn('fetchClients warning:', err);
    return [];
  }
}

export async function createClient(data: {
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
  requesterRole?: string;
}): Promise<ClientData> {
  const json = await fetchWithRetry(`${API_BASE}/clients`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal menambahkan Klien/Perusahaan.');
  return json.data;
}

export async function updateClient(
  id: string,
  data: {
    name?: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
    password?: string;
    requesterRole?: string;
  }
): Promise<ClientData> {
  const json = await fetchWithRetry(`${API_BASE}/clients/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal memperbarui data Klien.');
  return json.data;
}

export async function deleteClient(id: string, requesterRole?: string): Promise<boolean> {
  const query = requesterRole ? `?requesterRole=${encodeURIComponent(requesterRole)}` : '';
  const json = await fetchWithRetry(`${API_BASE}/clients/${id}${query}`, {
    method: 'DELETE'
  });
  if (!json.success) throw new Error(json.message || 'Gagal menghapus data Klien.');
  return true;
}

export async function claimSingleWorkOrder(
  id: string,
  claimerName: string,
  claimerRole?: string,
  timeEstimate?: string
): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${id}/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ claimerName, claimerRole, timeEstimate })
  });
  if (!json.success) throw new Error(json.message || 'Gagal klaim Work Order');
  return json.data;
}

export const claimSpecificWorkOrder = claimSingleWorkOrder;

export async function updateWorkOrder(
  id: string,
  data: {
    clientName?: string;
    marketingName?: string;
    projectName?: string;
    category?: string;
    briefDetails?: string;
    targetDeadline?: string;
    priority?: string;
    initialTimeEstimate?: string;
    designerName?: string;
    editorName?: string;
    editorRole?: string;
    editorIsSuperAdmin?: boolean;
    orderType?: string;
    parentWorkOrderId?: string;
    parentWorkOrderTitle?: string;
    targetChildCount?: number;
    dependencies?: string[];
  }
): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal memperbarui Work Order.');
  return json.data;
}

export async function addWorkOrderDependency(targetId: string, prerequisiteId: string): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${targetId}/dependencies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prerequisiteId })
  });
  if (!json.success) throw new Error(json.message || 'Gagal menambahkan dependensi.');
  return json.data;
}

export async function removeWorkOrderDependency(targetId: string, prerequisiteId: string): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${targetId}/dependencies/${prerequisiteId}`, {
    method: 'DELETE'
  });
  if (!json.success) throw new Error(json.message || 'Gagal menghapus dependensi.');
  return json.data;
}

export async function updateWorkOrderDependencies(targetId: string, dependencies: string[]): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${targetId}/dependencies`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dependencies })
  });
  if (!json.success) throw new Error(json.message || 'Gagal memperbarui dependensi.');
  return json.data;
}

export const editWorkOrder = updateWorkOrder;

export async function resetSystemData(requester: {
  requesterRole?: string;
  isSuperAdmin?: boolean;
  requesterName?: string;
}): Promise<boolean> {
  const json = await fetchWithRetry(`${API_BASE}/system/reset-data`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requester)
  });
  if (!json.success) throw new Error(json.message || 'Gagal mereset data sistem.');
  return true;
}

export async function deleteWorkOrder(
  id: string, 
  requesterName?: string, 
  isSuperAdmin?: boolean,
  requesterRole?: string
): Promise<boolean> {
  const params = new URLSearchParams();
  if (requesterName) params.append('requesterName', requesterName);
  if (isSuperAdmin) params.append('isSuperAdmin', 'true');
  if (requesterRole) params.append('requesterRole', requesterRole);

  const url = `${API_BASE}/workorders/${id}${params.toString() ? `?${params.toString()}` : ''}`;
  const json = await fetchWithRetry(url, {
    method: 'DELETE'
  });
  if (!json.success) throw new Error(json.message || 'Gagal menghapus Work Order.');
  return true;
}

export function downloadDatabaseExcel() {
  window.open(`${API_BASE}/database/download-excel`, '_blank');
}

export async function loginUser(credentials: { username: string; password: string }): Promise<UserAccount> {
  const json = await fetchWithRetry(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials)
  });
  if (!json.success) throw new Error(json.message || 'Login gagal. Periksa username dan password.');
  return json.data;
}

export async function changeUserPassword(data: {
  userId: string;
  oldPassword?: string;
  newPassword: string;
}): Promise<UserAccount> {
  const json = await fetchWithRetry(`${API_BASE}/users/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal mengganti kata sandi.');
  return json.data;
}

export async function fetchUsers(): Promise<UserAccount[]> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/users`);
    if (json && json.success) return json.data || [];
    return [];
  } catch (err) {
    console.warn('fetchUsers warning:', err);
    return [];
  }
}

export async function createUser(data: {
  name: string;
  username: string;
  email?: string;
  contact?: string;
  address?: string;
  password?: string;
  role: string;
  isSuperAdmin?: boolean;
  title?: string;
  requesterUserId?: string;
  requesterRole?: string;
  requesterIsSuperAdmin?: boolean;
}): Promise<UserAccount> {
  const json = await fetchWithRetry(`${API_BASE}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal membuat akun pengguna baru.');
  return json.data;
}

export async function updateUser(
  id: string,
  data: {
    name?: string;
    username?: string;
    email?: string;
    contact?: string;
    address?: string;
    password?: string;
    role?: string;
    isSuperAdmin?: boolean;
    title?: string;
    requesterUserId?: string;
    requesterRole?: string;
    requesterIsSuperAdmin?: boolean;
  }
): Promise<UserAccount> {
  const json = await fetchWithRetry(`${API_BASE}/users/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal memperbarui data akun pengguna.');
  return json.data;
}

export async function deleteUser(id: string, requesterUserId?: string): Promise<boolean> {
  const query = requesterUserId ? `?requesterUserId=${encodeURIComponent(requesterUserId)}` : '';
  const json = await fetchWithRetry(`${API_BASE}/users/${id}${query}`, {
    method: 'DELETE'
  });
  if (!json.success) throw new Error(json.message || 'Gagal menghapus akun pengguna.');
  return true;
}

export async function fetchWorkOrders(): Promise<WorkOrder[]> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/workorders`);
    if (json && json.success) return json.data || [];
    return [];
  } catch (err) {
    console.warn('fetchWorkOrders warning:', err);
    return [];
  }
}

export async function createWorkOrder(data: {
  clientName: string;
  marketingName: string;
  projectName: string;
  category: string;
  briefDetails: string;
  targetDeadline: string;
  initialTimeEstimate?: string;
  priority: string;
  designerName?: string;
  linkedContentPlanId?: string;
  createdByName?: string;
  createdByRole?: string;
  createdById?: string;
  fileLink?: string;
  currentPreviewUrl?: string;
  orderType?: string;
  parentWorkOrderId?: string;
  parentWorkOrderTitle?: string;
  targetChildCount?: number;
}): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal membuat Work Order');
  return json.data;
}

export async function claimAutoQueue(designerName: string, timeEstimate?: string): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/claim-queue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ designerName, timeEstimate })
  });
  if (!json.success) throw new Error(json.message || 'Gagal auto-klaim Work Order');
  return json.data;
}

export async function submitDesignPreview(
  id: string,
  data: {
    previewUrl: string;
    fileLink?: string;
    designerNotes?: string;
    designerName?: string;
    designerTimeEstimate?: string;
    storySlides?: StorySlideItem[];
  }
): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${id}/submit-design`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal mengirim hasil desain');
  return json.data;
}

export async function submitApproval(
  id: string,
  data: {
    action: 'APPROVE' | 'REVISION';
    feedback?: string;
    clientFeedback?: string;
    reviewerName?: string;
    reviewerRole?: string;
  }
): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${id}/approval`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal memproses approval');
  return json.data;
}

export async function updateWorkOrderStatus(id: string, status: string, updatedBy?: string): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, updatedBy })
  });
  if (!json.success) throw new Error(json.message || 'Gagal mengubah status Work Order');
  return json.data;
}

export async function addComment(
  id: string,
  data: {
    author: string;
    role: string;
    text: string;
  }
): Promise<WorkOrder> {
  const json = await fetchWithRetry(`${API_BASE}/workorders/${id}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal menambahkan komentar');
  return json.data;
}

export async function fetchNotifications(): Promise<AppNotification[]> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/notifications`);
    if (json && json.success) return json.data || [];
    return [];
  } catch (err) {
    console.warn('fetchNotifications warning:', err);
    return [];
  }
}

export async function markNotificationsRead(): Promise<boolean> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/notifications/mark-read`, { method: 'POST' });
    return !!json?.success;
  } catch {
    return false;
  }
}

export async function fetchSheetsConfig(): Promise<GoogleSheetsConfig> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/sheets/config`);
    if (json && json.success) return json.data;
    throw new Error('Gagal memuat konfigurasi Google Sheets');
  } catch {
    return {
      spreadsheetId: '',
      sheetName: 'Work Orders',
      isConnected: false,
      autoSync: true
    };
  }
}

export async function updateSheetsConfig(config: Partial<GoogleSheetsConfig>): Promise<{ config: GoogleSheetsConfig; syncSuccess: boolean; message: string }> {
  const json = await fetchWithRetry(`${API_BASE}/sheets/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  });
  return {
    config: json.data,
    syncSuccess: json.syncSuccess,
    message: json.message
  };
}

export async function createAutomaticGoogleSheet(): Promise<{ spreadsheetId: string; spreadsheetUrl: string; message: string }> {
  const json = await fetchWithRetry(`${API_BASE}/sheets/create-sheet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  if (!json.success) throw new Error(json.message || 'Gagal membuat Google Sheet');
  return {
    spreadsheetId: json.spreadsheetId,
    spreadsheetUrl: json.spreadsheetUrl,
    message: json.message
  };
}

export async function forceSyncGoogleSheet(): Promise<{ lastSyncedAt: string; message: string }> {
  const json = await fetchWithRetry(`${API_BASE}/sheets/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  if (!json.success) throw new Error(json.message || 'Gagal sinkronisasi Google Sheets');
  return {
    lastSyncedAt: json.lastSyncedAt,
    message: json.message
  };
}

// Content Plan API
export async function fetchContentPlans(): Promise<ContentPlanItem[]> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/content-plans`);
    if (json && json.success) return json.data || [];
    return [];
  } catch (err) {
    console.warn('fetchContentPlans warning:', err);
    return [];
  }
}

export async function createContentPlan(data: Omit<ContentPlanItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<ContentPlanItem> {
  const json = await fetchWithRetry(`${API_BASE}/content-plans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal membuat Content Plan');
  return json.data;
}

export async function updateContentPlan(id: string, updates: Partial<ContentPlanItem>): Promise<ContentPlanItem> {
  const json = await fetchWithRetry(`${API_BASE}/content-plans/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates)
  });
  if (!json.success) throw new Error(json.message || 'Gagal memperbarui Content Plan');
  return json.data;
}

export async function deleteContentPlan(id: string): Promise<boolean> {
  const json = await fetchWithRetry(`${API_BASE}/content-plans/${id}`, {
    method: 'DELETE'
  });
  if (!json.success) throw new Error(json.message || 'Gagal menghapus Content Plan');
  return true;
}

// Daily Tasks API
export async function fetchDailyTasks(params?: { userId?: string; date?: string; startDate?: string; endDate?: string }): Promise<DailyTaskRecord[]> {
  try {
    const query = new URLSearchParams();
    if (params?.userId) query.append('userId', params.userId);
    if (params?.date) query.append('date', params.date);
    if (params?.startDate) query.append('startDate', params.startDate);
    if (params?.endDate) query.append('endDate', params.endDate);

    const queryString = query.toString() ? `?${query.toString()}` : '';
    const json = await fetchWithRetry(`${API_BASE}/daily-tasks${queryString}`);
    if (json && json.success) return json.data || [];
    return [];
  } catch (err) {
    console.warn('fetchDailyTasks warning:', err);
    return [];
  }
}

export async function saveDailyTaskRecord(record: {
  userId: string;
  userName: string;
  userRole: string;
  date: string;
  templateTasks: Record<number, { completed: boolean; notes: string; completedAt?: string }>;
  customTasks: any[];
}): Promise<DailyTaskRecord> {
  const json = await fetchWithRetry(`${API_BASE}/daily-tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record)
  });
  if (!json.success) throw new Error(json.message || 'Gagal menyimpan checklist tugas harian');
  return json.data;
}

// AI Generator API for Designer, Content Creator, and Marketing
export async function generateAiContent(payload: {
  prompt: string;
  role: string;
  category?: string;
  topic?: string;
}): Promise<{ result: string }> {
  const json = await fetchWithRetry(`${API_BASE}/ai/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!json.success) throw new Error(json.message || 'Gagal menghasilkan konten AI');
  return json.data;
}

// Insight Reports API
export async function fetchInsightReports(): Promise<InsightReport[]> {
  try {
    const json = await fetchWithRetry(`${API_BASE}/insights`);
    if (json && json.success) return json.data || [];
    return [];
  } catch (err) {
    console.warn('fetchInsightReports warning:', err);
    return [];
  }
}

export async function createInsightReport(data: Partial<InsightReport>): Promise<InsightReport> {
  const json = await fetchWithRetry(`${API_BASE}/insights`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!json.success) throw new Error(json.message || 'Gagal membuat laporan insight.');
  return json.data;
}

export async function updateInsightReport(id: string, updates: Partial<InsightReport>): Promise<InsightReport> {
  const json = await fetchWithRetry(`${API_BASE}/insights/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates)
  });
  if (!json.success) throw new Error(json.message || 'Gagal memperbarui laporan insight.');
  return json.data;
}

export async function deleteInsightReport(id: string): Promise<boolean> {
  const json = await fetchWithRetry(`${API_BASE}/insights/${id}`, {
    method: 'DELETE'
  });
  if (!json.success) throw new Error(json.message || 'Gagal menghapus laporan insight.');
  return true;
}

export async function syncInsightReports(): Promise<InsightReport[]> {
  const json = await fetchWithRetry(`${API_BASE}/insights/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  if (!json.success) throw new Error(json.message || 'Gagal sinkronisasi laporan insight.');
  return json.data || [];
}

export async function resolveImageUrl(url: string): Promise<{ success: boolean; imageUrl?: string; originalUrl?: string; title?: string; message?: string }> {
  try {
    const res = await fetch(`${API_BASE}/resolve-image-url?url=${encodeURIComponent(url)}`);
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { success: false, message: err.message || 'Gagal memproses preview gambar' };
  }
}

export function getSafeImageUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const clean = url.trim();
  if (!clean) return '';
  if (clean.startsWith('data:') || clean.startsWith('blob:')) return clean;
  // If Pinterest pin image or external image, we can return direct url but if it fails onError will proxy
  return clean;
}

export async function exportJsonDatabase(): Promise<any> {
  const json = await fetchWithRetry(`${API_BASE}/database/export-json`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' }
  });
  if (!json.success) throw new Error(json.message || 'Gagal mengambil backup database JSON.');
  return json.data;
}

export async function importJsonDatabase(backupPayload: any, mode: 'merge' | 'replace' = 'merge'): Promise<{ success: boolean; message: string; stats: any }> {
  const json = await fetchWithRetry(`${API_BASE}/database/import-json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ backupPayload, mode })
  });
  if (!json.success) throw new Error(json.message || 'Gagal mengimpor database JSON.');
  return json;
}


