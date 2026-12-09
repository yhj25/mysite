import type { PlanPeriod, StudyPlan } from '../types/studyPlan';

export interface PlanRuleEvaluation {
    valid: boolean;
    errors: string[];
    warnings: string[];
}

export const DAILY_OVERLOAD_MINUTES = 480;

export function validatePlanInput(title: string, targetMinutes: number): string[] {
    const errors: string[] = [];
    if (!title.trim()) {
        errors.push('제목 입력');
    }
    if (!Number.isFinite(targetMinutes) || targetMinutes <= 0) {
        errors.push('시간은 1분 이상');
    }
    return errors;
}

export function canModifyCompletedPlan(plan: StudyPlan): boolean {
    return plan.status !== 'completed';
}

export function evaluatePlanRules(
    candidate: {
        id?: string;
        title: string;
        period: PlanPeriod;
        dueDate: string;
        targetMinutes: number;
    },
    existingPlans: StudyPlan[]
): PlanRuleEvaluation {
    const errors = validatePlanInput(candidate.title, candidate.targetMinutes);
    const warnings: string[] = [];
    const normalizedTitle = candidate.title.trim().toLowerCase();

    const isDuplicate = existingPlans.some(
        (plan) =>
            plan.id !== candidate.id &&
            plan.dueDate === candidate.dueDate &&
            plan.title.trim().toLowerCase() === normalizedTitle
    );
    if (isDuplicate) {
        warnings.push('같은 날짜에 동일한 제목의 학습 계획 중복');
    }

    const sameDayMinutes = existingPlans
        .filter((plan) => plan.id !== candidate.id && plan.dueDate === candidate.dueDate)
        .reduce((sum, plan) => sum + plan.targetMinutes, 0);

    if (sameDayMinutes + candidate.targetMinutes > DAILY_OVERLOAD_MINUTES) {
        warnings.push(
            `하루 목표 학습 시간이 ${DAILY_OVERLOAD_MINUTES}분을 초과 일정을 나누는 것을 추천!`
        );
    }

    return {
        valid: errors.length === 0,
        errors,
        warnings,
    };
}