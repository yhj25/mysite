export type PlanPeriod = 'daily' | 'weekly' | 'monthly';
export type PlanStatus = 'todo' | 'in_progress' | 'completed';

export interface StudyPlan {
    id: string;
    ownerId: string;
    title: string;
    subject: string;
    period: PlanPeriod;
    status: PlanStatus;
    targetMinutes: number;
    actualMinutes: number;
    dueDate: string; // YYYY-MM-DD
    createdAt: string;
}

export interface CreatePlanInput {
    ownerId: string;
    title: string;
    subject?: string;
    period?: PlanPeriod;
    targetMinutes?: number;
    dueDate?: string;
}