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

function assertValidOwnerId(ownerId: string): string {
    const trimmed = ownerId.trim();
    if (!trimmed) {
        throw new Error('사용자 ID가 없어 계획 데이터에 접근할 수 없습니다.');
    }
    return trimmed;
}

function normalizeRepositoryError(error: unknown, fallbackMessage: string): Error {
    if (error instanceof Error) {
        return new Error(`${fallbackMessage}: ${error.message}`);
    }
    return new Error(fallbackMessage);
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
        const validOwnerId = assertValidOwnerId(ownerId);
        try {
            const rows = await this.adapter.listDocs(this.getCollectionPath(validOwnerId));
            return rows.map((row) => toStudyPlan(row.id, { ...row.data, ownerId: validOwnerId }));
        } catch (error) {
            throw normalizeRepositoryError(error, '학습 계획 목록 조회 실패');
        }
    }

    public async create(ownerId: string, plan: StudyPlan): Promise<StudyPlan> {
        const validOwnerId = assertValidOwnerId(ownerId);
        const normalized: StudyPlan = { ...plan, ownerId: validOwnerId };
        try {
            await this.adapter.setDoc(
                this.getDocPath(validOwnerId, normalized.id),
                toStudyPlanDocument(normalized)
            );
            return normalized;
        } catch (error) {
            throw normalizeRepositoryError(error, '학습 계획 저장 실패');
        }
    }

    public async update(ownerId: string, plan: StudyPlan): Promise<StudyPlan> {
        const validOwnerId = assertValidOwnerId(ownerId);
        const normalized: StudyPlan = { ...plan, ownerId: validOwnerId };
        try {
            await this.adapter.setDoc(
                this.getDocPath(validOwnerId, normalized.id),
                toStudyPlanDocument(normalized)
            );
            return normalized;
        } catch (error) {
            throw normalizeRepositoryError(error, '학습 계획 수정 실패');
        }
    }

    public async remove(ownerId: string, planId: string): Promise<void> {
        const validOwnerId = assertValidOwnerId(ownerId);
        const validPlanId = planId.trim();
        if (!validPlanId) {
            throw new Error('삭제할 계획 ID가 올바르지 않습니다.');
        }
        try {
            await this.adapter.deleteDoc(this.getDocPath(validOwnerId, validPlanId));
        } catch (error) {
            throw normalizeRepositoryError(error, '학습 계획 삭제 실패');
        }
    }
}