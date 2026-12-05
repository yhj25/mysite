import type { StudyPlan } from '../types/studyPlan';

export interface PlanObserver {
    update(plans: StudyPlan[]): void;
}

export interface PlanSubject {
    register(observer: PlanObserver): void;
    unregister(observer: PlanObserver): void;
    notify(): void;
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
}