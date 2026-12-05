import type { StudyPlan } from '../types/studyPlan';

export interface ProgressStrategy {
    calculate(plans: StudyPlan[]): number;
}

export class TimeBasedProgressStrategy implements ProgressStrategy {
    public calculate(plans: StudyPlan[]): number {
        const totalTarget = plans.reduce((sum, plan) => sum + plan.targetMinutes, 0);
        if (totalTarget <= 0) {
            return 0;
        }

        const totalActual = plans.reduce((sum, plan) => sum + plan.actualMinutes, 0);
        return (totalActual / totalTarget) * 100;
    }
}

export class CountBasedProgressStrategy implements ProgressStrategy {
    public calculate(plans: StudyPlan[]): number {
        if (plans.length === 0) {
            return 0;
        }

        const completedCount = plans.filter((plan) => plan.status === 'completed').length;
        return (completedCount / plans.length) * 100;
    }
}

export class ProgressContext {
    private strategy: ProgressStrategy;

    constructor(strategy: ProgressStrategy) {
        this.strategy = strategy;
    }

    public setStrategy(strategy: ProgressStrategy): void {
        this.strategy = strategy;
    }

    public calculate(plans: StudyPlan[]): number {
        return this.strategy.calculate(plans);
    }
}