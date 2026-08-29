import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Filter,
  Check,
  Sparkles,
  Layers,
  FileText,
  FileSpreadsheet,
  Printer,
  Download,
  User,
  CheckSquare,
  Square,
  ClipboardList,
  MessageSquare,
  Flame,
  Search,
  CheckCheck,
  RotateCcw,
  Tag,
  Briefcase,
  TrendingUp,
  Video,
  Palette,
  Clock,
  Edit2,
  Wand2,
  BarChart3,
  PieChart,
  ArrowRight,
  ExternalLink,
  Activity,
  Zap,
  CheckCircle
} from 'lucide-react';
import {
  WorkOrder,
  ContentPlanItem,
  UserAccount,
  UserRole,
  PriorityLevel,
  WorkOrderStatus,
  DailyTaskRecord
} from '../types';
import { fetchDailyTasks, saveDailyTaskRecord } from '../services/api';
import {
  getTodayWIB,
  formatIndonesianDateWIB,
  formatTimeWIB,
  shiftDateString,
  getWeekRangeWIB,
  formatIndonesianMonthWIB,
  shiftMonthString
} from '../utils/dateUtils';
import { AiGenerateModal } from './AiGenerateModal';
import {
  exportDailyTasksToExcel,
  exportDailyTasksToPDF,
  printDailyTasks,
  DailyTaskExportPayload,
  DailyTaskExportItem
} from '../lib/dailyTaskExport';

export type TaskPeriod = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface DailyTaskViewProps {
  workOrders?: WorkOrder[];
  contentPlans?: ContentPlanItem[];
  usersList?: UserAccount[];
  currentUser: UserAccount | null;
  onUpdateWorkOrderStatus?: (id: string, status: WorkOrderStatus) => Promise<void>;
  onUpdateContentPlan?: (id: string, updates: Partial<ContentPlanItem>) => Promise<void>;
  onSelectWorkOrder?: (wo: WorkOrder) => void;
  onSubmitDesign?: (wo: WorkOrder) => void;
  onApproveWorkOrder?: (wo: WorkOrder) => void;
  onOpenCreateWorkOrder?: () => void;
  onViewChange?: (view: 'kanban' | 'table' | 'content_plan' | 'analytics' | 'daily_task') => void;
}

export interface SectionGroupDef {
  sectionName: string;
  items: string[];
}

export interface RoleScheduleConfig {
  roleName: string;
  icon: string;
  category: string;
  DAILY: {
    sections?: SectionGroupDef[];
    items?: string[];
  };
  WEEKLY: {
    sections?: SectionGroupDef[];
    items?: string[];
  };
  MONTHLY: {
    sections?: SectionGroupDef[];
    items?: string[];
  };
}

// Master Role Task Templates per user specification
export const ROLE_SCHEDULE_TEMPLATES: Record<string, RoleScheduleConfig> = {
  MARKETING: {
    roleName: 'Marketing',
    icon: '📣',
    category: 'Pemasaran, Leads & Hubungan Klien',
    DAILY: {
      sections: [
        {
          sectionName: 'A. Routine',
          items: [
            'Cek request/inquiry baru',
            'Cek feedback pelanggan',
            'Update leads/prospek',
            'Mencari calon pelanggan',
            'Menghubungi prospek',
            'Follow-up prospek',
            'Follow-up inquiry',
            'Menjawab inquiry',
            'Menghubungi pelanggan lama',
            'Menawarkan produk/jasa',
            'Menawarkan promo',
            'Mengirim proposal/quotation',
            'Follow-up WO yang perlu ditindaklanjuti',
            'Cek WO yang menunggu approval'
          ]
        },
        {
          sectionName: 'B. Content',
          items: [
            'Review content plan',
            'Menentukan kebutuhan konten',
            'Menentukan topik',
            'Membuat content brief',
            'Membuat WO'
          ]
        },
        {
          sectionName: 'C. Market',
          items: [
            'Cek tren',
            'Cek kompetitor',
            'Pantau harga/promo',
            'Catat pain point',
            'Pantau feedback'
          ]
        }
      ]
    },
    WEEKLY: {
      items: [
        'Analisis kompetitor',
        'Analisis tren',
        'Review pain point',
        'Review feedback',
        'Review pricing/promo',
        'Review leads',
        'Review conversion',
        'Review follow-up',
        'Review proposal',
        'Review customer lama',
        'Review referral',
        'Review performa konten',
        'Planning minggu depan',
        'Campaign planning',
        'WO planning',
        'Review WO',
        'Review workload',
        'Business development'
      ]
    },
    MONTHLY: {
      items: [
        'Monthly Marketing Review (otomatis by sistem)'
      ]
    }
  },
  CONTENT_CREATOR: {
    roleName: 'Konten Kreator',
    icon: '📹',
    category: 'Produksi Konten, Riset & Komunitas',
    DAILY: {
      items: [
        'Research (Cari tren, referensi, pantau konten kompetitor, baca komentar audiens, Catat insight)',
        'Content Ideation (Cari ide, menentukan angle, membuat hook, menentukan format)',
        'Community (Balas komentar, balas DM, balas mention, interaksi dengan audiens)',
        'Content Monitoring (Cek views, reach, engagement, retention, saves, shares)',
        'Administration (Rapikan file, backup footage, update database konten)'
      ]
    },
    WEEKLY: {
      items: [
        'Content Planning (Menentukan topik minggu depan, format, script, storyboard, production list)',
        'Production (Batch shooting, editing, AI generation, asset preparation)',
        'Evaluation (Top content, Worst content, Best hook, Best format, Best topic, Best retention, Best engagement)',
        'Library (Update content database, hook library, footage library, AI asset library, template)'
      ]
    },
    MONTHLY: {
      items: [
        'Monthly Content Performance Review (otomatis by sistem)'
      ]
    }
  },
  DESIGNER: {
    roleName: 'Desainer Grafis',
    icon: '🎨',
    category: 'Desain Visual, Quality Control & Aset',
    DAILY: {
      items: [
        'Ambil WO',
        'Proses WO',
        'Generate AI',
        'Quality Check',
        'Cek revision',
        'Rapikan asset'
      ]
    },
    WEEKLY: {
      items: [
        'Review WO selesai, overdue, revision, waktu pengerjaan (otomatis by sistem)',
        'Review jenis desain paling sering',
        'Update design reference',
        'Update template',
        'Update asset library',
        'Update brand assets',
        'Backup project',
        'Evaluasi kualitas desain'
      ]
    },
    MONTHLY: {
      items: [
        'Monthly Designer Performance Review (otomatis by sistem)'
      ]
    }
  }
};

