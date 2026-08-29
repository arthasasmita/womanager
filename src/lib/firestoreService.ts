import { db, collection, doc, setDoc, getDocs, deleteDoc, updateDoc } from './firebase';
import { WorkOrder, ContentPlanItem, ClientData, UserAccount, AppNotification } from '../types';

function sanitize(data: any): any {
  if (data === null || data === undefined) return null;
  return JSON.parse(JSON.stringify(data));
}

// Work Orders
export async function saveWorkOrderToFirestore(wo: WorkOrder) {
  try {
    await setDoc(doc(db, 'workOrders', wo.id), sanitize(wo), { merge: true });
  } catch (err) {
    console.warn('Firestore saveWorkOrder warning:', err);
  }
}

export async function fetchWorkOrdersFromFirestore(): Promise<WorkOrder[]> {
  try {
    const snap = await getDocs(collection(db, 'workOrders'));
    const items: WorkOrder[] = [];
    snap.forEach((d) => items.push(d.data() as WorkOrder));
    return items;
  } catch (err) {
    console.warn('Firestore fetchWorkOrders warning:', err);
    return [];
  }
}

export async function deleteWorkOrderFromFirestore(id: string) {
  try {
    await deleteDoc(doc(db, 'workOrders', id));
  } catch (err) {
    console.warn('Firestore deleteWorkOrder warning:', err);
  }
}

// Content Plans
export async function saveContentPlanToFirestore(cp: ContentPlanItem) {
  try {
    await setDoc(doc(db, 'contentPlans', cp.id), sanitize(cp), { merge: true });
  } catch (err) {
    console.warn('Firestore saveContentPlan warning:', err);
  }
}

export async function fetchContentPlansFromFirestore(): Promise<ContentPlanItem[]> {
  try {
    const snap = await getDocs(collection(db, 'contentPlans'));
    const items: ContentPlanItem[] = [];
    snap.forEach((d) => items.push(d.data() as ContentPlanItem));
    return items;
  } catch (err) {
    console.warn('Firestore fetchContentPlans warning:', err);
    return [];
  }
}

export async function deleteContentPlanFromFirestore(id: string) {
  try {
    await deleteDoc(doc(db, 'contentPlans', id));
  } catch (err) {
    console.warn('Firestore deleteContentPlan warning:', err);
  }
}

// Clients
export async function saveClientToFirestore(client: ClientData) {
  try {
    await setDoc(doc(db, 'clients', client.id), sanitize(client), { merge: true });
  } catch (err) {
    console.warn('Firestore saveClient warning:', err);
  }
}

export async function fetchClientsFromFirestore(): Promise<ClientData[]> {
  try {
    const snap = await getDocs(collection(db, 'clients'));
    const items: ClientData[] = [];
    snap.forEach((d) => items.push(d.data() as ClientData));
    return items;
  } catch (err) {
    console.warn('Firestore fetchClients warning:', err);
    return [];
  }
}

export async function deleteClientFromFirestore(id: string) {
  try {
    await deleteDoc(doc(db, 'clients', id));
  } catch (err) {
    console.warn('Firestore deleteClient warning:', err);
  }
}
