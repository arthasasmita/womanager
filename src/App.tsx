import React, { useState, useEffect, useMemo } from 'react';
import { 
  fetchBootstrapData,
  fetchWorkOrders, 
  createWorkOrder, 
  updateWorkOrder,
  deleteWorkOrder,
  claimAutoQueue, 
  claimSingleWorkOrder,
  submitDesignPreview, 
  submitApproval, 
  updateWorkOrderStatus,
  addComment, 
  fetchNotifications, 
  markNotificationsRead, 
  fetchSheetsConfig, 
  updateSheetsConfig, 
  createAutomaticGoogleSheet, 
  forceSyncGoogleSheet,
  fetchUsers,
  createUser,
  updateUser,
  deleteUser,
  changeUserPassword,
  fetchClients,
  createClient,
  updateClient,
  deleteClient,
  fetchContentPlans,
  createContentPlan,
  updateContentPlan,
  deleteContentPlan,
  fetchInsightReports,
  createInsightReport,
  updateInsightReport,
  deleteInsightReport,
  syncInsightReports
} from './services/api';
import { WorkOrder, AppNotification, GoogleSheetsConfig, UserRole, WorkOrderStatus, PriorityLevel, DesignCategory, UserAccount, INITIAL_SUPERADMIN, ContentPlanItem, ContentPlanLinkItem, ClientData, InsightReport } from './types';
import { Header } from './components/Header';
import { KanbanBoard } from './components/KanbanBoard';
import { TableView } from './components/TableView';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { ContentPlanView } from './components/ContentPlanView';
import { DailyTaskView } from './components/DailyTaskView';
import { TimelineView } from './components/TimelineView';
import { DesignerWorkloadChart } from './components/DesignerWorkloadChart';
import { DependencyMapper } from './components/DependencyMapper';
import { InsightsView } from './components/InsightsView';
import { InsightReportModal } from './components/InsightReportModal';
import { CreateWorkOrderModal } from './components/CreateWorkOrderModal';
import { ApprovalFormModal } from './components/ApprovalFormModal';
import { SubmitDesignModal } from './components/SubmitDesignModal';
import { AutoPickQueueModal } from './components/AutoPickQueueModal';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import { WorkOrderDetailModal } from './components/WorkOrderDetailModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { LoginModal } from './components/LoginModal';
import { exportDatabaseToExcel } from './lib/excelExport';
import { UserManagementModal } from './components/UserManagementModal';
import { ClientManagementModal } from './components/ClientManagementModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { DatabaseBackupModal } from './components/DatabaseBackupModal';
import { isMatchingClient, isWorkOrderLinkedToPlan } from './lib/clientUtils';
import { Search, Filter, RefreshCw, Sparkles, Layers, CheckCircle2, Bell, Radio, ShieldCheck, UserCheck, KeyRound, LogOut } from 'lucide-react';

