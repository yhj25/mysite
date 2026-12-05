import type { CreatePlanInput, PlanPeriod, StudyPlan } from '../types/studyPlan';
import { createPlanByPeriod } from '../factories/planFactory';

export class StudyPlanBuilder {
    private input: CreatePlanInput;
    private actualMinutes = 0;

    constructor(ownerId: string, title: string) {
        this.input = {
            ownerId,
            title,
            period: 'daily',
            targetMinutes: 60,
        };
    }

    public withSubject(subject: string): this {
        this.input.subject = subject;
        return this;
    }

    public withPeriod(period: PlanPeriod): this {
        this.input.period = period;
        return this;
    }

    public withTargetMinutes(minutes: number): this {
        this.input.targetMinutes = minutes;
        return this;
    }

    public withDueDate(dueDate: string): this {
        this.input.dueDate = dueDate;
        return this;
    }

    public withActualMinutes(minutes: number): this {
        this.actualMinutes = Math.max(0, minutes);
        return this;
    }

    public build(): StudyPlan {
        const plan = createPlanByPeriod(this.input);
        return {
            ...plan,
            actualMinutes: this.actualMinutes,
        };
    }
}