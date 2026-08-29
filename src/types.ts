export type WorkOrderStatus = 
  | 'QUEUE' 
  | 'IN_PROGRESS' 
  | 'IN_REVIEW' 
  | 'REVISION' 
  | 'APPROVED';

export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type DesignCategory = 
  | 'Social Media Post'
  | 'Branding & Logo'
  | 'Banner & Flysheet'
  | 'Packaging Design'
  | 'UI/UX Mobile/Web'
  | 'Video & Motion Graphic'
  | 'Illustrations / Character'
  | 'Lainnya';

export type UserRole = 'MARKETING' | 'DESIGNER' | 'CLIENT' | 'SUPERVISOR' | 'CONTENT_CREATOR';

export type ContentPlatform = 'Instagram' | 'TikTok' | 'YouTube' | 'LinkedIn' | 'Facebook' | 'Twitter/X' | 'Website / Blog' | 'Shopee' | 'WhatsApp';
export type ContentPillar = 'Edukasi' | 'Promosi' | 'Branding' | 'Engagement' | 'Entertainment' | 'Product Showcase' | 'Testimonial / Review' | 'Lainnya';
export type ContentFormat = 'Single Post' | 'Carousel Post' | 'Reel / Short Video' | 'Story' | 'Long Video' | 'Article / Infographic';
export type ContentPlanStatus = 'Draft' | 'In Review' | 'Approved' | 'Scheduled' | 'Published';

export interface ContentPlanLinkItem {
  id?: string;
  title?: string;
  url: string;
}

export interface ContentPlanItem {
  id: string;
  publishDate: string; // YYYY-MM-DD
  clientName: string;
  platform: ContentPlatform;
  pillar: ContentPillar;
  titleTopic: string;
  format: ContentFormat;
  designerOrCreator: string;
  status: ContentPlanStatus;
  link?: string;
  links?: ContentPlanLinkItem[];
  imageReferences?: string[];
  notes?: string;
  createdByName?: string;
  createdByRole?: UserRole;
  linkedWorkOrderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomTaskItem {
  id: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: PriorityLevel;
  role: string;
  createdAtDate: string; // YYYY-MM-DD
  completedAt?: string;
}

export interface StoredChecklistData {
  templateTasks: Record<number, { completed: boolean; notes: string; completedAt?: string }>;
  customTasks: CustomTaskItem[];
}

export interface DailyTaskRecord {
  id: string; // e.g. `${userId}_${date}`
  userId: string;
  userName: string;
  userRole: UserRole;
  date: string; // YYYY-MM-DD
  templateTasks: Record<number, { completed: boolean; notes: string; completedAt?: string }>;
  customTasks: CustomTaskItem[];
  completedCount: number;
  totalCount: number;
  complianceRate: number; // percentage 0 - 100
  updatedAt: string;
}

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  email?: string;
  contact?: string;
  address?: string;
  password?: string;
  role: UserRole;
  avatar: string;
  isSuperAdmin?: boolean;
  title: string;
  createdAt?: string;
}

export const INITIAL_SUPERADMIN: UserAccount = {
  id: 'user-artha-01',
  name: 'Artha',
  username: 'artha',
  email: 'artha@designflow.com',
  contact: '08123456789',
  address: 'Jakarta, Indonesia',
  password: 'user1234',
  role: 'SUPERVISOR',
  avatar: 'AR',
  isSuperAdmin: true,
  title: 'Super Admin',
  createdAt: '2026-08-01T08:00:00Z'
};

export const DEMO_USERS: UserAccount[] = [INITIAL_SUPERADMIN];

export interface CommentFeedback {
  id: string;
  author: string;
  role: UserRole;
  text: string;
  timestamp: string;
  type?: 'general' | 'revision_note' | 'approval_note';
}

export interface StorySlideItem {
  id?: string;
  slideNumber: number;
  url: string;
  title?: string;
  caption?: string;
}

export interface DesignRevision {
  id: string;
  versionNumber: number;
  previewUrl: string;
  fileLink: string;
  storySlides?: StorySlideItem[];
  designerNotes?: string;
  uploadedAt: string;
  uploadedBy: string;
  feedbackFromMarketing?: string;
  feedbackFromClient?: string;
  status: 'SUBMITTED' | 'REVISED' | 'APPROVED';
}

export type WorkOrderType = 'PARENT' | 'CHILD' | 'STANDARD';

export interface ClientData {
  id: string;
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
  createdAt: string;
}

export interface WorkOrder {
  id: string; // e.g., "WO-2026-001"
  clientName: string;
  marketingName: string;
  designerName?: string;
  projectName: string;
  category: DesignCategory;
  briefDetails: string;
  targetDeadline: string; // ISO String or YYYY-MM-DD
  initialTimeEstimate?: string; // e.g. "2 Hari" or "12 Jam"
  designerTimeEstimate?: string; // e.g. "Selesai 05 Agu 2026 15:00"
  priority: PriorityLevel;
  status: WorkOrderStatus;
  progressPercent: number; // 0 to 100
  editCount?: number; // Number of times edited / revised
  