export default function App() {
  // User Authentication State (Mandatory login before dashboard)
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    const saved = localStorage.getItem('designflow_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id) return parsed;
      } catch (e) {
        return null;
      }
    }
    return null; // Require login first
  });

  // Primary App Data States
  const [usersList, setUsersList] = useState<UserAccount[]>([INITIAL_SUPERADMIN]);
  const [clients, setClients] = useState<ClientData[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [contentPlans, setContentPlans] = useState<ContentPlanItem[]>([]);
  const [insightReports, setInsightReports] = useState<InsightReport[]>([]);
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsConfig>({
    spreadsheetId: '',
    sheetName: 'Work Orders',
    isConnected: false,
    autoSync: true
  });

  // UI Control States
  const [currentRole, setCurrentRole] = useState<UserRole>(currentUser?.role || 'SUPERVISOR');
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
  const [isDatabaseBackupModalOpen, setIsDatabaseBackupModalOpen] = useState(false);

  // Keep currentRole in sync with currentUser when user logs in and redirect to table
  const handleUserLogin = (user: UserAccount) => {
    setCurrentUser(user);
    setCurrentRole(user.role);
    setActiveView('table'); // Direct directly to Work Order Table on every login
    localStorage.setItem('designflow_user', JSON.stringify(user));
    setToastAlert({
      title: `Selamat Datang, ${user.name}!`,
      msg: `Anda login sebagai ${user.title} (${user.isSuperAdmin ? 'SUPER ADMIN - Akses Penuh' : user.role}). Langsung diarahkan ke Tabel Work Order.`
    });
    setTimeout(() => setToastAlert(null), 4000);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('designflow_user');
  };

  const handleSavePassword = async (oldPassword: string, newPassword: string) => {
    if (!currentUser) return;
    const updated = await changeUserPassword({
      userId: currentUser.id,
      oldPassword,
      newPassword
    });
    setCurrentUser(updated);
    localStorage.setItem('designflow_user', JSON.stringify(updated));
    setToastAlert({
      title: 'Kata Sandi Diperbarui',
      msg: 'Kata sandi akun Anda berhasil diperbarui!'
    });
    setTimeout(() => setToastAlert(null), 4000);
  };
  const [activeView, setActiveView] = useState<'kanban' | 'table' | 'timeline' | 'workload' | 'dependency' | 'analytics' | 'content_plan' | 'daily_task' | 'insights'>('table');
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [selectedPriorityFilter, setSelectedPriorityFilter] = useState<string>('ALL');
  const [selectedOrderTypeFilter, setSelectedOrderTypeFilter] = useState<string>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'MY_ORDERS' | 'ALL'>('MY_ORDERS');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Modals States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingWorkOrder, setEditingWorkOrder] = useState<WorkOrder | null>(null);
  const [createModalInitialData, setCreateModalInitialData] = useState<any>(null);
  const [isAutoPickModalOpen, setIsAutoPickModalOpen] = useState(false);
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState(false);
  const [isUserManagementModalOpen, setIsUserManagementModalOpen] = useState(false);
  const [isClientManagementModalOpen, setIsClientManagementModalOpen] = useState(false);
  const [isInsightModalOpen, setIsInsightModalOpen] = useState(false);
  const [selectedInsightReport, setSelectedInsightReport] = useState<InsightReport | null>(null);

  const [selectedWOForApproval, setSelectedWOForApproval] = useState<WorkOrder | null>(null);
  const [selectedWOForSubmitDesign, setSelectedWOForSubmitDesign] = useState<WorkOrder | null>(null);
  const [selectedWOForDetails, setSelectedWOForDetails] = useState<WorkOrder | null>(null);

  // Toast Notification Message
  const [toastAlert, setToastAlert] = useState<{ title: string; msg: string } | null>(null);

  // Client Management Handlers
  const handleAddClient = async (data: {
    name: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
  }) => {
    const newClient = await createClient({
      ...data,
      requesterRole: currentRole
    });
    setClients(prev => [...prev.filter(c => c.id !== newClient.id), newClient]);
    setToastAlert({
      title: 'Klien & Akun Berhasil Dibuat',
      msg: `Klien "${newClient.name}" telah terdaftar & akun user CLIENT (Password: 123) otomatis dibuat.`
    });
    setTimeout(() => setToastAlert(null), 4000);
  };

  const handleUpdateClient = async (id: string, data: {
    name?: string;
    contactPerson?: string;
    email?: string;
    phone?: string;
    address?: string;
    notes?: string;
    password?: string;
  }) => {
    const updated = await updateClient(id, {
      ...data,
      requesterRole: currentRole
    });
    setClients(prev => prev.map(c => c.id === id ? updated : c));
    setToastAlert({
      title: 'Data Klien Diperbarui',
      msg: `Data Klien "${updated.name}" & PIC berhasil diperbarui.`
    });
    setTimeout(() => setToastAlert(null), 4000);
  };

  const handleDeleteClient = async (id: string) => {
    await deleteClient(id, currentRole);
    setClients(prev => prev.filter(c => c.id !== id));
    setToastAlert({
      title: 'Klien Dihapus',
      msg: 'Data klien & akun user terhubung berhasil dihapus.'
    });
    setTimeout(() => setToastAlert(null), 4000);
  };

  // User Handlers
  const handleCreateUser = async (userData: {
    name: string;
    username: string;
    email?: string;
    contact?: string;
    address?: string;
    password?: string;
    role: UserRole;
    isSuperAdmin?: boolean;
    title?: string;
  }) => {
    const newUser = await createUser({
      ...userData,
      requesterUserId: currentUser?.id || currentUser?.username || 'user-artha-01',
      requesterRole: currentUser?.role || 'SUPERVISOR',
      requesterIsSuperAdmin: !!(currentUser?.isSuperAdmin || currentUser?.role === 'SUPERVISOR')
    });
    setUsersList(prev => [...prev.filter(u => u.id !== newUser.id), newUser]);
    return newUser;
  };

  const handleUpdateUser = async (id: string, userData: any) => {
    const updated = await updateUser(id, {
      ...userData,
      requesterUserId: currentUser?.id || currentUser?.username || 'user-artha-01',
      requesterRole: currentUser?.role || 'SUPERVISOR',
      requesterIsSuperAdmin: !!(currentUser?.isSuperAdmin || currentUser?.role === 'SUPERVISOR')
    });
    setUsersList(prev => prev.map(u => (u.id === id || u.id === updated.id || u.username === updated.username) ? updated : u));
    if (currentUser?.id === id || currentUser?.id === updated.id || currentUser?.username === updated.username) {
      setCurrentUser(updated);
      localStorage.setItem('designflow_user', JSON.stringify(updated));
    }
    return updated;
  };

  const handleDeleteUser = async (id: string) => {
    await deleteUser(id, currentUser?.id || currentUser?.username || 'user-artha-01');
    setUsersList(prev => prev.filter(u => u.id !== id));
    return true;
  };

  // Content Plan Handlers
  const handleAddContentPlan = async (data: Omit<ContentPlanItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const newPlan = await createContentPlan(data);
    setContentPlans((prev) => {
      if (prev.some((p) => p.id === newPlan.id)) return prev;
      return [newPlan, ...prev];
    });
    setToastAlert({ title: 'Jadwal Konten Dibuat', msg: `Konten "${newPlan.titleTopic}" berhasil ditambahkan ke kalender.` });
    setTimeout(() => setToastAlert(null), 4000);
  };

  const handleUpdateContentPlan = async (id: string, updates: Partial<ContentPlanItem>) => {
    const updated = await updateContentPlan(id, updates);
    setContentPlans((prev) => prev.map((item) => (item.id === id ? updated : item)));
  };

  const handleDeleteContentPlan = async (id: string) => {
    await deleteContentPlan(id);
    setContentPlans((prev) => prev.filter((item) => item.id !== id));
    setToastAlert({ title: 'Jadwal Konten Dihapus', msg: 'Jadwal konten berhasil dihapus.' });
    setTimeout(() => setToastAlert(null), 4000);
  };

  const handleRequestDesignFromContentPlan = (plan: ContentPlanItem) => {
    const formattedLinks = (plan.links && plan.links.length > 0)
      ? plan.links.map(l => typeof l === 'string' ? `• ${l}` : `• ${l.title ? l.title + ': ' : ''}${l.url}`).join('\n')
      : (plan.link ? `• ${plan.link}` : '-');

    const imageRefText = (plan.imageReferences && plan.imageReferences.length > 0)
      ? `\n\nLampiran Referensi Gambar (${plan.imageReferences.length} item terlampir di Rencana Konten)`
      : '';

    const normalizedLinks: ContentPlanLinkItem[] = (plan.links && plan.links.length > 0)
      ? plan.links.map((l, i) => typeof l === 'string' ? { id: `link-${i}`, title: `Link ${i + 1}`, url: l } : l)
      : (plan.link ? [{ id: 'link-0', title: 'Link Utama Konten', url: plan.link }] : []);

    const primaryFileLink = normalizedLinks.length > 0 ? normalizedLinks[0].url : plan.link;
    const primaryPreviewUrl = plan.imageReferences && plan.imageReferences.length > 0 ? plan.imageReferences[0] : undefined;

    setCreateModalInitialData({
      clientName: plan.clientName,
      marketingName: currentUser?.name || 'Content Creator',
      projectName: `[${plan.platform}] ${plan.titleTopic}`,
      category: plan.format.includes('Video') ? 'Video & Motion Graphic' : 'Social Media Post',
      briefDetails: `[Rencana Konten: ${plan.id}]\nPlatform: ${plan.platform}\nPilar: ${plan.pillar}\nFormat: ${plan.format}\nTanggal Rilis: ${plan.publishDate}\nTopik: ${plan.titleTopic}\n\nCatatan / Konsep Brief:\n${plan.notes || 'Sesuai konsep content plan.'}\n\nLink Asset / Referensi:\n${formattedLinks}${imageRefText}`,
      priority: 'HIGH',
      sourcePlanId: plan.id,
      assetLinks: normalizedLinks,
      referenceImages: plan.imageReferences || [],
      fileLink: primaryFileLink || undefined,
      currentPreviewUrl: primaryPreviewUrl || undefined
    });
    setIsCreateModalOpen(true);
  };

  const handleFastCreateWorkOrderFromPlan = async (plan: ContentPlanItem) => {
    try {
      const defaultDeadline = new Date(new Date(plan.publishDate).getTime() - 24 * 3600 * 1000);
      const deadlineIso = (defaultDeadline > new Date() ? defaultDeadline : new Date(Date.now() + 2 * 24 * 3600 * 1000)).toISOString();
      
      const formattedLinks = (plan.links && plan.links.length > 0)
        ? plan.links.map(l => typeof l === 'string' ? `• ${l}` : `• ${l.title ? l.title + ': ' : ''}${l.url}`).join('\n')
        : (plan.link ? `• ${plan.link}` : '-');

      const imageRefText = (plan.imageReferences && plan.imageReferences.length > 0)
        ? `\n\nLampiran Referensi Gambar (${plan.imageReferences.length} item terlampir di Rencana Konten)`
        : '';

      const normalizedLinks: ContentPlanLinkItem[] = (plan.links && plan.links.length > 0)
        ? plan.links.map((l, i) => typeof l === 'string' ? { id: `link-${i}`, title: `Link ${i + 1}`, url: l } : l)
        : (plan.link ? [{ id: 'link-0', title: 'Link Utama Konten', url: plan.link }] : []);

      const primaryFileLink = normalizedLinks.length > 0 ? normalizedLinks[0].url : plan.link;
      const primaryPreviewUrl = plan.imageReferences && plan.imageReferences.length > 0 ? plan.imageReferences[0] : undefined;

      const newWo = await createWorkOrder({
        clientName: plan.clientName,
        marketingName: currentUser?.name || 'Content Creator',
        createdByName: currentUser?.name || plan.createdByName || 'Content Creator',
        createdByRole: currentUser?.role || 'CONTENT_CREATOR',
        createdById: currentUser?.id,
        projectName: `[${plan.platform}] ${plan.titleTopic}`,
        category: plan.format.includes('Video') ? 'Video & Motion Graphic' : 'Social Media Post',
        briefDetails: `[Rencana Konten: ${plan.id}]\nPlatform: ${plan.platform}\nPilar: ${plan.pillar}\nFormat: ${plan.format}\nTanggal Rilis: ${plan.publishDate}\nTopik: ${plan.titleTopic}\n\nCatatan / Konsep Brief:\n${plan.notes || 'Sesuai konsep content plan.'}\n\nLink Asset / Referensi:\n${formattedLinks}${imageRefText}`,
        targetDeadline: deadlineIso,
        initialTimeEstimate: '1-2 Hari Kerja',
        priority: 'HIGH',
        linkedContentPlanId: plan.id,
        assetLinks: normalizedLinks,
        referenceImages: plan.imageReferences || [],
        fileLink: primaryFileLink || undefined,
        currentPreviewUrl: primaryPreviewUrl || undefined
      } as any);

      setWorkOrders((prev) => [newWo, ...prev.filter(w => w.id !== newWo.id)]);
      await handleUpdateContentPlan(plan.id, { linkedWorkOrderId: newWo.id });
      
      setToastAlert({
        title: 'Work Order Otomatis Dibuat!',
        msg: `Work Order #${newWo.id} berhasil dibuat khusus untuk konten "${plan.titleTopic}" & masuk ke Antrian Desain.`
      });
      setTimeout(() => setToastAlert(null), 5000);
    } catch (err: any) {
      setToastAlert({
        title: 'Gagal Membuat Work Order',
        msg: err.message || 'Terjadi kesalahan sistem saat membuat Work Order.'
      });
      setTimeout(() => setToastAlert(null), 4000);
    }
  };

  // Initial Load with single-request bootstrap to prevent reverse-proxy rate limiting
  const loadData = async () => {
    try {
      const bootstrap = await fetchBootstrapData();
      if (bootstrap) {
        if (bootstrap.workOrders) setWorkOrders(bootstrap.workOrders);
        if (bootstrap.notifications) setNotifications(bootstrap.notifications);
        if (bootstrap.sheetsConfig) setSheetsConfig(bootstrap.sheetsConfig);
        if (bootstrap.contentPlans) setContentPlans(bootstrap.contentPlans);
        if (bootstrap.users && bootstrap.users.length > 0) setUsersList(bootstrap.users);
        if (bootstrap.clients) setClients(bootstrap.clients);
        if (bootstrap.insightReports) setInsightReports(bootstrap.insightReports);
      }
    } catch (err) {
      console.warn('Bootstrap data fetch warning, falling back to sequential fetch:', err);
    }

    // Resilient fallback (staggered to avoid rate limiting)
    try {
      const wos = await fetchWorkOrders();
      setWorkOrders(wos);
      const notifs = await fetchNotifications();
      setNotifications(notifs);
      const sheets = await fetchSheetsConfig();
      setSheetsConfig(sheets);
      const fetchedUsers = await fetchUsers();
      if (fetchedUsers && fetchedUsers.length > 0) setUsersList(fetchedUsers);
      const plans = await fetchContentPlans();
      if (plans) setContentPlans(plans);
      const fetchedClients = await fetchClients();
      if (fetchedClients) setClients(fetchedClients);
      const fetchedInsights = await fetchInsightReports();
      if (fetchedInsights) setInsightReports(fetchedInsights);
    } catch (fallbackErr) {
      console.error('Data loading error:', fallbackErr);
    }
  };

  useEffect(() => {
    loadData();

    // Setup SSE EventSource for Real-time push updates
    const eventSource = new EventSource('/api/events');

    eventSource.addEventListener('connected', () => {
      setIsRealtimeConnected(true);
    });

    eventSource.addEventListener('notification', (e: MessageEvent) => {
      try {
        const notif: AppNotification = JSON.parse(e.data);
        setNotifications((prev) => [notif, ...prev]);
        setToastAlert({ title: notif.title, msg: notif.message });
        setTimeout(() => setToastAlert(null), 5000);
      } catch (err) {
        console.error('SSE Notification error:', err);
      }
    });

    eventSource.addEventListener('workOrdersUpdated', (e: MessageEvent) => {
      try {
        const updatedWos: WorkOrder[] = JSON.parse(e.data);
        setWorkOrders(updatedWos);
      } catch (err) {
        console.error('SSE WorkOrders error:', err);
      }
    });

    eventSource.addEventListener('usersUpdated', (e: MessageEvent) => {
      try {
        const updatedUsers: UserAccount[] = JSON.parse(e.data);
        setUsersList(updatedUsers);
        setCurrentUser((prevUser) => {
          if (!prevUser) return null;
          const matched = updatedUsers.find(u => u.id === prevUser.id || (u.username && u.username.toLowerCase() === prevUser.username?.toLowerCase()));
          if (matched) {
            localStorage.setItem('designflow_user', JSON.stringify(matched));
            return matched;
          }
          return prevUser;
        });
      } catch (err) {
        console.error('SSE Users error:', err);
      }
    });

    eventSource.addEventListener('clientsUpdated', (e: MessageEvent) => {
      try {
        const updatedClients: ClientData[] = JSON.parse(e.data);
        setClients(updatedClients);
      } catch (err) {
        console.error('SSE Clients error:', err);
      }
    });

    eventSource.addEventListener('contentPlansUpdated', (e: MessageEvent) => {
      try {
        const updatedPlans: ContentPlanItem[] = JSON.parse(e.data);
        setContentPlans(updatedPlans);
      } catch (err) {
        console.error('SSE ContentPlans error:', err);
      }
    });

    eventSource.addEventListener('insightReportsUpdated', (e: MessageEvent) => {
      try {
        const updatedReports: InsightReport[] = JSON.parse(e.data);
        setInsightReports(updatedReports);
      } catch (err) {
        console.error('SSE InsightReports error:', err);
      }
    });

    eventSource.onerror = () => {
      setIsRealtimeConnected(false);
    };

    return () => {
      eventSource.close();
    };
  }, []);

  // Ensure CLIENT users are always restricted to Table view, CLIENT cannot view unpermitted screens, and scopeFilter is properly defaulted
  useEffect(() => {
    if (currentUser?.role === 'CLIENT' && activeView !== 'table') {
      setActiveView('table');
    } else if (currentUser?.role === 'MARKETING' && activeView === 'content_plan') {
      setActiveView('kanban');
    } else if (!currentUser?.isSuperAdmin && (activeView === 'timeline' || activeView === 'workload' || activeView === 'dependency')) {
      setActiveView('table');
    }
    if (currentUser?.role === 'CLIENT' && scopeFilter !== 'MY_ORDERS') {
      setScopeFilter('MY_ORDERS');
    }
  }, [currentUser, activeView, scopeFilter]);

  // Base list of work orders scoped to current user/role
  const baseScopedWorkOrders = useMemo(() => {
    return workOrders.filter((wo) => {
      // Super Admin sees all orders
      if (currentUser?.isSuperAdmin) {
        if (scopeFilter === 'MY_ORDERS') {
          // Super Admin viewing MY_ORDERS
          const cleanUser = currentUser.name.toLowerCase().replace(/\(.*?\)/g, '').trim();
          const cleanClient = (wo.clientName || '').toLowerCase().replace(/\(.*?\)/g, '').trim();
          const cleanMarketing = (wo.marketingName || '').toLowerCase().trim();
          const designerName = (wo.designerName || '').toLowerCase().trim();
          return (
            cleanClient.includes(cleanUser) ||
            cleanMarketing.includes(cleanUser) ||
            designerName.includes(cleanUser)
          );
        }
        return true;
      }

      // CLIENT ROLE: isolated to their client name / company / username
      if (currentUser?.role === 'CLIENT') {
        const cleanUser = (currentUser.companyName || currentUser.name || '').toLowerCase().replace(/\(.*?\)/g, '').trim();
        const cleanClient = (wo.clientName || '').toLowerCase().replace(/\(.*?\)/g, '').trim();
        const userTokens = cleanUser.split(' ').filter((t) => t.length >= 2 && t !== 'klien' && t !== 'client' && t !== 'pt' && t !== 'cv');
        const matchesClient =
          userTokens.some((tok) => cleanClient.includes(tok) || tok.includes(cleanClient)) ||
          cleanClient.includes(cleanUser) ||
          cleanUser.includes(cleanClient) ||
          (currentUser.username && (cleanClient.includes(currentUser.username.toLowerCase()) || currentUser.username.toLowerCase().includes(cleanClient)));
        return matchesClient;
      }

      // MARKETING ROLE: Can view own orders or all orders
      if (currentUser?.role === 'MARKETING') {
        if (scopeFilter === 'ALL') {
          return true;
        }
        const cleanUser = currentUser.name.toLowerCase().trim();
        const cleanMarketing = (wo.marketingName || '').toLowerCase().trim();
        const userTokens = cleanUser.split(' ').filter((t) => t.length > 2);
        const matchesMarketing =
          userTokens.some((tok) => cleanMarketing.includes(tok)) ||
          cleanMarketing.includes(cleanUser) ||
          cleanUser.includes(cleanMarketing) ||
          (currentUser.username && wo.marketingName?.toLowerCase().includes(currentUser.username.toLowerCase()));
        return matchesMarketing;
      }

      // CONTENT CREATOR ROLE:
      // Can toggle between "Order Konten Saya" (focused view) and "Semua Order".
      // When MY_ORDERS is selected, shows orders created by this creator, linked to their content plans, comments, or unassigned queues.
      if (currentUser?.role === 'CONTENT_CREATOR') {
        if (scopeFilter === 'ALL') {
          return true;
        }

        const cleanUser = currentUser.name.toLowerCase().trim();
        const cleanUsername = (currentUser.username || '').toLowerCase().trim();
        const cleanMarketing = (wo.marketingName || '').toLowerCase().trim();
        const designerName = (wo.designerName || '').toLowerCase().trim();
        const createdByName = (wo.createdByName || '').toLowerCase().trim();
        const userTokens = cleanUser.split(' ').filter((t) => t.length > 2);

        // Find orders created by or assigned to this creator
        const isMyDirectOrder =
          wo.createdById === currentUser.id ||
          createdByName === cleanUser ||
          cleanMarketing === cleanUser ||
          designerName === cleanUser ||
          userTokens.some((tok) => createdByName.includes(tok) || cleanMarketing.includes(tok) || designerName.includes(tok)) ||
          (cleanUsername && (cleanMarketing.includes(cleanUsername) || createdByName.includes(cleanUsername) || designerName.includes(cleanUsername)));

        // Linked to specific content plan matching user
        const isLinkedToMyContentPlan = !!(
          wo.linkedContentPlanId ||
          (wo.briefDetails && (
            wo.briefDetails.toLowerCase().includes('[rencana konten:') ||
            wo.briefDetails.toLowerCase().includes(cleanUser) ||
            (cleanUsername && wo.briefDetails.toLowerCase().includes(cleanUsername))
          ))
        );

        // Interaction in comments by this creator
        const hasCreatorInteraction = wo.comments?.some((c) =>
          c.author && (c.author.toLowerCase().trim() === cleanUser || (cleanUsername && c.author.toLowerCase().includes(cleanUsername)))
        );

        // Open unassigned queue
        const isUnassignedQueue =
          wo.status === 'QUEUE' &&
          (!wo.designerName || wo.designerName === 'Belum Diambil' || wo.designerName.trim() === '');

        return isMyDirectOrder || isLinkedToMyContentPlan || hasCreatorInteraction || isUnassignedQueue;
      }

      // DESIGNER role when MY_ORDERS is selected
      if (scopeFilter === 'MY_ORDERS' && currentUser?.role === 'DESIGNER') {
        const cleanUser = currentUser.name.toLowerCase().trim();
        const designerName = (wo.designerName || '').toLowerCase().trim();
        const userTokens = cleanUser.split(' ').filter((t) => t.length > 2);

        const isMyTask =
          designerName.length > 0 &&
          (userTokens.some((tok) => designerName.includes(tok)) ||
            designerName.includes(cleanUser) ||
            cleanUser.includes(designerName) ||
            (currentUser.username && designerName.includes(currentUser.username.toLowerCase())));

        const isUnassignedQueue =
          wo.status === 'QUEUE' &&
          (!wo.designerName || wo.designerName === 'Belum Diambil' || wo.designerName.trim() === '');

        return isMyTask || isUnassignedQueue;
      }

      return true;
    });
  }, [workOrders, currentUser, scopeFilter]);

  // Filtered Work Orders list for UI display (Search & Dropdown filters applied on baseScopedWorkOrders)
  const filteredWorkOrders = useMemo(() => {
    return baseScopedWorkOrders.filter((wo) => {
      // Search
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        wo.projectName.toLowerCase().includes(query) ||
        wo.clientName.toLowerCase().includes(query) ||
        wo.id.toLowerCase().includes(query) ||
        wo.marketingName.toLowerCase().includes(query) ||
        (wo.designerName && wo.designerName.toLowerCase().includes(query));

      // Status Filter
      const matchesStatus =
        selectedStatusFilter === 'ALL' || wo.status === selectedStatusFilter;

      // Category Filter
      const matchesCategory =
        selectedCategoryFilter === 'ALL' || wo.category === selectedCategoryFilter;

      // Priority Filter
      const matchesPriority =
        selectedPriorityFilter === 'ALL' || wo.priority === selectedPriorityFilter;

      // Order Type Filter (STANDARD, PARENT, CHILD)
      const matchesOrderType =
        selectedOrderTypeFilter === 'ALL' ||
        (selectedOrderTypeFilter === 'STANDARD' && (!wo.orderType || wo.orderType === 'STANDARD')) ||
        wo.orderType === selectedOrderTypeFilter;

      return matchesSearch && matchesStatus && matchesCategory && matchesPriority && matchesOrderType;
    });
  }, [baseScopedWorkOrders, searchQuery, selectedStatusFilter, selectedCategoryFilter, selectedPriorityFilter, selectedOrderTypeFilter]);

  // Handlers
  const handleCreateOrUpdateWorkOrder = async (data: any) => {
    if (editingWorkOrder) {
      const isSuper = currentUser?.isSuperAdmin || currentUser?.role === 'SUPERVISOR';
      const updated = await updateWorkOrder(editingWorkOrder.id, {
        ...data,
        editorName: currentUser?.name,
        editorRole: currentUser?.role,
        editorIsSuperAdmin: isSuper
      });
      setWorkOrders((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      if (selectedWOForDetails?.id === updated.id) {
        setSelectedWOForDetails(updated);
      }
      setToastAlert({
        title: 'Work Order Diperbarui!',
        msg: `Work order ${updated.id} berhasil diperbarui (Revisi/Edit #${updated.editCount || 1}).`
      });
      setEditingWorkOrder(null);
    } else {
      const newWo = await createWorkOrder({
        ...data,
        createdByName: currentUser?.name || data.marketingName,
        createdByRole: currentUser?.role || 'MARKETING',
        createdById: currentUser?.id
      });
      // Deduplicate on creation to prevent double order UI rendering before SSE
      setWorkOrders((prev) => [newWo, ...prev.filter(w => w.id !== newWo.id)]);
      
      // Auto-link back to content plan if created from content plan
      const match = data.briefDetails?.match(/\[Rencana Konten:\s*(CP-[\w-]+)\]/);
      const planId = data.linkedContentPlanId || (match ? match[1] : null);
      if (planId) {
        handleUpdateContentPlan(planId, { linkedWorkOrderId: newWo.id }).catch(console.error);
      }

      if (selectedStatusFilter !== 'ALL') {
        setSelectedStatusFilter('ALL');
      }
      setToastAlert({
        title: 'Work Order Berhasil Dibuat!',
        msg: `${newWo.id} telah masuk ke kolom Antrian (QUEUE). Silakan klaim antrian atau pantau progres pengerjaannya oleh Desainer.`
      });
    }
    setTimeout(() => setToastAlert(null), 5000);
  };

  const handleEditWorkOrder = (wo: WorkOrder) => {
    setEditingWorkOrder(wo);
    setIsCreateModalOpen(true);
  };

  const handleDeleteWorkOrder = async (id: string) => {
    try {
      const isSuper = !!(currentUser?.isSuperAdmin || currentUser?.role === 'SUPERVISOR');
      await deleteWorkOrder(id, currentUser?.name, isSuper, currentUser?.role);
      setWorkOrders((prev) => prev.filter((w) => w.id !== id));
      if (selectedWOForDetails?.id === id) {
        setSelectedWOForDetails(null);
      }
      setToastAlert({
        title: 'Work Order Dihapus',
        msg: `Work Order ${id} berhasil dihapus dari sistem.`
      });
      setTimeout(() => setToastAlert(null), 4000);
    } catch (err: any) {
      setToastAlert({
        title: 'Gagal Menghapus Work Order',
        msg: err.message || 'Terjadi kesalahan saat menghapus Work Order.'
      });
      setTimeout(() => setToastAlert(null), 5000);
    }
  };

  const syncLocalContentPlans = (wo: WorkOrder) => {
    setContentPlans((prevPlans) =>
      prevPlans.map((cp) => {
        // Enforce strict client matching
        if (!isMatchingClient(cp.clientName, wo.clientName)) {
          return cp;
        }

        const isDirectlyLinked = isWorkOrderLinkedToPlan(wo, cp);

        if (isDirectlyLinked) {
          let newStatus = cp.status;
          if (wo.status === 'APPROVED' && cp.status !== 'Published') {
            newStatus = 'Scheduled';
          } else if (wo.status === 'IN_REVIEW' && cp.status !== 'Published' && cp.status !== 'Scheduled') {
            newStatus = 'In Review';
          }
          return {
            ...cp,
            linkedWorkOrderId: cp.linkedWorkOrderId || wo.id,
            status: newStatus,
            link: wo.currentPreviewUrl || wo.fileLink || cp.link,
            updatedAt: new Date().toISOString()
          };
        }
        return cp;
      })
    );
  };

  const handleUpdateWorkOrderStatus = async (id: string, status: WorkOrderStatus) => {
    try {
      const updated = await updateWorkOrderStatus(id, status, currentUser?.name || 'Pengguna');
      setWorkOrders((prev) => prev.map((w) => (w.id === id ? updated : w)));
      syncLocalContentPlans(updated);
      if (selectedWOForDetails?.id === id) {
        setSelectedWOForDetails(updated);
      }
      setToastAlert({
        title: 'Status Diperbarui',
        msg: `Work Order ${id} berhasil dipindahkan ke status ${status}.`
      });
      setTimeout(() => setToastAlert(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Gagal memperbarui status');
    }
  };

  const handleClaimAutoQueue = async (designerName: string, timeEstimate: string) => {
    const claimed = await claimAutoQueue(designerName, timeEstimate);
    setWorkOrders((prev) => prev.map((w) => (w.id === claimed.id ? claimed : w)));
    return claimed;
  };

  const handleClaimSingleQueue = async (wo: WorkOrder) => {
    try {
      const claimerName = currentUser?.name || 'Budi Santoso';
      const claimed = await claimSingleWorkOrder(wo.id, claimerName, 'Selesai Besok Jam 15:00');
      setWorkOrders((prev) => prev.map((w) => (w.id === claimed.id ? claimed : w)));
      if (selectedWOForDetails?.id === claimed.id) {
        setSelectedWOForDetails(claimed);
      }
      setToastAlert({
        title: 'Berhasil Mengambil Antrian',
        msg: `Work Order ${claimed.id} ("${claimed.projectName}") telah diambil oleh ${claimerName}!`
      });
      setTimeout(() => setToastAlert(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Gagal mengambil antrian.');
    }
  };

  const handleSubmitDesign = async (id: string, data: any) => {
    const updated = await submitDesignPreview(id, data);
    setWorkOrders((prev) => prev.map((w) => (w.id === id ? updated : w)));
    syncLocalContentPlans(updated);
  };

  const handleSubmitApproval = async (id: string, data: any) => {
    const updated = await submitApproval(id, data);
    setWorkOrders((prev) => prev.map((w) => (w.id === id ? updated : w)));
    syncLocalContentPlans(updated);
  };

  const handleAddComment = async (id: string, text: string, author: string, role: UserRole) => {
    const updated = await addComment(id, { author, role, text });
    setWorkOrders((prev) => prev.map((w) => (w.id === id ? updated : w)));
    if (selectedWOForDetails?.id === id) {
      setSelectedWOForDetails(updated);
    }
  };

  const handleSaveSheetsConfig = async (config: Partial<GoogleSheetsConfig>) => {
    const res = await updateSheetsConfig(config);
    setSheetsConfig(res.config);
  };

  const handleCreateAutomaticSheet = async () => {
    const res = await createAutomaticGoogleSheet();
    await loadData();
    return res;
  };

  const handleForceSyncSheets = async () => {
    setIsSyncingSheets(true);
    try {
      const res = await forceSyncGoogleSheet();
      setSheetsConfig((prev) => ({ ...prev, lastSyncedAt: res.lastSyncedAt, isConnected: true }));
      setToastAlert({ title: 'Sheets Synced', msg: 'Semua data Work Order berhasil disinkronkan ke Google Sheets!' });
      setTimeout(() => setToastAlert(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Gagal sinkronisasi.');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleSaveInsightReport = async (
    idOrData: string | Partial<InsightReport>,
    dataMaybe?: Partial<InsightReport>
  ) => {
    try {
      const id = typeof idOrData === 'string' ? idOrData : (idOrData?.id || selectedInsightReport?.id);
      const reportData: Partial<InsightReport> = typeof idOrData === 'string' 
        ? (dataMaybe || {}) 
        : (idOrData || {});

      if (id) {
        const updated = await updateInsightReport(id, reportData);
        setInsightReports(prev => prev.map(r => r.id === updated.id ? updated : r));
        setToastAlert({
          title: 'Laporan Insight Disimpan',
          msg: `Laporan untuk "${updated.titleTopic}" berhasil diperbarui.`
        });
      } else {
        const created = await createInsightReport(reportData as any);
        setInsightReports(prev => [created, ...prev.filter(r => r.id !== created.id)]);
        setToastAlert({
          title: 'Laporan Insight Dibuat',
          msg: `Laporan baru berhasil ditambahkan.`
        });
      }
      setIsInsightModalOpen(false);
      setSelectedInsightReport(null);
      setTimeout(() => setToastAlert(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Gagal menyimpan laporan insight');
    }
  };

  const handleDeleteInsightReport = async (id: string) => {
    try {
      await deleteInsightReport(id);
      setInsightReports(prev => prev.filter(r => r.id !== id));
      setToastAlert({
        title: 'Laporan Dihapus',
        msg: 'Laporan insight berhasil dihapus.'
      });
      setTimeout(() => setToastAlert(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Gagal menghapus laporan insight');
    }
  };

  const handleSyncInsightReports = async () => {
    try {
      const res = await syncInsightReports();
      setInsightReports(res);
      setToastAlert({
        title: 'Sinkronisasi Berhasil',
        msg: `Data laporan insight disinkronkan dari Work Order & Content Plan (${res.length} item).`
      });
      setTimeout(() => setToastAlert(null), 4000);
    } catch (err: any) {
      alert(err.message || 'Gagal sinkronisasi insight');
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    await markNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleDownloadExcel = () => {
    try {
      exportDatabaseToExcel({
        workOrders,
        users: usersList,
        clients,
        contentPlans
      });
      setToastAlert({
        title: 'Unduh Excel Berhasil',
        msg: 'File Spreadsheet Excel (.xlsx) dengan 4 lembar kerja berhasil disimpan!'
      });
      setTimeout(() => setToastAlert(null), 4000);
    } catch (err: any) {
      alert('Gagal mengunduh Excel: ' + (err.message || err));
    }
  };

  const unassignedCount = workOrders.filter((w) => w.status === 'QUEUE' && !w.designerName).length;
  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  // Mandatory Authentication Guard: must login before entering the dashboard
  if (!currentUser) {
    return (
      <LoginModal
        isFullScreen={true}
        onLogin={handleUserLogin}
      />
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900 overflow-hidden text-xs relative">
      {/* Mobile Drawer Backdrop Overlay */}
      {isMobileMenuOpen && (
        <div 
          onClick={() => setIsMobileMenuOpen(false)} 
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-30 md:hidden transition-opacity" 
          aria-hidden="true"
        />
      )}

      {/* High Density Navigation Sidebar */}
      <aside className={`fixed md:static inset-y-0 left-0 z-40 w-64 bg-slate-900 flex flex-col border-r border-slate-800 shrink-0 text-slate-300 transform transition-transform duration-200 ease-in-out ${
        isMobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'
      }`}>
        <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-blue-600 rounded flex items-center justify-center font-bold text-white text-[10px] shadow-sm">
              DF
            </div>
            <span className="text-slate-100 font-bold tracking-tight uppercase text-[11px]">
              DesignFlow Pro
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 relative">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isRealtimeConnected ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
              <span className={`relative inline-flex rounded-full h-2 w-2 ${isRealtimeConnected ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
            </span>
            <button
              onClick={() => setIsMobileMenuOpen(false)}
              className="md:hidden text-slate-400 hover:text-white p-1 rounded"
              aria-label="Tutup Menu"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Main Navigation links */}
        <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
          <div className="px-2 py-1 text-slate-500 font-semibold text-[10px] uppercase tracking-widest">
            Tampilan Utama
          </div>
          {currentUser?.role !== 'CLIENT' && (
            <button
              onClick={() => { setActiveView('daily_task'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-xs transition ${
                activeView === 'daily_task'
                  ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-sm">✅</span>
                <span>Daily Task Hari Ini</span>
              </div>
              <span className="bg-emerald-500/30 text-emerald-300 border border-emerald-400/40 text-[9px] font-black px-1.5 py-0.5 rounded-md">
                Harian
              </span>
            </button>
          )}
          {currentUser?.role !== 'CLIENT' && (
            <button
              onClick={() => { setActiveView('kanban'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md font-medium text-xs transition ${
                activeView === 'kanban'
                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <span className="text-sm">📊</span> Papan Kanban
            </button>
          )}
          <button
            onClick={() => { setActiveView('table'); setIsMobileMenuOpen(false); }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md font-medium text-xs transition ${
              activeView === 'table'
                ? 'bg-blue-600 text-white font-semibold shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
            }`}
          >
            <span className="text-sm">📋</span> Tabel Work Order
          </button>
          {currentUser?.isSuperAdmin && (
            <button
              onClick={() => { setActiveView('timeline'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-xs transition ${
                activeView === 'timeline'
                  ? 'bg-indigo-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-sm">⏱️</span>
                <span>Timeline (Gantt)</span>
              </div>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold px-1.5 py-0.5 rounded">
                Admin
              </span>
            </button>
          )}
          {currentUser?.isSuperAdmin && (
            <button
              onClick={() => { setActiveView('workload'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-xs transition ${
                activeView === 'workload'
                  ? 'bg-amber-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-sm">👥</span>
                <span>Workload Tim Desain</span>
              </div>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold px-1.5 py-0.5 rounded">
                Admin
              </span>
            </button>
          )}
          {currentUser?.isSuperAdmin && (
            <button
              onClick={() => { setActiveView('dependency'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-xs transition ${
                activeView === 'dependency'
                  ? 'bg-purple-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-sm">🔗</span>
                <span>Peta Dependensi & Blocker</span>
              </div>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold px-1.5 py-0.5 rounded">
                Admin
              </span>
            </button>
          )}
          {currentUser?.role !== 'CLIENT' && currentUser?.role !== 'MARKETING' && (
            <button
              onClick={() => { setActiveView('content_plan'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md font-medium text-xs transition ${
                activeView === 'content_plan'
                  ? 'bg-pink-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <span className="text-sm">📅</span> Kalender Content Plan
            </button>
          )}
          {currentUser?.role !== 'CLIENT' && (
            <button
              onClick={() => { setActiveView('analytics'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md font-medium text-xs transition ${
                activeView === 'analytics'
                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <span className="text-sm">📈</span> Laporan & Statistik
            </button>
          )}
          {currentUser?.role !== 'CLIENT' && (
            <button
              onClick={() => { setActiveView('insights'); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md font-medium text-xs transition ${
                activeView === 'insights'
                  ? 'bg-amber-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="text-sm">📊</span>
                <span>Laporan Insight</span>
              </div>
              <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-bold px-1.5 py-0.5 rounded">
                Shopee • TT • IG
              </span>
            </button>
          )}

          {currentUser?.role !== 'CLIENT' && currentUser?.role !== 'MARKETING' && (
            <>
              <div className="px-2 py-1 mt-4 text-slate-500 font-semibold text-[10px] uppercase tracking-widest">
                Aksi Otomatis
              </div>
              <button
                onClick={() => { setIsAutoPickModalOpen(true); setIsMobileMenuOpen(false); }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md font-medium text-xs transition"
              >
                <span className="text-sm">⚡</span> Ambil Antrian Otomatis
              </button>
              {currentUser?.role !== 'DESIGNER' && currentUser?.role !== 'CONTENT_CREATOR' && (
                <button
                  onClick={() => { setIsSheetsModalOpen(true); setIsMobileMenuOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-md font-medium text-xs transition"
                >
                  <span className="text-sm">📑</span> Google Sheets Sync
                </button>
              )}
            </>
          )}

          {/* Active User Info & Switch Button */}
          <div className="px-2 py-1 mt-4 text-slate-500 font-semibold text-[10px] uppercase tracking-widest">
            Akun Terhubung
          </div>
          {currentUser && (
            <div className="p-2 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
              <div className="flex items-center gap-2">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                  currentUser.isSuperAdmin
                    ? 'bg-amber-500 text-white'
                    : currentUser.role === 'MARKETING'
                    ? 'bg-blue-600 text-white'
                    : currentUser.role === 'DESIGNER'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-purple-600 text-white'
                }`}>
                  {currentUser.avatar}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-100 truncate text-[11px]">{currentUser.name}</div>
                  <div className="text-[9px] text-slate-400 truncate flex items-center gap-1">
                    {currentUser.isSuperAdmin ? (
                      <span className="text-amber-400 font-bold">SUPER ADMIN</span>
                    ) : (
                      <span>{currentUser.role}</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  onClick={() => { setIsChangePasswordModalOpen(true); setIsMobileMenuOpen(false); }}
                  className="py-1 px-2 rounded bg-slate-800 hover:bg-blue-600 hover:text-white text-slate-300 font-medium text-[10px] transition text-center flex items-center justify-center gap-1"
                  title="Ganti Kata Sandi"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>Password</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="py-1 px-2 rounded bg-slate-800 hover:bg-rose-600 hover:text-white text-slate-300 font-medium text-[10px] transition text-center flex items-center justify-center gap-1"
                  title="Keluar dari Akun"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          )}
        </nav>

        {/* Sync Footer in Sidebar */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 text-[10px]">
          <div className="flex items-center gap-1.5 mb-1 font-semibold text-slate-300">
            <span className={`w-2 h-2 rounded-full ${sheetsConfig.isConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            <span>{sheetsConfig.isConnected ? 'Sheets Sync Live' : 'Sheets Belum Sync'}</span>
          </div>
          <div className="text-slate-500 truncate italic">
            ID: {sheetsConfig.spreadsheetId || 'Otomatik'}
          </div>
        </div>
      </aside>

      {/* Main Content Body */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top High Density Header */}
        <Header
          currentRole={currentRole}
          currentUser={currentUser}
          onRoleChange={setCurrentRole}
          sheetsConfig={sheetsConfig}
          onOpenSheetsModal={() => setIsSheetsModalOpen(true)}
          onOpenCreateModal={() => {
            setEditingWorkOrder(null);
            setCreateModalInitialData(null);
            setIsCreateModalOpen(true);
          }}
          onOpenAutoPickModal={() => setIsAutoPickModalOpen(true)}
          onOpenNotificationDrawer={() => setIsNotificationDrawerOpen(true)}
          onOpenUserManagementModal={() => setIsUserManagementModalOpen(true)}
          onOpenClientManagementModal={() => setIsClientManagementModalOpen(true)}
          onOpenChangePasswordModal={() => setIsChangePasswordModalOpen(true)}
          onOpenDatabaseBackupModal={() => setIsDatabaseBackupModalOpen(true)}
          onDownloadExcel={handleDownloadExcel}
          notifications={notifications}
          unreadCount={unreadNotifCount}
          isRealtimeConnected={isRealtimeConnected}
          onSyncSheets={handleForceSyncSheets}
          isSyncingSheets={isSyncingSheets}
          activeView={activeView}
          onViewChange={setActiveView}
          onLogout={handleLogout}
          isMobileMenuOpen={isMobileMenuOpen}
          onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        />

        {/* Realtime Toast Banner */}
        {toastAlert && (
          <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white p-3.5 rounded-xl shadow-2xl border border-blue-500/50 flex items-start gap-3 max-w-sm animate-in slide-in-from-bottom duration-200 text-xs">
            <div className="p-1.5 bg-blue-600 rounded-lg text-white shrink-0">
              <Bell className="w-4 h-4 animate-bounce" />
            </div>
            <div className="flex-1">
              <h4 className="font-bold text-blue-300">{toastAlert.title}</h4>
              <p className="text-slate-300 mt-0.5 leading-snug">{toastAlert.msg}</p>
            </div>
            <button onClick={() => setToastAlert(null)} className="text-slate-400 hover:text-white">
              ✕
            </button>
          </div>
        )}

        {/* Scrollable Work Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Summary Stats Cards & Search Bar for Table & Kanban views */}
          {(activeView === 'table' || activeView === 'kanban') && (
            <>
              {/* Summary Stats Cards Bar (High Density Aesthetic) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white p-3 border border-slate-200 rounded-lg shadow-sm">
                  <div className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider">Total Work Order</div>
                  <div className="text-xl font-bold text-slate-900 mt-0.5">{baseScopedWorkOrders.length}</div>
                </div>
                <div className="bg-white p-3 border border-slate-200 rounded-lg shadow-sm border-l-4 border-l-blue-500">
                  <div className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider">Dalam Pengerjaan</div>
                  <div className="text-xl font-bold text-blue-600 mt-0.5">
                    {baseScopedWorkOrders.filter(w => w.status === 'IN_PROGRESS').length}
                  </div>
                </div>
                <div className="bg-white p-3 border border-slate-200 rounded-lg shadow-sm border-l-4 border-l-yellow-500">
                  <div className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider">Menunggu Approval</div>
                  <div className="text-xl font-bold text-amber-600 mt-0.5">
                    {baseScopedWorkOrders.filter(w => w.status === 'IN_REVIEW' || w.status === 'REVISION').length}
                  </div>
                </div>
                <div className="bg-white p-3 border border-slate-200 rounded-lg shadow-sm border-l-4 border-l-green-500">
                  <div className="text-slate-500 text-[11px] font-semibold uppercase tracking-wider">Disetujui (Selesai)</div>
                  <div className="text-xl font-bold text-emerald-600 mt-0.5">
                    {baseScopedWorkOrders.filter(w => w.status === 'APPROVED').length}
                  </div>
                </div>
              </div>

              {/* User Scope Filter Notice Banner */}
              {currentUser && (
                <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-blue-950 shadow-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[10px] bg-blue-600 text-white px-2 py-0.5 rounded-md uppercase tracking-wider shrink-0">
                      AKUN AKTIF
                    </span>
                    <span className="font-medium">
                      {currentUser.isSuperAdmin ? (
                        <>⭐ Login sebagai <strong>{currentUser.name}</strong> (Super Admin) - Menampilkan seluruh Work Order sistem.</>
                      ) : currentUser.role === 'CLIENT' ? (
                        <>🔒 <strong>Privasi Klien Terjaga:</strong> Menampilkan seluruh proyek milik <strong>{currentUser.name}</strong> (@{currentUser.username || 'user'}).</>
                      ) : currentUser.role === 'MARKETING' ? (
                        scopeFilter === 'MY_ORDERS' ? (
                          <>🔒 <strong>Panel Marketing:</strong> Menampilkan proyek pengajuan <strong>{currentUser.name}</strong> (@{currentUser.username || 'user'}).</>
                        ) : (
                          <>🌐 <strong>Panel Marketing:</strong> Menampilkan seluruh Work Order di sistem.</>
                        )
                      ) : currentUser.role === 'CONTENT_CREATOR' ? (
                        scopeFilter === 'MY_ORDERS' ? (
                          <>🎨 <strong>Panel Konten Kreator:</strong> Menampilkan Work Order & proyek pengajuan <strong>{currentUser.name}</strong> (@{currentUser.username || 'user'}).</>
                        ) : (
                          <>🌐 <strong>Panel Konten Kreator:</strong> Menampilkan seluruh Work Order di sistem.</>
                        )
                      ) : scopeFilter === 'MY_ORDERS' ? (
                        <>
                          🔒 Menampilkan Work Order khusus akun <strong>{currentUser.name}</strong> (@{currentUser.username || 'user'}).
                          {currentUser.role === 'DESIGNER' && ' (Hanya task Desain Anda & Antrian terbuka)'}
                        </>
                      ) : (
                        <>🌐 Mode Semua Order - Menampilkan seluruh daftar proyek di sistem.</>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setScopeFilter('MY_ORDERS')}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition ${
                        scopeFilter === 'MY_ORDERS'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      👤 {currentUser.role === 'CONTENT_CREATOR' ? 'Order Konten Saya' : 'Order Saya'} ({baseScopedWorkOrders.length})
                    </button>
                    {/* Sembunyikan tombol 'Semua Order' hanya untuk Klien demi isolasi data perusahaan */}
                    {currentUser.role !== 'CLIENT' && (
                      <button
                        type="button"
                        onClick={() => setScopeFilter('ALL')}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition ${
                          scopeFilter === 'ALL'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        🌐 Semua Order ({workOrders.length})
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Search & Filter Controls Bar */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row items-center justify-between gap-3 text-xs">
                <div className="relative w-full lg:w-80">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Cari Klien, Proyek, Marketing, Desainer..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500 outline-none transition bg-slate-50/50"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 w-full lg:w-auto lg:flex lg:items-center">
                  <select
                    value={selectedOrderTypeFilter}
                    onChange={(e) => setSelectedOrderTypeFilter(e.target.value)}
                    className="w-full lg:w-auto px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg outline-none bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <option value="ALL">Semua Tipe WO</option>
                    <option value="PARENT">👑 WO Induk (Master)</option>
                    <option value="CHILD">↳ WO Anak (Sub-Task)</option>
                    <option value="STANDARD">📄 WO Standar (Single)</option>
                  </select>

                  <select
                    value={selectedCategoryFilter}
                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                    className="w-full lg:w-auto px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg outline-none bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <option value="ALL">Semua Kategori</option>
                    <option value="Social Media Post">Social Media Post</option>
                    <option value="Branding & Logo">Branding & Logo</option>
                    <option value="Banner & Flysheet">Banner & Flysheet</option>
                    <option value="Packaging Design">Packaging Design</option>
                    <option value="UI/UX Mobile/Web">UI/UX Mobile/Web</option>
                    <option value="Video & Motion Graphic">Video & Motion Graphic</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>

                  <select
                    value={selectedStatusFilter}
                    onChange={(e) => setSelectedStatusFilter(e.target.value)}
                    className="w-full lg:w-auto px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg outline-none bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <option value="ALL">Semua Status</option>
                    <option value="QUEUE">Antrian (Queue)</option>
                    <option value="IN_PROGRESS">Dalam Pengerjaan</option>
                    <option value="IN_REVIEW">Menunggu Approval</option>
                    <option value="REVISION">Perlu Revisi</option>
                    <option value="APPROVED">Disetujui (Done)</option>
                  </select>

                  <select
                    value={selectedPriorityFilter}
                    onChange={(e) => setSelectedPriorityFilter(e.target.value)}
                    className="w-full lg:w-auto px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg outline-none bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    <option value="ALL">Semua Prioritas</option>
                    <option value="URGENT">URGENT</option>
                    <option value="HIGH">Tinggi (High)</option>
                    <option value="MEDIUM">Sedang (Medium)</option>
                    <option value="LOW">Rendah (Low)</option>
                  </select>

                  {(searchQuery || selectedStatusFilter !== 'ALL' || selectedCategoryFilter !== 'ALL' || selectedPriorityFilter !== 'ALL' || selectedOrderTypeFilter !== 'ALL') && (
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedStatusFilter('ALL');
                        setSelectedCategoryFilter('ALL');
                        setSelectedPriorityFilter('ALL');
                        setSelectedOrderTypeFilter('ALL');
                      }}
                      className="text-xs text-rose-600 hover:underline font-semibold px-1.5"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Active View Container */}
          {activeView === 'daily_task' && (
            <DailyTaskView
              workOrders={workOrders}
              contentPlans={contentPlans}
              usersList={usersList}
              currentUser={currentUser}
              onUpdateWorkOrderStatus={handleUpdateWorkOrderStatus}
              onUpdateContentPlan={handleUpdateContentPlan}
              onSelectWorkOrder={(wo) => setSelectedWOForDetails(wo)}
              onSubmitDesign={(wo) => setSelectedWOForSubmitDesign(wo)}
              onApproveWorkOrder={(wo) => setSelectedWOForApproval(wo)}
              onOpenCreateWorkOrder={() => {
                setEditingWorkOrder(null);
                setCreateModalInitialData(null);
                setIsCreateModalOpen(true);
              }}
              onViewChange={setActiveView}
            />
          )}

          {activeView === 'kanban' && (
            <KanbanBoard
              workOrders={filteredWorkOrders}
              currentRole={currentRole}
              onOpenDetails={setSelectedWOForDetails}
              onOpenApprovalModal={setSelectedWOForApproval}
              onOpenSubmitDesignModal={setSelectedWOForSubmitDesign}
              onClaimSingleQueue={handleClaimSingleQueue}
              onOpenAutoPickModal={() => setIsAutoPickModalOpen(true)}
              onUpdateStatus={handleUpdateWorkOrderStatus}
            />
          )}

          {activeView === 'table' && (
            <TableView
              workOrders={filteredWorkOrders}
              currentRole={currentRole}
              currentUser={currentUser}
              onOpenDetails={setSelectedWOForDetails}
              onOpenApprovalModal={setSelectedWOForApproval}
              onOpenSubmitDesignModal={setSelectedWOForSubmitDesign}
              onClaimSingleQueue={handleClaimSingleQueue}
              onEditWorkOrder={handleEditWorkOrder}
              onDeleteWorkOrder={handleDeleteWorkOrder}
            />
          )}

          {activeView === 'timeline' && currentUser?.isSuperAdmin && (
            <TimelineView
              workOrders={baseScopedWorkOrders}
              currentRole={currentRole}
              currentUser={currentUser}
              usersList={usersList}
              onOpenDetails={(wo) => setSelectedWOForDetails(wo)}
              onOpenApprovalModal={(wo) => setSelectedWOForApproval(wo)}
              onOpenSubmitDesignModal={(wo) => setSelectedWOForSubmitDesign(wo)}
              onClaimSingleQueue={handleClaimSingleQueue}
            />
          )}

          {activeView === 'workload' && currentUser?.isSuperAdmin && (
            <DesignerWorkloadChart
              workOrders={workOrders}
              usersList={usersList}
              currentRole={currentRole}
              currentUser={currentUser}
              onOpenDetails={(wo) => setSelectedWOForDetails(wo)}
              onClaimSingleQueue={handleClaimSingleQueue}
              onReassignWorkOrder={(wo) => handleEditWorkOrder(wo)}
            />
          )}

          {activeView === 'dependency' && currentUser?.isSuperAdmin && (
            <DependencyMapper
              workOrders={workOrders}
              currentRole={currentRole}
              currentUser={currentUser}
              onOpenDetails={(wo) => setSelectedWOForDetails(wo)}
              onWorkOrdersUpdated={loadData}
            />
          )}

          {activeView === 'analytics' && (
            <AnalyticsDashboard
              workOrders={workOrders}
              contentPlans={contentPlans}
              usersList={usersList}
              currentUser={currentUser}
              onSelectWorkOrder={(wo) => setSelectedWOForDetails(wo)}
            />
          )}

          {activeView === 'content_plan' && (
            <ContentPlanView
              contentPlans={contentPlans}
              currentUser={currentUser}
              workOrders={workOrders}
              clients={clients}
              onAddContentPlan={handleAddContentPlan}
              onUpdateContentPlan={handleUpdateContentPlan}
              onDeleteContentPlan={handleDeleteContentPlan}
              onRequestDesignWorkOrder={handleRequestDesignFromContentPlan}
              onFastCreateWorkOrder={handleFastCreateWorkOrderFromPlan}
              onOpenWorkOrderDetails={(wo) => setSelectedWOForDetails(wo)}
            />
          )}

          {activeView === 'insights' && (
            <InsightsView
              insightReports={insightReports}
              clients={clients}
              currentUser={currentUser}
              onEditReport={(report) => {
                setSelectedInsightReport(report);
                setIsInsightModalOpen(true);
              }}
              onDeleteReport={handleDeleteInsightReport}
              onSyncFromSources={handleSyncInsightReports}
              onCreateNewReport={() => {
                setSelectedInsightReport(null);
                setIsInsightModalOpen(true);
              }}
            />
          )}
        </div>

        {/* High Density Footer Status Bar */}
        <footer className="h-8 bg-slate-100 border-t border-slate-200 flex items-center px-4 justify-between text-[10px] text-slate-600 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Sync Status:</span>
              <span className="text-emerald-600 font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> LIVE
              </span>
            </div>
            <span className="text-slate-300">|</span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 uppercase">Peran Aktif:</span>
              <span className="text-blue-600 font-bold uppercase">{currentRole}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-slate-500 hidden sm:inline">Google Sheets Sync Auto-Enabled</span>
          </div>
        </footer>
      </div>

      {/* MODALS */}
      <CreateWorkOrderModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingWorkOrder(null);
          setCreateModalInitialData(null);
        }}
        onSubmit={handleCreateOrUpdateWorkOrder}
        defaultMarketingName={currentUser?.name || 'Sinta Rahmawati'}
        clients={clients}
        onClientAdded={(newClient) => setClients((prev) => [...prev.filter((c) => c.id !== newClient.id), newClient])}
        editingWorkOrder={editingWorkOrder}
        workOrders={workOrders}
        initialData={createModalInitialData}
      />

      <AutoPickQueueModal
        isOpen={isAutoPickModalOpen}
        onClose={() => setIsAutoPickModalOpen(false)}
        unassignedCount={unassignedCount}
        onConfirmClaim={handleClaimAutoQueue}
        defaultDesignerName={currentUser?.name || 'Budi Santoso'}
      />

      <ApprovalFormModal
        isOpen={!!selectedWOForApproval}
        onClose={() => setSelectedWOForApproval(null)}
        workOrder={selectedWOForApproval}
        onSubmitApproval={handleSubmitApproval}
        currentUserRole={currentRole}
        currentUser={currentUser}
      />

      <SubmitDesignModal
        isOpen={!!selectedWOForSubmitDesign}
        onClose={() => setSelectedWOForSubmitDesign(null)}
        workOrder={selectedWOForSubmitDesign}
        onSubmitDesign={handleSubmitDesign}
        defaultDesignerName={currentUser?.name || 'Budi Santoso'}
      />

      <GoogleSheetsModal
        isOpen={isSheetsModalOpen}
        onClose={() => setIsSheetsModalOpen(false)}
        config={sheetsConfig}
        onSaveConfig={handleSaveSheetsConfig}
        onCreateNewSheet={handleCreateAutomaticSheet}
        onForceSync={handleForceSyncSheets}
      />

      <WorkOrderDetailModal
        isOpen={!!selectedWOForDetails}
        onClose={() => setSelectedWOForDetails(null)}
        workOrder={selectedWOForDetails}
        currentUserRole={currentRole}
        currentUser={currentUser}
        contentPlans={contentPlans}
        onAddComment={handleAddComment}
        onOpenApprovalModal={setSelectedWOForApproval}
        onOpenSubmitDesignModal={setSelectedWOForSubmitDesign}
        onClaimQueue={handleClaimSingleQueue}
        onUpdateStatus={handleUpdateWorkOrderStatus}
        onEditWorkOrder={handleEditWorkOrder}
        onDeleteWorkOrder={handleDeleteWorkOrder}
        authorName={currentUser?.name || 'Pengguna'}
        allWorkOrders={workOrders}
        onSelectWorkOrder={(wo) => setSelectedWOForDetails(wo)}
        onCreateChildWorkOrder={(parentWO) => {
          setSelectedWOForDetails(null);
          setEditingWorkOrder(null);
          setCreateModalInitialData({
            orderType: 'CHILD',
            parentWorkOrderId: parentWO.id,
            parentWorkOrderTitle: parentWO.projectName,
            clientName: parentWO.clientName,
            marketingName: parentWO.marketingName
          });
          setIsCreateModalOpen(true);
        }}
      />

      <NotificationDrawer
        isOpen={isNotificationDrawerOpen}
        onClose={() => setIsNotificationDrawerOpen(false)}
        notifications={notifications}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onSelectNotification={(woId) => {
          const wo = workOrders.find((w) => w.id === woId);
          if (wo) setSelectedWOForDetails(wo);
        }}
      />

      <UserManagementModal
        isOpen={isUserManagementModalOpen}
        onClose={() => setIsUserManagementModalOpen(false)}
        currentUser={currentUser}
        usersList={usersList}
        onForceSync={forceSyncGoogleSheet}
        onCreateUser={handleCreateUser}
        onUpdateUser={handleUpdateUser}
        onDeleteUser={handleDeleteUser}
      />

      <ClientManagementModal
        isOpen={isClientManagementModalOpen}
        onClose={() => setIsClientManagementModalOpen(false)}
        currentUser={currentUser}
        clients={clients}
        usersList={usersList}
        onAddClient={handleAddClient}
        onUpdateClient={handleUpdateClient}
        onDeleteClient={handleDeleteClient}
      />

      <ChangePasswordModal
        isOpen={isChangePasswordModalOpen}
        onClose={() => setIsChangePasswordModalOpen(false)}
        currentUser={currentUser}
        onSavePassword={handleSavePassword}
      />

      <InsightReportModal
        isOpen={isInsightModalOpen}
        onClose={() => {
          setIsInsightModalOpen(false);
          setSelectedInsightReport(null);
        }}
        report={selectedInsightReport}
        onSave={handleSaveInsightReport}
        clients={clients}
        currentUser={currentUser}
      />

      <DatabaseBackupModal
        isOpen={isDatabaseBackupModalOpen}
        onClose={() => setIsDatabaseBackupModalOpen(false)}
        workOrders={workOrders}
        contentPlans={contentPlans}
        clients={clients}
        usersList={usersList}
        insightReports={insightReports}
        currentUser={currentUser}
        onDataRestored={() => {
          // Re-fetch all initial data to refresh states
          loadData();
          setToastAlert({
            title: 'Database Berhasil Dipulihkan!',
            msg: 'Seluruh data backup JSON telah berhasil di-restore dan disinkronisasikan ke Firestore.'
          });
          setTimeout(() => setToastAlert(null), 5000);
        }}
      />
    </div>
  );
}
