export type AssumptionStatus = 'holding' | 'at_risk' | 'broken';

export interface Evidence {
  issueKey: string;
  note: string;
  at: string;
  // Older entries were saved before this existed
  verdict?: 'contradicts' | 'threatens';
}

export interface Assumption {
  id: string;
  text: string;
  status: AssumptionStatus;
  evidence: Evidence[];
  createdAt: string;
}

export interface PageAssumptions {
  pageId: string;
  pageTitle: string;
  authorId?: string;
  assumptions: Assumption[];
}

export interface ExtractedAssumption {
  text: string;
  matchesId?: string | null;
}

export type Verdict = 'contradicts' | 'threatens' | 'consistent';

export interface JudgedAssumption {
  assumptionId: string;
  verdict: Verdict;
  confidence: number;
  explanation: string;
}