// Backward-compatible fallback template for legacy references
export const ROLE_CHECKLIST_TEMPLATES: Record<string, { roleName: string; icon: string; category: string; tasks: string[] }> = {
  MARKETING: {
    roleName: 'Marketing',
    icon: '📣',
    category: 'Pemasaran & Hubungan Klien',
    tasks: [
      ...ROLE_SCHEDULE_TEMPLATES.MARKETING.DAILY.sections![0].items,
      ...ROLE_SCHEDULE_TEMPLATES.MARKETING.DAILY.sections![1].items,
      ...ROLE_SCHEDULE_TEMPLATES.MARKETING.DAILY.sections![2].items
    ]
  },
  CONTENT_CREATOR: {
    roleName: 'Konten Kreator',
    icon: '📹',
    category: 'Produksi Konten',
    tasks: [...ROLE_SCHEDULE_TEMPLATES.CONTENT_CREATOR.DAILY.items!]
  },
  DESIGNER: {
    roleName: 'Desainer Grafis',
    icon: '🎨',
    category: 'Desain Visual',
    tasks: [...ROLE_SCHEDULE_TEMPLATES.DESIGNER.DAILY.items!]
  }
};

export interface CustomTaskItem {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: PriorityLevel;
  role: string;
  period: TaskPeriod;
  createdAtDate: string; // YYYY-MM-DD
  completedAt?: string;
}

export interface StoredChecklistData {
  // Mapping taskKey => { completed: boolean, notes: string, completedAt?: string }
  templateTasks: Record<string, { completed: boolean; notes: string; completedAt?: string }>;
  customTasks: CustomTaskItem[];
}

