import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  deleteDoc, 
  writeBatch,
  onSnapshot,
  setLogLevel
} from 'firebase/firestore';
import fs from 'fs';
import path from 'path';
import { WorkOrder, ContentPlanItem, ClientData, UserAccount, AppNotification, DailyTaskRecord, InsightReport } from '../src/types';
import { INITIAL_WORK_ORDERS, INITIAL_CONTENT_PLANS, INITIAL_CLIENTS, INITIAL_NOTIFICATIONS } from '../src/data/initialData';
import { DEMO_USERS } from '../src/types';

// Suppress internal gRPC idle stream disconnection and quota logs
setLogLevel('silent');

let db: any = null;
let isQuotaExhausted = false;
let quotaExhaustedSince: number | null = null;
const QUOTA_RETRY_INTERVAL_MS = 15 * 60 * 1000; // Check again after 15 minutes

export const FIRESTORE_DATABASE_ID = 'ai-studio-workorderdesignm-313347c7-a788-44e1-a76e-bf87e36ec126';

try {
  const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(raw);
    const app = !getApps().length ? initializeApp(config) : getApp();
    db = getFirestore(app, FIRESTORE_DATABASE_ID);
    console.log('✅ Firebase Firestore connected successfully (Project:', config.projectId, ', DB:', FIRESTORE_DATABASE_ID, ')');
  }
} catch (err: any) {
  console.warn('⚠️ Firebase init skipped or failed:', err.message);
}

export { db };

// Helper to check if error is due to Firestore quota exhaustion
function isQuotaExhaustedError(err: any): boolean {
  if (!err) return false;
  const msg = (err.message || String(err)).toLowerCase();
  const code = (err.code || '').toLowerCase();
  return (
    code.includes('resource-exhausted') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('free daily write units') ||
    msg.includes('quota exceeded')
  );
}

function handleFirestoreQuotaError(op: string, err: any) {
  if (isQuotaExhaustedError(err)) {
    if (!isQuotaExhausted) {
      isQuotaExhausted = true;
      quotaExhaustedSince = Date.now();
      console.warn(`⚠️ [Firestore Quota] Daily Free Tier Write limit reached during ${op}. Falling back to in-memory state & SSE real-time engine.`);
    }
  } else {
    console.warn(`Firestore ${op} error:`, err?.message || err);
  }
}

// Helper to recursively strip undefined properties for Firestore compatibility
export function sanitizeForFirestore(data: any): any {
  if (data === null || data === undefined) return null;
  return JSON.parse(JSON.stringify(data));
}

