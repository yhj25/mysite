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

export interface PlanCollectionAdapter {
    listDocs(collectionPath: string): Promise<Array<{ id: string; data: Partial<StudyPlanDocument> }>>;
    setDoc(docPath: string, data: StudyPlanDocument): Promise<void>;
    deleteDoc(docPath: string): Promise<void>;
}

export class FirestorePlanRepository implements PlanRepository {
    private adapter: PlanCollectionAdapter;

    constructor(adapter: PlanCollectionAdapter) {
        this.adapter = adapter;
    }

    private getCollectionPath(ownerId: string): string {
        return `users/${ownerId}/plans`;
    }

    private getDocPath(ownerId: string, planId: string): string {
        return `${this.getCollectionPath(ownerId)}/${planId}`;
    }

    public async listByOwner(ownerId: string): Promise<StudyPlan[]> {
        const rows = await this.adapter.listDocs(this.getCollectionPath(ownerId));
        return rows.map((row) => toStudyPlan(row.id, { ...row.data, ownerId }));
    }

    public async create(ownerId: string, plan: StudyPlan): Promise<StudyPlan> {
        const normalized: StudyPlan = { ...plan, ownerId };
        await this.adapter.setDoc(
            this.getDocPath(ownerId, normalized.id),
            toStudyPlanDocument(normalized)
        );
        return normalized;
    }

    public async update(ownerId: string, plan: StudyPlan): Promise<StudyPlan> {
        const normalized: StudyPlan = { ...plan, ownerId };
        await this.adapter.setDoc(
            this.getDocPath(ownerId, normalized.id),
            toStudyPlanDocument(normalized)
        );
        return normalized;
    }

    public async remove(ownerId: string, planId: string): Promise<void> {
        await this.adapter.deleteDoc(this.getDocPath(ownerId, planId));
    }
}