export const DailyTaskView: React.FC<DailyTaskViewProps> = ({ 
  currentUser, 
  usersList = [],
  workOrders = [],
  contentPlans = [],
  onOpenCreateWorkOrder,
  onViewChange
}) => {
  const isSuperAdminOrSupervisor = !!(currentUser?.isSuperAdmin || currentUser?.role === 'SUPERVISOR');
  const [selectedUserId, setSelectedUserId] = useState<string>(currentUser?.id || '');

  // Active Time Period Tab: DAILY | WEEKLY | MONTHLY
  const [activePeriod, setActivePeriod] = useState<TaskPeriod>('DAILY');

  // AI Assistant Modal State
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [activeAiContext, setActiveAiContext] = useState<{
    role: string;
    topic: string;
    taskKey?: string;
    customId?: string;
  } | null>(null);

  // Automated System Review Details Modal / Inspector
  const [activeSystemReviewModal, setActiveSystemReviewModal] = useState<string | null>(null);

  // Keep selectedUserId synced if currentUser changes
  useEffect(() => {
    if (currentUser?.id && !selectedUserId) {
      setSelectedUserId(currentUser.id);
    }
  }, [currentUser?.id, selectedUserId]);

  const effectiveUser = useMemo(() => {
    if (isSuperAdminOrSupervisor && selectedUserId && usersList.length > 0) {
      return usersList.find(u => u.id === selectedUserId) || currentUser;
    }
    return currentUser;
  }, [currentUser, selectedUserId, usersList, isSuperAdminOrSupervisor]);

  // Determine primary active checklist role
  const defaultRole = useMemo(() => {
    if (effectiveUser?.role === 'MARKETING') return 'MARKETING';
    if (effectiveUser?.role === 'CONTENT_CREATOR') return 'CONTENT_CREATOR';
    if (effectiveUser?.role === 'DESIGNER') return 'DESIGNER';
    return 'MARKETING'; // Default fallback for supervisor/admin
  }, [effectiveUser?.role]);

  const [selectedRole, setSelectedRole] = useState<string>(defaultRole);

  // Lock role for non-superadmin users or adapt when inspected user changes
  useEffect(() => {
    setSelectedRole(defaultRole);
  }, [defaultRole, effectiveUser?.id]);

  // Today's date string in WIB (Asia/Jakarta, UTC+7)
  const todayStr = useMemo(() => getTodayWIB(), []);
  
  // Selected View Date (defaults to today WIB)
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);

  // Calculate current week range and month string based on selectedDateStr
  const currentWeekInfo = useMemo(() => getWeekRangeWIB(selectedDateStr), [selectedDateStr]);
  const currentMonthDisplay = useMemo(() => formatIndonesianMonthWIB(selectedDateStr), [selectedDateStr]);
  const currentMonthKey = useMemo(() => selectedDateStr.substring(0, 7), [selectedDateStr]); // YYYY-MM

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'UNCOMPLETED' | 'CUSTOM'>('ALL');

  // Storage key generator per period, user, and role
  const storageKey = useMemo(() => {
    const userId = effectiveUser?.id || 'guest';
    let timeKey = selectedDateStr;
    if (activePeriod === 'WEEKLY') {
      timeKey = currentWeekInfo.weekKey;
    } else if (activePeriod === 'MONTHLY') {
      timeKey = `month_${currentMonthKey}`;
    }
    return `daily_task_v3_${userId}_${selectedRole}_${activePeriod}_${timeKey}`;
  }, [effectiveUser?.id, selectedRole, activePeriod, selectedDateStr, currentWeekInfo.weekKey, currentMonthKey]);

  // Checklist State
  const [checklistData, setChecklistData] = useState<StoredChecklistData>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Error reading stored checklist:', e);
    }
    return { templateTasks: {}, customTasks: [] };
  });

  // Re-load state when date, period, role, or user changes and sync with backend
  useEffect(() => {
    let localData: StoredChecklistData = { templateTasks: {}, customTasks: [] };
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        localData = JSON.parse(saved);
        setChecklistData(localData);
      } else {
        setChecklistData({ templateTasks: {}, customTasks: [] });
      }
    } catch (e) {
      setChecklistData({ templateTasks: {}, customTasks: [] });
    }

    // Fetch from Firestore server
    if (effectiveUser?.id) {
      const queryDate = activePeriod === 'DAILY' ? selectedDateStr : activePeriod === 'WEEKLY' ? currentWeekInfo.start : `${currentMonthKey}-01`;
      fetchDailyTasks({ userId: effectiveUser.id, date: queryDate })
        .then(records => {
          const match = records.find(r => r.userId === effectiveUser.id && r.date === queryDate && r.userRole === selectedRole);
          if (match && (Object.keys(match.templateTasks || {}).length > 0 || (match.customTasks || []).length > 0)) {
            const serverData: StoredChecklistData = {
              templateTasks: match.templateTasks || {},
              customTasks: (match.customTasks as any) || []
            };
            setChecklistData(serverData);
            try {
              localStorage.setItem(storageKey, JSON.stringify(serverData));
            } catch (err) {
              console.warn('Local storage error:', err);
            }
          }
        })
        .catch(err => console.warn('Could not sync daily tasks from backend:', err));
    }
  }, [storageKey, effectiveUser?.id, selectedDateStr, selectedRole, activePeriod, currentWeekInfo.start, currentMonthKey]);

  // Save to localStorage & persist to backend helper
  const persistChecklist = (newData: StoredChecklistData) => {
    setChecklistData(newData);
    try {
      localStorage.setItem(storageKey, JSON.stringify(newData));
    } catch (e) {
      console.error('Failed to persist checklist:', e);
    }

    // Push to Firestore backend
    if (effectiveUser?.id) {
      const queryDate = activePeriod === 'DAILY' ? selectedDateStr : activePeriod === 'WEEKLY' ? currentWeekInfo.start : `${currentMonthKey}-01`;
      saveDailyTaskRecord({
        userId: effectiveUser.id,
        userName: effectiveUser.name,
        userRole: selectedRole,
        date: queryDate,
        templateTasks: newData.templateTasks as any,
        customTasks: newData.customTasks as any
      }).catch(err => console.warn('Could not sync daily task to backend:', err));
    }
  };

  // Standard Template Task Toggle
  const handleToggleTemplateTask = (taskKey: string) => {
    const current = checklistData.templateTasks[taskKey] || { completed: false, notes: '' };
    const nextCompleted = !current.completed;
    
    const updated = {
      ...checklistData,
      templateTasks: {
        ...checklistData.templateTasks,
        [taskKey]: {
          ...current,
          completed: nextCompleted,
          completedAt: nextCompleted ? formatTimeWIB() : undefined
        }
      }
    };
    persistChecklist(updated);
  };

  // Standard Template Task Note Update
  const handleUpdateTemplateTaskNote = (taskKey: string, newNote: string) => {
    const current = checklistData.templateTasks[taskKey] || { completed: false, notes: '' };
    const updated = {
      ...checklistData,
      templateTasks: {
        ...checklistData.templateTasks,
        [taskKey]: {
          ...current,
          notes: newNote
        }
      }
    };
    persistChecklist(updated);
  };

  // Add Custom Task ("Tugas Mandiri")
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [customPriority, setCustomPriority] = useState<PriorityLevel>('MEDIUM');

  const handleAddCustomTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;

    const newTask: CustomTaskItem = {
      id: `custom-task-${Date.now()}`,
      title: customTitle.trim(),
      notes: customNote.trim(),
      completed: false,
      priority: customPriority,
      role: selectedRole,
      period: activePeriod,
      createdAtDate: selectedDateStr
    };

    const updated = {
      ...checklistData,
      customTasks: [newTask, ...checklistData.customTasks]
    };

    persistChecklist(updated);
    setCustomTitle('');
    setCustomNote('');
    setIsAddingCustom(false);
  };

  // Custom Task Toggle
  const handleToggleCustomTask = (id: string) => {
    const updatedTasks = checklistData.customTasks.map(task => {
      if (task.id === id) {
        const nextCompleted = !task.completed;
        return {
          ...task,
          completed: nextCompleted,
          completedAt: nextCompleted ? formatTimeWIB() : undefined
        };
      }
      return task;
    });

    persistChecklist({
      ...checklistData,
      customTasks: updatedTasks
    });
  };

  // Custom Task Note Update
  const handleUpdateCustomTaskNote = (id: string, newNote: string) => {
    const updatedTasks = checklistData.customTasks.map(task => {
      if (task.id === id) {
        return { ...task, notes: newNote };
      }
      return task;
    });

    persistChecklist({
      ...checklistData,
      customTasks: updatedTasks
    });
  };

  // Custom Task Delete
  const handleDeleteCustomTask = (id: string) => {
    const updatedTasks = checklistData.customTasks.filter(task => task.id !== id);
    persistChecklist({
      ...checklistData,
      customTasks: updatedTasks
    });
  };

  // Fast Bulk Actions
  const handleMarkAllComplete = () => {
    const timeStr = formatTimeWIB();
    const newTemplates: Record<string, { completed: boolean; notes: string; completedAt?: string }> = {};

    currentDisplayItems.forEach((item) => {
      if (!item.isCustom && item.taskKey) {
        const existing = checklistData.templateTasks[item.taskKey] || { completed: false, notes: '' };
        newTemplates[item.taskKey] = {
          ...existing,
          completed: true,
          completedAt: existing.completedAt || timeStr
        };
      }
    });

    const newCustom = checklistData.customTasks.map(t => ({
      ...t,
      completed: true,
      completedAt: t.completedAt || timeStr
    }));

    persistChecklist({
      templateTasks: {
        ...checklistData.templateTasks,
        ...newTemplates
      },
      customTasks: newCustom
    });
  };

  const handleResetChecklist = () => {
    if (window.confirm('Reset semua centang checklist untuk periode ini? (Catatan/Note tidak akan dihapus)')) {
      const newTemplates: Record<string, { completed: boolean; notes: string; completedAt?: string }> = { ...checklistData.templateTasks };
      
      currentDisplayItems.forEach((item) => {
        if (!item.isCustom && item.taskKey && newTemplates[item.taskKey]) {
          newTemplates[item.taskKey] = {
            ...newTemplates[item.taskKey],
            completed: false,
            completedAt: undefined
          };
        }
      });

      const newCustom = checklistData.customTasks.map(t => ({
        ...t,
        completed: false,
        completedAt: undefined
      }));

      persistChecklist({
        templateTasks: newTemplates,
        customTasks: newCustom
      });
    }
  };

  // Date Shift Helpers
  const shiftDate = (days: number) => {
    setSelectedDateStr(prev => shiftDateString(prev, days));
  };

  const shiftWeek = (weeks: number) => {
    setSelectedDateStr(prev => shiftDateString(prev, weeks * 7));
  };

  const shiftMonth = (months: number) => {
    setSelectedDateStr(prev => shiftMonthString(prev, months));
  };

  // Format Indonesian Date Display
  const formattedDate = useMemo(() => {
    return formatIndonesianDateWIB(selectedDateStr);
  }, [selectedDateStr]);

  const isSelectedToday = selectedDateStr === todayStr;

  // Active Role Template Config
  const roleConfig = ROLE_SCHEDULE_TEMPLATES[selectedRole] || ROLE_SCHEDULE_TEMPLATES.MARKETING;

  // Unified Task Item definition for display & section grouping
  interface UnifiedTaskDisplayItem {
    id: string;
    taskKey?: string;
    isCustom: boolean;
    customId?: string;
    title: string;
    section?: string;
    notes: string;
    completed: boolean;
    completedAt?: string;
    priority?: PriorityLevel;
    roleName: string;
    isAutomated?: boolean;
  }

  // Build the list of items for the currently selected period
  const currentDisplayItems: UnifiedTaskDisplayItem[] = useMemo(() => {
    const items: UnifiedTaskDisplayItem[] = [];
    const periodConfig = roleConfig[activePeriod];

    if (periodConfig) {
      if (periodConfig.sections && periodConfig.sections.length > 0) {
        periodConfig.sections.forEach((sec, sIdx) => {
          sec.items.forEach((itemTitle, iIdx) => {
            const taskKey = `${activePeriod}_sec${sIdx}_${iIdx}_${itemTitle.substring(0, 20)}`;
            const state = checklistData.templateTasks[taskKey] || { completed: false, notes: '' };
            const isAuto = itemTitle.toLowerCase().includes('(otomatis by sistem)');
            items.push({
              id: taskKey,
              taskKey,
              isCustom: false,
              title: itemTitle,
              section: sec.sectionName,
              notes: state.notes || '',
              completed: !!state.completed,
              completedAt: state.completedAt,
              roleName: roleConfig.roleName,
              isAutomated: isAuto
            });
          });
        });
      } else if (periodConfig.items) {
        periodConfig.items.forEach((itemTitle, iIdx) => {
          const taskKey = `${activePeriod}_item_${iIdx}_${itemTitle.substring(0, 20)}`;
          const state = checklistData.templateTasks[taskKey] || { completed: false, notes: '' };
          const isAuto = itemTitle.toLowerCase().includes('(otomatis by sistem)');
          items.push({
            id: taskKey,
            taskKey,
            isCustom: false,
            title: itemTitle,
            notes: state.notes || '',
            completed: !!state.completed,
            completedAt: state.completedAt,
            roleName: roleConfig.roleName,
            isAutomated: isAuto
          });
        });
      }
    }

    // Add Custom Tasks relevant to current period
    checklistData.customTasks.forEach((cTask) => {
      if (!cTask.period || cTask.period === activePeriod) {
        items.push({
          id: cTask.id,
          isCustom: true,
          customId: cTask.id,
          title: cTask.title,
          notes: cTask.notes || '',
          completed: !!cTask.completed,
          completedAt: cTask.completedAt,
          priority: cTask.priority,
          roleName: 'Tugas Mandiri'
        });
      }
    });

    return items;
  }, [roleConfig, activePeriod, checklistData]);

  // Filtered items based on search and status
  const filteredItems = useMemo(() => {
    return currentDisplayItems.filter(item => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesNote = item.notes.toLowerCase().includes(q);
        const matchesSec = (item.section || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesNote && !matchesSec) return false;
      }

      if (statusFilter === 'COMPLETED' && !item.completed) return false;
      if (statusFilter === 'UNCOMPLETED' && item.completed) return false;
      if (statusFilter === 'CUSTOM' && !item.isCustom) return false;

      return true;
    });
  }, [currentDisplayItems, searchQuery, statusFilter]);

  // Group items by Section if applicable
  const groupedItems = useMemo(() => {
    const groups: { sectionTitle: string; items: UnifiedTaskDisplayItem[] }[] = [];
    const sectionMap = new Map<string, UnifiedTaskDisplayItem[]>();

    filteredItems.forEach(item => {
      const sec = item.section || (item.isCustom ? '⭐ Tugas Mandiri' : 'Daftar Tugas Utama');
      if (!sectionMap.has(sec)) {
        sectionMap.set(sec, []);
      }
      sectionMap.get(sec)!.push(item);
    });

    sectionMap.forEach((items, sectionTitle) => {
      groups.push({ sectionTitle, items });
    });

    return groups;
  }, [filteredItems]);

  // Task Statistics
  const totalTasksCount = currentDisplayItems.length;
  const completedTasksCount = currentDisplayItems.filter(t => t.completed).length;

  // Export Feedback Notification State
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  // Helper to compile structured Export Payload
  const getExportPayload = (): DailyTaskExportPayload => {
    let dateLabel = formattedDate;
    if (activePeriod === 'WEEKLY') {
      dateLabel = `Minggu: ${currentWeekInfo.label}`;
    } else if (activePeriod === 'MONTHLY') {
      dateLabel = `Bulan: ${currentMonthDisplay}`;
    }

    const completionRate = totalTasksCount > 0 
      ? Math.round((completedTasksCount / totalTasksCount) * 100) 
      : 0;

    const items: DailyTaskExportItem[] = currentDisplayItems.map((item, idx) => {
      let typeLabel = `SOP ${roleConfig.roleName}`;
      if (item.isCustom) typeLabel = 'Tugas Mandiri';
      else if (item.isAutomated) typeLabel = 'Otomatis by Sistem';

      return {
        no: idx + 1,
        section: item.section || (item.isCustom ? 'Tugas Mandiri' : 'Daftar Tugas Utama'),
        title: item.title,
        type: typeLabel,
        priority: item.priority || (item.isCustom ? 'NORMAL' : 'STANDAR SOP'),
        status: item.completed ? 'Selesai' : 'Belum Selesai',
        isCompleted: item.completed,
        completedAt: item.completedAt,
        notes: item.notes || ''
      };
    });

    return {
      userName: effectiveUser?.name || currentUser?.name || 'Pengguna',
      userRole: selectedRole,
      roleDisplayName: roleConfig.roleName,
      period: activePeriod,
      dateLabel,
      items,
      metrics: {
        total: totalTasksCount,
        completed: completedTasksCount,
        uncompleted: totalTasksCount - completedTasksCount,
        completionRate
      }
    };
  };

  // Export to Excel (.xlsx) Handler
  const handleExportExcel = () => {
    try {
      const payload = getExportPayload();
      exportDailyTasksToExcel(payload);
      setExportFeedback(`✓ Berhasil mengunduh Excel: Daily Task (${roleConfig.roleName})`);
      setTimeout(() => setExportFeedback(null), 4500);
    } catch (err) {
      console.error(err);
      alert('Gagal mengekspor file Excel. Silakan coba lagi.');
    }
  };

  // Export to PDF (.pdf) Handler
  const handleExportPDF = () => {
    try {
      const payload = getExportPayload();
      exportDailyTasksToPDF(payload);
      setExportFeedback(`✓ Berhasil mengunduh PDF: Daily Task (${roleConfig.roleName})`);
      setTimeout(() => setExportFeedback(null), 4500);
    } catch (err) {
      console.error(err);
      alert('Gagal mengekspor file PDF. Silakan coba lagi.');
    }
  };

  // Direct Print Dialog Handler
  const handlePrint = () => {
    try {
      const payload = getExportPayload();
      printDailyTasks(payload);
    } catch (err) {
      console.error(err);
      alert('Gagal membuka dialog cetak.');
    }
  };

  // Real-time Automated Metrics for System Review Items
  const systemMetrics = useMemo(() => {
    const totalWOs = workOrders.length;
    const approvedWOs = workOrders.filter(w => w.status === 'APPROVED').length;
    const inProgressWOs = workOrders.filter(w => w.status === 'IN_PROGRESS').length;
    const revisionWOs = workOrders.filter(w => w.status === 'REVISION').length;
    const inReviewWOs = workOrders.filter(w => w.status === 'IN_REVIEW').length;
    const queueWOs = workOrders.filter(w => w.status === 'QUEUE').length;
    const totalContent = contentPlans.length;
    const publishedContent = contentPlans.filter(c => c.status === 'PUBLISHED').length;
    const activeClientsCount = new Set(workOrders.map(w => w.clientName?.toLowerCase().trim()).filter(Boolean)).size;

    return {
      totalWOs,
      approvedWOs,
      inProgressWOs,
      revisionWOs,
      inReviewWOs,
      queueWOs,
      totalContent,
      publishedContent,
      activeClientsCount
    };
  }, [workOrders, contentPlans]);

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 overflow-hidden text-xs">
      {/* Top Header Bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-600/10 text-blue-600 border border-blue-200">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-bold text-slate-900">Checklist SOP & Tugas Berkala</h1>
              <span className="px-2 py-0.5 bg-blue-50 text-blue-700 font-bold text-[10px] rounded-full border border-blue-200">
                {roleConfig.icon} {roleConfig.roleName}
              </span>
            </div>
            <p className="text-slate-500 text-xs">
              Panduan tugas terstruktur untuk {roleConfig.roleName} — centang tugas yang dikerjakan dan simpan catatan harian/mingguan.
            </p>
          </div>
        </div>

        {/* Dynamic Period Date/Week/Month Navigation */}
        <div className="flex items-center gap-2 flex-wrap">
          {activePeriod === 'DAILY' && (
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-inner">
              <button
                onClick={() => shiftDate(-1)}
                className="p-1.5 hover:bg-white hover:text-blue-600 text-slate-600 rounded-lg transition cursor-pointer"
                title="Hari Sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="px-3 py-1 flex items-center gap-2 font-bold text-slate-800 text-xs select-none">
                <Calendar className="w-4 h-4 text-blue-600" />
                <span>{formattedDate}</span>
                {isSelectedToday && (
                  <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-[9px] rounded">
                    HARI INI
                  </span>
                )}
              </div>

              <button
                onClick={() => shiftDate(1)}
                className="p-1.5 hover:bg-white hover:text-blue-600 text-slate-600 rounded-lg transition cursor-pointer"
                title="Hari Berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {activePeriod === 'WEEKLY' && (
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-inner">
              <button
                onClick={() => shiftWeek(-1)}
                className="p-1.5 hover:bg-white hover:text-blue-600 text-slate-600 rounded-lg transition cursor-pointer"
                title="Minggu Sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="px-3 py-1 flex items-center gap-2 font-bold text-slate-800 text-xs select-none">
                <Calendar className="w-4 h-4 text-indigo-600" />
                <span>Minggu: {currentWeekInfo.label}</span>
              </div>

              <button
                onClick={() => shiftWeek(1)}
                className="p-1.5 hover:bg-white hover:text-blue-600 text-slate-600 rounded-lg transition cursor-pointer"
                title="Minggu Berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {activePeriod === 'MONTHLY' && (
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-inner">
              <button
                onClick={() => shiftMonth(-1)}
                className="p-1.5 hover:bg-white hover:text-blue-600 text-slate-600 rounded-lg transition cursor-pointer"
                title="Bulan Sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="px-3 py-1 flex items-center gap-2 font-bold text-slate-800 text-xs select-none">
                <Calendar className="w-4 h-4 text-purple-600" />
                <span>Bulan: {currentMonthDisplay}</span>
              </div>

              <button
                onClick={() => shiftMonth(1)}
                className="p-1.5 hover:bg-white hover:text-blue-600 text-slate-600 rounded-lg transition cursor-pointer"
                title="Bulan Berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {!isSelectedToday && activePeriod === 'DAILY' && (
            <button
              onClick={() => setSelectedDateStr(todayStr)}
              className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-xl border border-blue-200 transition cursor-pointer"
            >
              Hari Ini
            </button>
          )}

          {activePeriod === 'DAILY' && (
            <input
              type="date"
              value={selectedDateStr}
              onChange={(e) => e.target.value && setSelectedDateStr(e.target.value)}
              className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 outline-none cursor-pointer hover:border-blue-400"
            />
          )}
        </div>
      </div>

      {/* Role Selection & Active Bar */}
      <div className="px-6 py-3 bg-slate-100/80 border-b border-slate-200 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shrink-0">
        {/* User Account Switcher (Super Admin / Supervisor) + Role Tabs */}
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none flex-wrap">
          {isSuperAdminOrSupervisor && usersList.length > 0 && (
            <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
              <User className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">Pantau:</span>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="text-xs font-bold text-indigo-700 bg-transparent outline-none cursor-pointer"
              >
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role}) {u.id === currentUser?.id ? '★ (Anda)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Role Switcher */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {currentUser?.isSuperAdmin ? (
              <>
                <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5" />
                  Peran:
                </span>

                <button
                  onClick={() => setSelectedRole('MARKETING')}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1.5 cursor-pointer ${
                    selectedRole === 'MARKETING'
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>📣</span>
                  <span>Marketing</span>
                </button>

                <button
                  onClick={() => setSelectedRole('CONTENT_CREATOR')}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1.5 cursor-pointer ${
                    selectedRole === 'CONTENT_CREATOR'
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>📹</span>
                  <span>Konten Kreator</span>
                </button>

                <button
                  onClick={() => setSelectedRole('DESIGNER')}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1.5 cursor-pointer ${
                    selectedRole === 'DESIGNER'
                      ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/30'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>🎨</span>
                  <span>Desainer Grafis</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-800">{roleConfig.icon} {roleConfig.roleName}</span>
                <span className="text-[10px] text-slate-500 font-medium">({roleConfig.category})</span>
              </div>
            )}
          </div>
        </div>

        {/* Global AI Assistant & Export / Print Action Group */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {/* Export & Print Button Group */}
          <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold text-slate-500 px-1.5 hidden sm:inline">Cetak / Ekspor:</span>
            
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 font-bold text-xs rounded-lg shadow-2xs flex items-center gap-1.5 transition cursor-pointer active:scale-95"
              title="Ekspor daftar tugas & catatan ke Microsoft Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 font-bold text-xs rounded-lg shadow-2xs flex items-center gap-1.5 transition cursor-pointer active:scale-95"
              title="Ekspor laporan tugas & checklist ke dokumen PDF (.pdf)"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-800 text-slate-700 hover:text-white border border-slate-200 hover:border-slate-800 font-bold text-xs rounded-lg shadow-2xs flex items-center gap-1.5 transition cursor-pointer active:scale-95"
              title="Buka dialog cetak printer (Print Preview)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cetak</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveAiContext({
                role: selectedRole,
                topic: `Bantu susun strategi dan checklist harian untuk ${roleConfig.roleName}`
              });
              setIsAiModalOpen(true);
            }}
            className="px-3.5 py-1.5 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:from-indigo-700 hover:to-pink-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Asisten AI ({roleConfig.roleName})</span>
          </button>
        </div>
      </div>

      {/* Main Period Selector Tabs: DAILY, WEEKLY, MONTHLY */}
      <div className="bg-white px-6 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setActivePeriod('DAILY')}
            className={`px-4 py-1.5 rounded-lg font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
              activePeriod === 'DAILY'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <span>☀️</span>
            <span>DAILY (Harian)</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePeriod('WEEKLY')}
            className={`px-4 py-1.5 rounded-lg font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
              activePeriod === 'WEEKLY'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <span>📅</span>
            <span>WEEKLY (Mingguan)</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePeriod('MONTHLY')}
            className={`px-4 py-1.5 rounded-lg font-bold text-xs transition flex items-center gap-2 cursor-pointer ${
              activePeriod === 'MONTHLY'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <span>📊</span>
            <span>MONTHLY (Bulanan)</span>
            <span className={`px-1.5 py-0.2 rounded-md text-[9px] font-mono font-bold ${
              activePeriod === 'MONTHLY' ? 'bg-purple-700 text-white' : 'bg-purple-100 text-purple-700'
            }`}>
              ⚡ Otomatis Sistem
            </span>
          </button>
        </div>

        {/* Fast Progress Counter Badge */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700">
            <CheckCircle2 className={`w-4 h-4 ${completedTasksCount > 0 ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span className="font-semibold text-slate-500">Terselesaikan:</span>
            <span className="font-bold text-slate-900">
              {completedTasksCount} / {totalTasksCount}
            </span>
          </div>

          <button
            onClick={handleMarkAllComplete}
            className="px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 font-bold text-xs rounded-xl border border-slate-200 transition cursor-pointer"
            title="Tandai semua tugas selesai"
          >
            Centang Semua
          </button>

          <button
            onClick={handleResetChecklist}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-slate-200 transition cursor-pointer"
            title="Reset checklist"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Checklist Body & Action Controls */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
        {/* Export Feedback Alert Notification */}
        {exportFeedback && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-800 px-4 py-2.5 rounded-2xl flex items-center justify-between gap-2 shadow-xs animate-in fade-in duration-200">
            <div className="flex items-center gap-2 font-bold text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{exportFeedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportFeedback(null)}
              className="text-emerald-600 hover:text-emerald-900 font-bold text-xs cursor-pointer px-1.5 py-0.5 rounded-lg hover:bg-emerald-100"
            >
              ✕
            </button>
          </div>
        )}

        {/* Search, Filter, and Add Custom Task Bar */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari tugas, catatan, atau bagian..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition bg-slate-50"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-end flex-wrap">
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 text-slate-700 font-bold outline-none cursor-pointer"
              >
                <option value="ALL">Semua Tugas ({totalTasksCount})</option>
                <option value="UNCOMPLETED">Belum Selesai ({totalTasksCount - completedTasksCount})</option>
                <option value="COMPLETED">Sudah Selesai ({completedTasksCount})</option>
                <option value="CUSTOM">Tugas Mandiri Saja</option>
              </select>
            </div>

            <button
              onClick={() => setIsAddingCustom(!isAddingCustom)}
              className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition cursor-pointer ${
                isAddingCustom 
                  ? 'bg-slate-200 text-slate-700' 
                  : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Tugas Mandiri</span>
            </button>
          </div>
        </div>

        {/* Add Custom Task Form Drawer */}
        {isAddingCustom && (
          <form onSubmit={handleAddCustomTask} className="bg-white p-4 rounded-2xl border-2 border-blue-200 shadow-md space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-xs flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" />
                Tambah Tugas Tambahan / Mandiri ({activePeriod})
              </h3>
              <button 
                type="button" 
                onClick={() => setIsAddingCustom(false)} 
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Judul / Kegiatan</label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Follow-up klien prioritas A, riset visual 3D..."
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Prioritas</label>
                <select
                  value={customPriority}
                  onChange={(e) => setCustomPriority(e.target.value as PriorityLevel)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-blue-500 outline-none font-semibold"
                >
                  <option value="LOW">🔵 Low</option>
                  <option value="MEDIUM">🟡 Medium</option>
                  <option value="HIGH">🟠 High</option>
                  <option value="URGENT">🔴 Urgent</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Catatan / Link Awal</label>
                <input
                  type="text"
                  placeholder="Catatan tambahan..."
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsAddingCustom(false)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs"
              >
                Simpan Tugas
              </button>
            </div>
          </form>
        )}

        {/* Grouped Checklist Display */}
        <div className="space-y-4">
          {groupedItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
              <ClipboardList className="w-8 h-8 mx-auto text-slate-300 mb-2" />
              <p className="font-semibold">Tidak ada tugas yang sesuai filter.</p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="mt-2 text-blue-600 hover:underline font-bold text-xs"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            groupedItems.map((group, gIdx) => (
              <div key={`group-${gIdx}`} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                {/* Section Header */}
                <div className="bg-slate-100/70 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800 text-xs uppercase tracking-wide">
                      {group.sectionTitle}
                    </span>
                    <span className="px-2 py-0.2 bg-white text-slate-600 border border-slate-200 rounded-full font-mono text-[10px] font-bold">
                      {group.items.filter(i => i.completed).length} / {group.items.length} Selesai
                    </span>
                  </div>
                </div>

                {/* Items in this Section */}
                <div className="divide-y divide-slate-100">
                  {group.items.map((item, rowIdx) => {
                    const isAutomated = item.isAutomated;
                    const isWorkOrderAction = item.title.toLowerCase().includes('membuat wo') || item.title.toLowerCase().includes('membuat work order') || item.title.toLowerCase().includes('buat wo');
                    const isAiAction = item.title.toLowerCase().includes('generate ai') || item.title.toLowerCase().includes('ai generation');
                    const isContentPlanAction = item.title.toLowerCase().includes('content plan') || item.title.toLowerCase().includes('content planning');

                    return (
                      <div
                        key={item.id}
                        className={`p-4 transition flex flex-col gap-3 ${
                          item.completed 
                            ? 'bg-emerald-50/30 hover:bg-emerald-50/50' 
                            : isAutomated
                            ? 'bg-purple-50/20 hover:bg-purple-50/40 border-l-4 border-l-purple-500'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                          {/* Left: Checkbox + Title + Badges */}
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            {/* Interactive Custom Checkbox Button */}
                            <button
                              type="button"
                              onClick={() => {
                                if (item.isCustom && item.customId) {
                                  handleToggleCustomTask(item.customId);
                                } else if (item.taskKey) {
                                  handleToggleTemplateTask(item.taskKey);
                                }
                              }}
                              className={`w-6 h-6 rounded-lg flex items-center justify-center transition shrink-0 mt-0.5 border cursor-pointer ${
                                item.completed
                                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                  : 'bg-white border-slate-300 hover:border-blue-500 text-transparent'
                              }`}
                              title={item.completed ? 'Tandai belum selesai' : 'Tandai selesai'}
                            >
                              <Check className="w-4 h-4 stroke-[3]" />
                            </button>

                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-[10px] text-slate-400 font-bold">
                                  #{rowIdx + 1}
                                </span>
                                
                                <h4 className={`text-xs font-bold transition ${
                                  item.completed 
                                    ? 'line-through text-slate-500 font-medium' 
                                    : 'text-slate-900 font-semibold'
                                }`}>
                                  {item.title}
                                </h4>

                                {item.isCustom ? (
                                  <span className="px-2 py-0.2 bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[9px] rounded-full shrink-0">
                                    ⭐ Tugas Mandiri
                                  </span>
                                ) : isAutomated ? (
                                  <span className="px-2 py-0.2 bg-purple-100 text-purple-800 border border-purple-300 font-bold text-[9px] rounded-full shrink-0 flex items-center gap-1">
                                    <Zap className="w-2.5 h-2.5 text-purple-600" />
                                    <span>Otomatis by Sistem</span>
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.2 bg-slate-100 text-slate-600 border border-slate-200 font-semibold text-[9px] rounded-full shrink-0">
                                    SOP {roleConfig.roleName}
                                  </span>
                                )}

                                {item.priority && (
                                  <span className={`px-1.5 py-0.2 font-bold text-[9px] rounded shrink-0 ${
                                    item.priority === 'URGENT' 
                                      ? 'bg-rose-100 text-rose-800 border border-rose-300' 
                                      : item.priority === 'HIGH'
                                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                      : 'bg-blue-100 text-blue-800 border border-blue-300'
                                  }`}>
                                    {item.priority}
                                  </span>
                                )}

                                {item.completed && item.completedAt && (
                                  <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1 bg-emerald-100/60 px-1.5 py-0.2 rounded">
                                    <Clock className="w-3 h-3" />
                                    Selesai {item.completedAt}
                                  </span>
                                )}

                                {/* Contextual Action Buttons */}
                                {isWorkOrderAction && onOpenCreateWorkOrder && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenCreateWorkOrder();
                                    }}
                                    className="px-2 py-0.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-[9px] rounded-full shadow-2xs flex items-center gap-1 transition shrink-0 cursor-pointer"
                                    title="Buka Form Pembuatan Work Order Baru"
                                  >
                                    <Plus className="w-2.5 h-2.5" />
                                    <span>+ Buat WO</span>
                                  </button>
                                )}

                                {isAiAction && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveAiContext({
                                        role: selectedRole,
                                        topic: item.notes || item.title,
                                        taskKey: item.taskKey,
                                        customId: item.customId
                                      });
                                      setIsAiModalOpen(true);
                                    }}
                                    className="px-2.5 py-0.5 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 hover:from-indigo-700 hover:to-pink-700 active:scale-95 text-white font-bold text-[9px] rounded-full shadow-2xs flex items-center gap-1 transition shrink-0 cursor-pointer animate-pulse"
                                    title="Buka Asisten AI untuk konsep desain, ide hook, atau script"
                                  >
                                    <Sparkles className="w-2.5 h-2.5" />
                                    <span>✨ Buka AI Studio</span>
                                  </button>
                                )}

                                {isContentPlanAction && onViewChange && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onViewChange('content_plan');
                                    }}
                                    className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-[9px] rounded-full shadow-2xs flex items-center gap-1 transition shrink-0 cursor-pointer"
                                    title="Buka Matrix Content Plan"
                                  >
                                    <Calendar className="w-2.5 h-2.5" />
                                    <span>Buka Content Plan</span>
                                  </button>
                                )}
                              </div>

                              {/* Note / Keterangan Column Input */}
                              <div className="pt-1 flex items-center gap-2">
                                <div className="relative flex-1">
                                  <MessageSquare className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                                  <input
                                    type="text"
                                    value={item.notes}
                                    placeholder="Keterangan / Note: ketik hasil tugas, feedback, link, atau kendala di sini..."
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (item.isCustom && item.customId) {
                                        handleUpdateCustomTaskNote(item.customId, val);
                                      } else if (item.taskKey) {
                                        handleUpdateTemplateTaskNote(item.taskKey, val);
                                      }
                                    }}
                                    className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border outline-none transition font-medium ${
                                      item.notes 
                                        ? 'bg-amber-50/40 border-amber-300 text-slate-800 focus:bg-white focus:ring-2 focus:ring-amber-400' 
                                        : 'bg-slate-50 border-slate-200 text-slate-600 focus:bg-white focus:ring-2 focus:ring-blue-400'
                                    }`}
                                  />
                                </div>

                                {/* Quick AI button for any task note */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveAiContext({
                                      role: selectedRole,
                                      topic: item.title,
                                      taskKey: item.taskKey,
                                      customId: item.customId
                                    });
                                    setIsAiModalOpen(true);
                                  }}
                                  className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition border border-indigo-200 shrink-0 cursor-pointer"
                                  title="Bantu isi catatan / hasil tugas dengan AI"
                                >
                                  <Wand2 className="w-3.5 h-3.5" />
                                </button>

                                {item.isCustom && item.customId && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustomTask(item.customId!)}
                                    className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition border border-rose-200 shrink-0 cursor-pointer"
                                    title="Hapus Tugas Mandiri"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Live Automated Metrics Box for System Review Items */}
                        {isAutomated && (
                          <div className="mt-1 p-3 bg-purple-50/80 rounded-xl border border-purple-200 space-y-2">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div className="flex items-center gap-1.5 font-bold text-purple-900 text-[11px]">
                                <Activity className="w-3.5 h-3.5 text-purple-600" />
                                <span>Ringkasan Metrik Live Sistem ({currentMonthDisplay})</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {onViewChange && (
                                  <button
                                    type="button"
                                    onClick={() => onViewChange('analytics')}
                                    className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] rounded-lg shadow-2xs flex items-center gap-1 transition cursor-pointer"
                                  >
                                    <BarChart3 className="w-3 h-3" />
                                    <span>Buka Dashboard Analitik</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                              <div className="bg-white p-2 rounded-lg border border-purple-100 shadow-2xs">
                                <div className="text-[10px] text-slate-500 font-semibold">Total Work Order</div>
                                <div className="text-sm font-bold text-purple-900">{systemMetrics.totalWOs}</div>
                              </div>
                              <div className="bg-white p-2 rounded-lg border border-purple-100 shadow-2xs">
                                <div className="text-[10px] text-slate-500 font-semibold">Selesai (Approved)</div>
                                <div className="text-sm font-bold text-emerald-600">{systemMetrics.approvedWOs}</div>
                              </div>
                              <div className="bg-white p-2 rounded-lg border border-purple-100 shadow-2xs">
                                <div className="text-[10px] text-slate-500 font-semibold">Revisi / Review</div>
                                <div className="text-sm font-bold text-amber-600">{systemMetrics.revisionWOs + systemMetrics.inReviewWOs}</div>
                              </div>
                              <div className="bg-white p-2 rounded-lg border border-purple-100 shadow-2xs">
                                <div className="text-[10px] text-slate-500 font-semibold">Konten Diterbitkan</div>
                                <div className="text-sm font-bold text-indigo-600">{systemMetrics.publishedContent} / {systemMetrics.totalContent}</div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* AI Creative Assistant Modal */}
      {isAiModalOpen && (
        <AiGenerateModal
          isOpen={isAiModalOpen}
          onClose={() => {
            setIsAiModalOpen(false);
            setActiveAiContext(null);
          }}
          initialRole={activeAiContext?.role || selectedRole}
          initialTopic={activeAiContext?.topic || ''}
          onApplyToTaskNote={(aiText) => {
            if (activeAiContext?.customId) {
              handleUpdateCustomTaskNote(activeAiContext.customId, aiText);
            } else if (activeAiContext?.taskKey) {
              handleUpdateTemplateTaskNote(activeAiContext.taskKey, aiText);
            }
          }}
        />
      )}
    </div>
  );
};
