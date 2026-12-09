import type { PlanServicePort } from '../decorators/planServiceDecorator';
import type { PlanPeriod, StudyPlan } from '../types/studyPlan';
import {
    canModifyCompletedPlan,
    evaluatePlanRules,
    validatePlanInput,
} from './planRules';

export type RequestPhase = 'idle' | 'loading' | 'success' | 'error';

export interface PlanDraftForm {
    title: string;
    subject: string;
    period: PlanPeriod;
    dueDate: string;
    targetMinutes: number;
}

export interface PlanAsyncState {
    phase: RequestPhase;
    plans: StudyPlan[];
    isEmpty: boolean;
    errorMessage: string | null;
    warnings: string[];
    draft: PlanDraftForm;
    editingPlanId: string | null;
}

export function createInitialDraft(defaultDueDate: string): PlanDraftForm {
    return {
        title: '',
        subject: '일반',
        period: 'daily',
        dueDate: defaultDueDate,
        targetMinutes: 60,
    };
}

export class PlanAsyncController {
    private service: PlanServicePort;
    private state: PlanAsyncState;

    constructor(service: PlanServicePort, defaultDueDate: string) {
        this.service = service;
        this.state = {
            phase: 'idle',
            plans: [],
            isEmpty: true,
            errorMessage: null,
            warnings: [],
            draft: createInitialDraft(defaultDueDate),
            editingPlanId: null,
        };
    }

    public getState(): PlanAsyncState {
        return {
            ...this.state,
            plans: [...this.state.plans],
            warnings: [...this.state.warnings],
            draft: { ...this.state.draft },
        };
    }

    public setDraft(patch: Partial<PlanDraftForm>): PlanAsyncState {
        this.state = {
            ...this.state,
            draft: {
                ...this.state.draft,
                ...patch,
            },
        };
        return this.getState();
    }

    public startEdit(plan: StudyPlan): PlanAsyncState {
        if (!canModifyCompletedPlan(plan)) {
            this.state = {
                ...this.state,
                phase: 'error',
                errorMessage: '완료된 학습 계획은 수정할 수 없습니다.',
            };
            return this.getState();
        }

        this.state = {
            ...this.state,
            editingPlanId: plan.id,
            errorMessage: null,
            draft: {
                title: plan.title,
                subject: plan.subject,
                period: plan.period,
                dueDate: plan.dueDate,
                targetMinutes: plan.targetMinutes,
            },
        };
        return this.getState();
    }

    public cancelEdit(defaultDueDate: string): PlanAsyncState {
        this.state = {
            ...this.state,
            editingPlanId: null,
            errorMessage: null,
            warnings: [],
            draft: createInitialDraft(defaultDueDate),
        };
        return this.getState();
    }

    public async loadPlans(): Promise<PlanAsyncState> {
        if (this.state.phase === 'loading') {
            return this.getState();
        }

        this.state = {
            ...this.state,
            phase: 'loading',
            errorMessage: null,
        };

        const result = await this.service.loadPlans();
        if (!result.ok || !result.data) {
            this.state = {
                ...this.state,
                phase: 'error',
                errorMessage: result.errorMessage ?? '계획 목록을 불러오지 못했습니다.',
            };
            return this.getState();
        }

        this.state = {
            ...this.state,
            phase: 'success',
            plans: result.data,
            isEmpty: result.data.length === 0,
            errorMessage: null,
        };
        return this.getState();
    }

    public async submitDraft(
        buildPlan: (draft: PlanDraftForm, editingPlanId: string | null) => StudyPlan,
        defaultDueDate: string
    ): Promise<PlanAsyncState> {
        if (this.state.phase === 'loading') {
            return this.getState();
        }

        const { draft, editingPlanId, plans } = this.state;
        const ruleEval = evaluatePlanRules(
            {
                id: editingPlanId ?? undefined,
                title: draft.title,
                period: draft.period,
                dueDate: draft.dueDate,
                targetMinutes: draft.targetMinutes,
            },
            plans
        );

        if (!ruleEval.valid) {
            this.state = {
                ...this.state,
                phase: 'error',
                errorMessage: ruleEval.errors[0] ?? '입력값을 확인',
                warnings: ruleEval.warnings,
            };
            return this.getState();
        }

        if (editingPlanId) {
            const target = plans.find((item) => item.id === editingPlanId);
            if (target && !canModifyCompletedPlan(target)) {
                this.state = {
                    ...this.state,
                    phase: 'error',
                    errorMessage: '완료된 학습 계획은 수정 불가',
                };
                return this.getState();
            }
        }

        this.state = {
            ...this.state,
            phase: 'loading',
            errorMessage: null,
            warnings: ruleEval.warnings,
        };

        const candidatePlan = buildPlan(draft, editingPlanId);
        const result = editingPlanId
            ? await this.service.updatePlan(candidatePlan)
            : await this.service.createPlan(candidatePlan);

        if (!result.ok || !result.data) {
            this.state = {
                ...this.state,
                phase: 'error',
                errorMessage: result.errorMessage ?? '저장 실패, 입력을 유지',
                // 실패 시 draft와 editingPlanId를 그대로 유지해 재시도 가능
            };
            return this.getState();
        }

        const saved = result.data;
        const nextPlans = editingPlanId
            ? plans.map((item) => (item.id === saved.id ? saved : item))
            : [saved, ...plans];

        this.state = {
            ...this.state,
            phase: 'success',
            plans: nextPlans,
            isEmpty: nextPlans.length === 0,
            errorMessage: null,
            editingPlanId: null,
            draft: createInitialDraft(defaultDueDate),
        };
        return this.getState();
    }

    public async deletePlan(planId: string): Promise<PlanAsyncState> {
        if (this.state.phase === 'loading') {
            return this.getState();
        }

        const target = this.state.plans.find((item) => item.id === planId);
        if (target && !canModifyCompletedPlan(target)) {
            this.state = {
                ...this.state,
                phase: 'error',
                errorMessage: '완료된 학습 계획은 삭제 불가',
            };
            return this.getState();
        }

        const inputErrors = validatePlanInput(target?.title ?? 'ok', target?.targetMinutes ?? 1);
        if (inputErrors.length > 0) {
            this.state = {
                ...this.state,
                phase: 'error',
                errorMessage: inputErrors[0],
            };
            return this.getState();
        }

        this.state = {
            ...this.state,
            phase: 'loading',
            errorMessage: null,
        };

        const result = await this.service.deletePlan(planId);
        if (!result.ok) {
            this.state = {
                ...this.state,
                phase: 'error',
                errorMessage: result.errorMessage ?? '삭제 실패',
            };
            return this.getState();
        }

        const nextPlans = this.state.plans.filter((item) => item.id !== planId);
        this.state = {
            ...this.state,
            phase: 'success',
            plans: nextPlans,
            isEmpty: nextPlans.length === 0,
            errorMessage: null,
        };
        return this.getState();
    }
}
