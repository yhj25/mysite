import type { PlanAuthGuard } from '../auth/authGuard';
import type { PlanRepository } from '../repositories/planRepository';
import type { StudyPlan } from '../types/studyPlan';

export interface PlanCrudResult<T> {
    ok: boolean;
    data?: T;
    errorMessage?: string;
}

export class StudyPlanCrudService {
    private repository: PlanRepository;
    private authGuard: PlanAuthGuard;

    constructor(repository: PlanRepository, authGuard: PlanAuthGuard) {
        this.repository = repository;
        this.authGuard = authGuard;
    }

    public async loadPlans(): Promise<PlanCrudResult<StudyPlan[]>> {
        try {
            const uid = this.authGuard.requireUid();
            const plans = await this.repository.listByOwner(uid);
            return { ok: true, data: plans };
        } catch (error) {
            return {
                ok: false,
                errorMessage:
                    error instanceof Error ? error.message : '계획 목록을 불러오지 못 함 .',
            };
        }
    }

    public async createPlan(plan: StudyPlan): Promise<PlanCrudResult<StudyPlan>> {
        if (!plan.title.trim()) {
            return {
                ok: false,
                errorMessage: '학습 계획 제목 입력.',
            };
        }

        try {
            const uid = this.authGuard.requireUid();
            const saved = await this.repository.create(uid, {
                ...plan,
                title: plan.title.trim(),
                ownerId: uid,
            });
            return { ok: true, data: saved };
        } catch (error) {
            return {
                ok: false,
                errorMessage:
                    error instanceof Error ? error.message : '학습 계획 저장 실패.',
            };
        }
    }

    public async updatePlan(plan: StudyPlan): Promise<PlanCrudResult<StudyPlan>> {
        if (!plan.title.trim()) {
            return {
                ok: false,
                errorMessage: '학습 계획 제목 입력.',
            };
        }

        try {
            const uid = this.authGuard.requireUid();
            const updated = await this.repository.update(uid, {
                ...plan,
                title: plan.title.trim(),
                ownerId: uid,
            });
            return { ok: true, data: updated };
        } catch (error) {
            return {
                ok: false,
                errorMessage:
                    error instanceof Error ? error.message : '학습 계획 수정 실패.',
            };
        }
    }

    public async deletePlan(planId: string): Promise<PlanCrudResult<void>> {
        try {
            const uid = this.authGuard.requireUid();
            await this.repository.remove(uid, planId);
            return { ok: true };
        } catch (error) {
            return {
                ok: false,
                errorMessage:
                    error instanceof Error ? error.message : '학습 계획 삭제 실패.',
            };
        }
    }
}