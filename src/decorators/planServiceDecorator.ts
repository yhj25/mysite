import type { PlanCrudResult } from '../services/planCrudService';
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