// Initialize / Hydrate collections from Firestore and attach real-time onSnapshot listeners
export async function initFirestoreDatabase(
  setWorkOrders: (data: WorkOrder[]) => void,
  setContentPlans: (data: ContentPlanItem[]) => void,
  setClients: (data: ClientData[]) => void,
  setUsers: (data: UserAccount[]) => void,
  setDailyTasks?: (data: DailyTaskRecord[]) => void,
  broadcastSSE?: (event: string, data: any) => void,
  setNotifications?: (data: AppNotification[]) => void,
  setInsightReports?: (data: InsightReport[]) => void
) {
  if (!db) return;

  try {
    // 1. Work Orders Initial Seed check
    if (!isQuotaExhausted) {
      try {
        const woSnap = await getDocs(collection(db, 'workOrders'));
        if (woSnap.empty && !isQuotaExhausted) {
          console.log('🌱 Seeding initial Work Orders to Firestore...');
          for (const wo of INITIAL_WORK_ORDERS) {
            await setDoc(doc(db, 'workOrders', wo.id), sanitizeForFirestore(wo));
          }
        }
      } catch (err) {
        handleFirestoreQuotaError('seed workOrders', err);
      }
    }

    // 2. Content Plans Initial Seed check
    if (!isQuotaExhausted) {
      try {
        const cpSnap = await getDocs(collection(db, 'contentPlans'));
        if (cpSnap.empty && !isQuotaExhausted) {
          console.log('🌱 Seeding initial Content Plans to Firestore...');
          for (const cp of INITIAL_CONTENT_PLANS) {
            await setDoc(doc(db, 'contentPlans', cp.id), sanitizeForFirestore(cp));
          }
        }
      } catch (err) {
        handleFirestoreQuotaError('seed contentPlans', err);
      }
    }

    // 3. Clients Initial Seed check
    if (!isQuotaExhausted) {
      try {
        const clientSnap = await getDocs(collection(db, 'clients'));
        if (clientSnap.empty && !isQuotaExhausted) {
          console.log('🌱 Seeding initial Clients to Firestore...');
          for (const cl of INITIAL_CLIENTS) {
            await setDoc(doc(db, 'clients', cl.id), sanitizeForFirestore(cl));
          }
        }
      } catch (err) {
        handleFirestoreQuotaError('seed clients', err);
      }
    }

    // 4. Users Initial Seed check
    if (!isQuotaExhausted) {
      try {
        const userSnap = await getDocs(collection(db, 'users'));
        if (userSnap.empty && !isQuotaExhausted) {
          console.log('🌱 Seeding initial Users to Firestore...');
          for (const u of DEMO_USERS) {
            await setDoc(doc(db, 'users', u.id), sanitizeForFirestore(u));
          }
        }
      } catch (err) {
        handleFirestoreQuotaError('seed users', err);
      }
    }

    // 5. Notifications Initial Seed check
    if (setNotifications && !isQuotaExhausted) {
      try {
        const notifSnap = await getDocs(collection(db, 'notifications'));
        if (notifSnap.empty && !isQuotaExhausted) {
          for (const n of INITIAL_NOTIFICATIONS) {
            await setDoc(doc(db, 'notifications', n.id), sanitizeForFirestore(n));
          }
        }
      } catch (err) {
        handleFirestoreQuotaError('seed notifications', err);
      }
    }

    // ==========================================
    // Attach Real-Time Firestore onSnapshot Listeners
    // ==========================================
    
    // Work Orders Listener
    onSnapshot(collection(db, 'workOrders'), (snapshot) => {
      const items: WorkOrder[] = [];
      snapshot.forEach(d => items.push(d.data() as WorkOrder));
      items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setWorkOrders(items);
      if (broadcastSSE) broadcastSSE('workOrdersUpdated', items);
    }, (err) => {
      handleFirestoreQuotaError('onSnapshot workOrders', err);
    });

    // Content Plans Listener
    onSnapshot(collection(db, 'contentPlans'), (snapshot) => {
      const items: ContentPlanItem[] = [];
      snapshot.forEach(d => items.push(d.data() as ContentPlanItem));
      items.sort((a, b) => new Date(b.publishDate || 0).getTime() - new Date(a.publishDate || 0).getTime());
      setContentPlans(items);
      if (broadcastSSE) broadcastSSE('contentPlansUpdated', items);
    }, (err) => {
      handleFirestoreQuotaError('onSnapshot contentPlans', err);
    });

    // Clients Listener
    onSnapshot(collection(db, 'clients'), (snapshot) => {
      const items: ClientData[] = [];
      snapshot.forEach(d => items.push(d.data() as ClientData));
      setClients(items);
      if (broadcastSSE) broadcastSSE('clientsUpdated', items);
    }, (err) => {
      handleFirestoreQuotaError('onSnapshot clients', err);
    });

    // Users Listener
    onSnapshot(collection(db, 'users'), (snapshot) => {
      const items: UserAccount[] = [];
      snapshot.forEach(d => items.push(d.data() as UserAccount));
      setUsers(items);
      if (broadcastSSE) broadcastSSE('usersUpdated', items);
    }, (err) => {
      handleFirestoreQuotaError('onSnapshot users', err);
    });

    // Daily Tasks Listener
    if (setDailyTasks) {
      onSnapshot(collection(db, 'dailyTasks'), (snapshot) => {
        const items: DailyTaskRecord[] = [];
        snapshot.forEach(d => items.push(d.data() as DailyTaskRecord));
        setDailyTasks(items);
      }, (err) => {
        handleFirestoreQuotaError('onSnapshot dailyTasks', err);
      });
    }

    // Notifications Listener
    if (setNotifications) {
      onSnapshot(collection(db, 'notifications'), (snapshot) => {
        const items: AppNotification[] = [];
        snapshot.forEach(d => items.push(d.data() as AppNotification));
        items.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
        setNotifications(items);
      }, (err) => {
        handleFirestoreQuotaError('onSnapshot notifications', err);
      });
    }

    // Insight Reports Listener
    if (setInsightReports) {
      onSnapshot(collection(db, 'insightReports'), (snapshot) => {
        const items: InsightReport[] = [];
        snapshot.forEach(d => items.push(d.data() as InsightReport));
        items.sort((a, b) => new Date(b.publishedDate || b.createdAt || 0).getTime() - new Date(a.publishedDate || a.createdAt || 0).getTime());
        setInsightReports(items);
        if (broadcastSSE) broadcastSSE('insightReportsUpdated', items);
      }, (err) => {
        handleFirestoreQuotaError('onSnapshot insightReports', err);
      });
    }

    console.log('✨ Firestore real-time synchronization active across all collections!');
  } catch (err: any) {
    handleFirestoreQuotaError('hydrating data from Firestore', err);
  }
}

// Helpers for syncing operations
export async function syncDocToFirestore(collectionName: string, id: string, data: any) {
  if (!db || !id) return;
  // Check if we are currently in quota cooldown
  if (isQuotaExhausted && quotaExhaustedSince) {
    if (Date.now() - quotaExhaustedSince < QUOTA_RETRY_INTERVAL_MS) {
      return; // Skip cloud write silently during cooldown, relying on in-memory store
    } else {
      // Cooldown expired, attempt a write to test if quota has reset
      isQuotaExhausted = false;
    }
  }

  try {
    await setDoc(doc(db, collectionName, id), sanitizeForFirestore(data), { merge: true });
  } catch (err: any) {
    handleFirestoreQuotaError(`sync (${collectionName}/${id})`, err);
  }
}

export async function deleteDocFromFirestore(collectionName: string, id: string) {
  if (!db || !id) return;
  if (isQuotaExhausted && quotaExhaustedSince) {
    if (Date.now() - quotaExhaustedSince < QUOTA_RETRY_INTERVAL_MS) {
      return;
    } else {
      isQuotaExhausted = false;
    }
  }

  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (err: any) {
    handleFirestoreQuotaError(`delete (${collectionName}/${id})`, err);
  }
}
