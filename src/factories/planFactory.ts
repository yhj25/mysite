import type { CreatePlanInput, PlanPeriod, StudyPlan } from '../types/studyPlan';

function generatePlanId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export abstract class StudyPlanFactory {
    public create(input: CreatePlanInput): StudyPlan {
        const title = input.title.trim();
        if (!title) {
            throw new Error('학습 계획 제목을 입력해 주세요.');
        }

        const targetMinutes = input.targetMinutes ?? this.defaultMinutes();
        if (targetMinutes <= 0) {
            throw new Error('목표 학습 시간은 1분 이상이어야 합니다.');
        }

        return {
            id: generatePlanId(),
            ownerId: input.ownerId,
            title,
            subject: (input.subject ?? '일반').trim() || '일반',
            period: this.periodType(),
            status: 'todo',
            targetMinutes,
            actualMinutes: 0,
            dueDate: input.dueDate ?? this.defaultDueDate(),
            createdAt: new Date().toISOString(),
        };
    }

    protected abstract periodType(): PlanPeriod;
    protected abstract defaultMinutes(): number;
    protected abstract defaultDueDate(): string;
}

export class DailyPlanFactory extends StudyPlanFactory {
    protected periodType(): PlanPeriod { return 'daily'; }
    protected defaultMinutes(): number { return 60; }
    protected defaultDueDate(): string { return new Date().toISOString().slice(0, 10); }
}

export class WeeklyPlanFactory extends StudyPlanFactory {
    protected periodType(): PlanPeriod { return 'weekly'; }
    protected defaultMinutes(): number { return 300; }
    protected defaultDueDate(): string {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d.toISOString().slice(0, 10);
    }
}

export class MonthlyPlanFactory extends StudyPlanFactory {
    protected periodType(): PlanPeriod { return 'monthly'; }
    protected defaultMinutes(): number { return 1200; }
    protected defaultDueDate(): string {
        const d = new Date();
        d.setDate(d.getDate() + 30);
        return d.toISOString().slice(0, 10);
    }
}

export function createPlanByPeriod(input: CreatePlanInput): StudyPlan {
    const period: PlanPeriod = input.period ?? 'daily';
    if (period === 'weekly') return new WeeklyPlanFactory().create(input);
    if (period === 'monthly') return new MonthlyPlanFactory().create(input);
    return new DailyPlanFactory().create(input);
}