  // Parent-Child Structure (Induk & Anak)
  orderType?: WorkOrderType; // 'PARENT' (Induk/Master), 'CHILD' (Anak/Sub-Task), 'STANDARD' (Biasa)
  parentWorkOrderId?: string; // ID of parent work order if orderType === 'CHILD'
  parentWorkOrderTitle?: string; // Project title of parent work order for easy reference
  targetChildCount?: number; // Target number of contents/sub-tasks for parent (e.g. 12 konten sebulan)
  childWorkOrderIds?: string[]; // IDs of children work orders
  childCount?: number; // Total number of child work orders created
  completedChildCount?: number; // Number of approved child work orders
  
  // Dependencies & Pre-requisite Links
  dependencies?: string[]; // IDs of prerequisite Work Orders (must be APPROVED before this order can proceed)
  
  // Design Deliverables & Files
  currentPreviewUrl?: string;
  fileLink?: string; // e.g. Google Drive / Figma / Master File Link
  storySlides?: StorySlideItem[]; // Multi-slide uploads for Story (5-10 stories per day)
  assetLinks?: ContentPlanLinkItem[]; // Asset links imported from Content Plan or attached
  referenceImages?: string[]; // Reference image URLs / base64 imported from Content Plan
  
  // Feedback
  clientFeedback?: string;
  marketingFeedback?: string;
  
  // Creator and Content Plan Linkage
  createdByName?: string;
  createdByRole?: UserRole;
  createdById?: string;
  linkedContentPlanId?: string;

  // History & Comments
  revisions: DesignRevision[];
  comments: CommentFeedback[];
  
  // Timestamps
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  workOrderId: string;
  title: string;
  message: string;
  type: 'CREATED' | 'ASSIGNED' | 'SUBMITTED' | 'REVISION_REQUESTED' | 'APPROVED' | 'COMMENT' | 'UPDATED';
  timestamp: string;
  isRead: boolean;
  actorName: string;
  actorRole: UserRole;
}

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  sheetName: string;
  webhookUrl?: string;
  lastSyncedAt?: string;
  isConnected: boolean;
  autoSync: boolean;
}

export type InsightPlatformType = 'SHOPEE_VIDEO' | 'TIKTOK' | 'INSTAGRAM_STORY';
export type InsightReportStatus = 'PENDING' | 'FILLED' | 'REVIEWED';

export interface InsightSlideMetric {
  slideNumber: number;
  title?: string;
  url?: string;
  views?: number;
  forwardTaps?: number;
  backTaps?: number;
  exits?: number;
  replies?: number;
}

export interface InsightReport {
  id: string; // e.g. "INS-2026-001"
  platformType: InsightPlatformType;
  workOrderId?: string;
  contentPlanId?: string;
  clientName: string;
  titleTopic: string;
  categoryOrFormat: string; // e.g. "Reel / Short Video", "Long Video", "Story"
  
  // Design & Asset References (diambil dari hasil design)
  previewUrl?: string;
  fileLink?: string;
  storySlides?: StorySlideItem[];
  designerName?: string;
  marketingOrCreatorName?: string;
  publishedDate: string; // YYYY-MM-DD
  publishedUrl?: string; // Live post / video link

  // Status Pengisian Insight
  status: InsightReportStatus;

  // Common Universal Metrics
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  reach?: number;
  impressions?: number;
  engagementRate?: number; // %

  // Shopee Video Specific
  shopeeOrders?: number; // Jumlah pesanan produk terjual dari video
  shopeeGmv?: number; // Total Omset / GMV Penjualan (Rp)
  shopeeProductClicks?: number; // Klik Keranjang Oranye / Klik Produk
  averageWatchTimeSeconds?: number; // Durasi tonton rata-rata video (detik)

  // TikTok Specific
  saves?: number; // Bookmark / Disimpan
  totalPlayTimeHours?: number; // Total durasi tonton video
  fullWatchRatePercent?: number; // % Tonton Tuntas (Retention)
  newFollowers?: number; // Pertambahan follower dari video

  // Instagram Story Specific (Daily / Multi-Slide)
  storyReplies?: number; // DM / Balasan Story
  storyLinkClicks?: number; // Klik Stiker Tautan
  storyExits?: number; // Keluar sebelum selesai
  storyForwardTaps?: number; // Ketuk Maju
  storyBackTaps?: number; // Ketuk Kembali
  storySlideCount?: number; // Jumlah slide story (cth: 5-10 story)
  storyPerSlideMetrics?: InsightSlideMetric[];

  // Evaluasi & Catatan
  notes?: string;
  keyLearning?: string; // Insight pembelajaran penting
  
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

