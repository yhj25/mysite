import type { PlanCrudResult } from '../services/planCrudservice';
import type { StudyPlan } from '../types/studyPlan';

export interface PlanServicePort {
    loadPlans(): Promise<PlanCrudResult<StudyPlan[]>>;
    createPlan(plan: StudyPlan): Promise<PlanCrudResult<StudyPlan>>;
    updatePlan(plan: StudyPlan): Promise<PlanCrudResult<StudyPlan>>;
    deletePlan(planId: string): Promise<PlanCrudResult<void>>;
}

export abstract class PlanServiceDecorator implements PlanServicePort {
    protected readonly inner: PlanServicePort;

    constructor(inner: PlanServicePort) {
        this.inner = inner;
    }

    public loadPlans(): Promise<PlanCrudResult<StudyPlan[]>> {
        return this.inner.loadPlans();
    }

    public createPlan(plan: StudyPlan): Promise<PlanCrudResult<StudyPlan>> {
        return this.inner.createPlan(plan);
    }

    public updatePlan(plan: StudyPlan): Promise<PlanCrudResult<StudyPlan>> {
        return this.inner.updatePlan(plan);
    }

    public deletePlan(planId: string): Promise<PlanCrudResult<void>> {
        return this.inner.deletePlan(planId);
    }
}

export interface ActivityLogEntry {
    action: 'loadPlans' | 'createPlan' | 'updatePlan' | 'deletePlan';
    ok: boolean;
    durationMs: number;
    detail?: string;
    timestamp: string;
}

export class LoggingPlanServiceDecorator extends PlanServiceDecorator {
    private logs: ActivityLogEntry[] = [];

    public getLogs(): ActivityLogEntry[] {
        return this.logs.map((entry) => ({ ...entry }));
    }

    private async runTracked<T>(
        action: ActivityLogEntry['action'],
        fn: () => Promise<PlanCrudResult<T>>
    ): Promise<PlanCrudResult<T>> {
        const startedAt = performance.now();
        const result = await fn();
        const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;

        this.logs.push({
            action,
            ok: result.ok,
            durationMs,
            detail: result.errorMessage,
            timestamp: new Date().toISOString(),
        });

        return result;
    }

    public override loadPlans(): Promise<PlanCrudResult<StudyPlan[]>> {
        return this.runTracked('loadPlans', () => this.inner.loadPlans());
    }

    public override createPlan(plan: StudyPlan): Promise<PlanCrudResult<StudyPlan>> {
        return this.runTracked('createPlan', () => this.inner.createPlan(plan));
    }

    public override updatePlan(plan: StudyPlan): Promise<PlanCrudResult<StudyPlan>> {
        return this.runTracked('updatePlan', () => this.inner.updatePlan(plan));
    }

    public override deletePlan(planId: string): Promise<PlanCrudResult<void>> {
        return this.runTracked('deletePlan', () => this.inner.deletePlan(planId));
    }
}