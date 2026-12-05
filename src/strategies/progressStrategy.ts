import type { PlanPeriod, StudyPlan } from '../types/studyPlan';

export type PeriodFilter = PlanPeriod | 'all';

export interface ProgressStrategy {
    calculate(plans: StudyPlan[], periodFilter?: PeriodFilter): number;
}

function filterByPeriod(
    plans: StudyPlan[],
    periodFilter: PeriodFilter = 'all'
): StudyPlan[] {
    if (periodFilter === 'all') {
        return plans;
    }
    return plans.filter((plan) => plan.period === periodFilter);
}

export class TimeBasedProgressStrategy implements ProgressStrategy {
    public calculate(
        plans: StudyPlan[],
        periodFilter: PeriodFilter = 'all'
    ): number {
        const filtered = filterByPeriod(plans, periodFilter);
        const totalTarget = filtered.reduce(
            (sum, plan) => sum + plan.targetMinutes,
            0
        );
        if (totalTarget <= 0) {
            return 0;
        }

        const totalActual = filtered.reduce(
            (sum, plan) => sum + plan.actualMinutes,
            0
        );
        return Math.round((totalActual / totalTarget) * 100);
    }
}

export class CountBasedProgressStrategy implements ProgressStrategy {
    public calculate(
        plans: StudyPlan[],
        periodFilter: PeriodFilter = 'all'
    ): number {
        const filtered = filterByPeriod(plans, periodFilter);
        if (filtered.length === 0) {
            return 0;
        }

        const completedCount = filtered.filter(
            (plan) => plan.status === 'completed'
        ).length;
        const rate = Math.round((completedCount / filtered.length) * 100);
        return Math.min(100, rate);
    }
}

export class ProgressContext {
    private strategy: ProgressStrategy;
    private periodFilter: PeriodFilter;

    constructor(
        strategy: ProgressStrategy,
        periodFilter: PeriodFilter = 'all'
    ) {
        this.strategy = strategy;
        this.periodFilter = periodFilter;
    }

    public setStrategy(strategy: ProgressStrategy): void {
        this.strategy = strategy;
    }

    public setPeriodFilter(periodFilter: PeriodFilter): void {
        this.periodFilter = periodFilter;
    }

    public calculate(
        plans: StudyPlan[],
        periodFilter: PeriodFilter = this.periodFilter
    ): number {
        return this.strategy.calculate(plans, periodFilter);
    }
}