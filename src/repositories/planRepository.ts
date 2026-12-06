import type { PlanPeriod, PlanStatus, StudyPlan } from '../types/studyPlan';

export interface PlanRepository {
    listByOwner(ownerId: string): Promise<StudyPlan[]>;
    create(ownerId: string, plan: StudyPlan): Promise<StudyPlan>;
    update(ownerId: string, plan: StudyPlan): Promise<StudyPlan>;
    remove(ownerId: string, planId: string): Promise<void>;
}

export interface StudyPlanDocument {
    ownerId: string;
    title: string;
    subject: string;
    period: PlanPeriod;
    status: PlanStatus;
    targetMinutes: number;
    actualMinutes: number;
    dueDate: string;
    createdAt: string;
}

export function toStudyPlan(id: string, docData: Partial<StudyPlanDocument>): StudyPlan {
    return {
        id,
        ownerId: docData.ownerId ?? '',
        title: docData.title ?? '',
        subject: docData.subject ?? '일반',
        period: docData.period ?? 'daily',
        status: docData.status ?? 'todo',
        targetMinutes: typeof docData.targetMinutes === 'number' ? docData.targetMinutes : 60,
        actualMinutes: typeof docData.actualMinutes === 'number' ? docData.actualMinutes : 0,
        dueDate: docData.dueDate ?? '',
        createdAt: docData.createdAt ?? '',
    };
}

export function toStudyPlanDocument(plan: StudyPlan): StudyPlanDocument {
    return {
        ownerId: plan.ownerId,
        title: plan.title,
        subject: plan.subject,
        period: plan.period,
        status: plan.status,
        targetMinutes: plan.targetMinutes,
        actualMinutes: plan.actualMinutes,
        dueDate: plan.dueDate,
        createdAt: plan.createdAt,
    };
}