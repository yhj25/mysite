import type { StudyPlan } from '../types/studyPlan';

export interface PlanObserver {
    update(plans: StudyPlan[]): void;
}

export interface PlanSubject {
    register(observer: PlanObserver): void;
    unregister(observer: PlanObserver): void;
    notify(): void;
}

export interface PlanSummary {
    totalCount: number;
    completedCount: number;
    inProgressCount: number;
    todoCount: number;
    progressRate: number;
}

export class PlanSummaryObserver implements PlanObserver {
    private summary: PlanSummary;

    constructor() {
        this.summary = {
            totalCount: 0,
            completedCount: 0,
            inProgressCount: 0,
            todoCount: 0,
            progressRate: 0,
        };
    }

    public update(plans: StudyPlan[]): void {
        const totalCount = plans.length;
        const completedCount = plans.filter((p) => p.status === 'completed').length;
        const inProgressCount = plans.filter((p) => p.status === 'in_progress').length;
        const todoCount = plans.filter((p) => p.status === 'todo').length;
        const progressRate =
            totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

        this.summary = {
            totalCount,
            completedCount,
            inProgressCount,
            todoCount,
            progressRate,
        };
    }

    public getSummary(): PlanSummary {
        return { ...this.summary };
    }
}

export class ProgressRateObserver implements PlanObserver {
    private rate: number;

    constructor() {
        this.rate = 0;
    }

    public update(plans: StudyPlan[]): void {
        const totalTarget = plans.reduce((sum, p) => sum + p.targetMinutes, 0);
        if (totalTarget <= 0) {
            this.rate = 0;
            return;
        }
        const totalActual = plans.reduce((sum, p) => sum + p.actualMinutes, 0);
        this.rate = Math.round((totalActual / totalTarget) * 100);
    }

    public getRate(): number {
        return this.rate;
    }
}

export class CompletionCelebrationObserver implements PlanObserver {
    private celebratedIds: Set<string>;
    private messages: string[];

    constructor() {
        this.celebratedIds = new Set<string>();
        this.messages = [];
    }

    public update(plans: StudyPlan[]): void {
        for (const plan of plans) {
            if (plan.status === 'completed' && !this.celebratedIds.has(plan.id)) {
                this.celebratedIds.add(plan.id);
                this.messages.push(`"${plan.title}" 완료를 축하합니다!`);
            }
        }
    }

    public getMessages(): string[] {
        return [...this.messages];
    }
}

export class PlanSubjectStore implements PlanSubject {
    private plans: StudyPlan[];
    private observers: Set<PlanObserver>;

    constructor(initialPlans: StudyPlan[] = []) {
        this.plans = initialPlans;
        this.observers = new Set<PlanObserver>();
    }

    public register(observer: PlanObserver): void {
        this.observers.add(observer);
    }

    public unregister(observer: PlanObserver): void {
        this.observers.delete(observer);
    }

    public notify(): void {
        const snapshot = [...this.plans];
        const targets = [...this.observers];
        for (const observer of targets) {
            observer.update(snapshot);
        }
    }

    public setPlans(nextPlans: StudyPlan[]): void {
        this.plans = nextPlans;
        this.notify();
    }

    public updatePlan(updatedPlan: StudyPlan): void {
        this.plans = this.plans.map((plan) =>
            plan.id === updatedPlan.id ? updatedPlan : plan
        );
        this.notify();
    }
}