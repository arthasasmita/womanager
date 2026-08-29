import { ContentPlanItem, WorkOrder, ContentPlanLinkItem } from '../types';

/**
 * Normalizes a client/company name for comparison:
 * Strips legal entity prefixes (PT, CV, UD, etc.), parentheses, special characters, and extra whitespace.
 */
export const normalizeClientName = (name?: string): string => {
  if (!name || typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/^(pt|cv|ud|toko|yayasan|firma)\.?\s+/i, '')
    .replace(/\b(pt|cv|ud|toko|tbk|corp|corporation|inc|ltd|group|indonesia)\b/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
};

/**
 * Checks if two client names refer to the same client or brand.
 * Strictly prevents cross-client collision (e.g. HOS vs Marelsocks).
 */
export const isMatchingClient = (clientA?: string, clientB?: string): boolean => {
  if (!clientA || !clientB) return false;
  const rawA = clientA.trim().toLowerCase();
  const rawB = clientB.trim().toLowerCase();
  if (rawA === rawB) return true;

  const normA = normalizeClientName(clientA);
  const normB = normalizeClientName(clientB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  // For distinct short brand codes like HOS, require exact or token match to prevent false positives
  if (normA.length <= 3 || normB.length <= 3) {
    const tokensA = clientA.toLowerCase().split(/[\s,._\-/()]+/).filter(t => t.length >= 2);
    const tokensB = clientB.toLowerCase().split(/[\s,._\-/()]+/).filter(t => t.length >= 2);
    return tokensA.some(ta => tokensB.includes(ta));
  }

  return normA.includes(normB) || normB.includes(normA);
};

/**
 * Strictly verifies whether a Work Order belongs to or was created from a specific Content Plan.
 * Enforces client matching so that Marelsocks and HOS (House of Smith) never cross-contaminate.
 */
export const isWorkOrderLinkedToPlan = (wo?: Partial<WorkOrder> | null, plan?: Partial<ContentPlanItem> | null): boolean => {
  if (!wo || !plan) return false;

  // 1. MUST belong to the same client
  if (!isMatchingClient(wo.clientName, plan.clientName)) {
    return false;
  }

  // 2. Explicit ID match on linkedContentPlanId
  if (wo.linkedContentPlanId && plan.id && wo.linkedContentPlanId === plan.id) {
    return true;
  }

  // 3. Explicit ID match on plan.linkedWorkOrderId
  if (plan.linkedWorkOrderId && wo.id && plan.linkedWorkOrderId === wo.id) {
    return true;
  }

  // 4. Brief details contains explicit tag: [Rencana Konten: CP-XXXX]
  if (wo.briefDetails && plan.id) {
    const match = wo.briefDetails.match(/\[Rencana Konten:\s*(CP-[\w-]+)\]/);
    if (match && match[1] === plan.id) {
      return true;
    }
  }

  return false;
};

/**
 * Finds the correct, strictly verified linked Content Plan for a given Work Order.
 */
export const findLinkedContentPlan = (
  workOrder: Partial<WorkOrder> | null | undefined,
  contentPlans: ContentPlanItem[]
): ContentPlanItem | undefined => {
  if (!workOrder || !Array.isArray(contentPlans)) return undefined;

  return contentPlans.find(cp => isWorkOrderLinkedToPlan(workOrder, cp));
};
