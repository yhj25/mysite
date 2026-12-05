import type { PlanStatus, StudyPlan } from '../types/studyPlan';

export interface PlanState {
    getStatus(): PlanStatus;
    start(plan: StudyPlan): StudyPlan;
    complete(plan: StudyPlan): StudyPlan;
    reopen(plan: StudyPlan): StudyPlan;
    canEdit(): boolean;
    canLogTime(): boolean;
}

export function createPlanState(status: PlanStatus): PlanState {
    if (status === 'in_progress') {
        return new InProgressState();
    }
    if (status === 'completed') {
        return new CompletedState();
    }
    return new TodoState();
}

export class TodoState implements PlanState {
    public getStatus(): PlanStatus {
        return 'todo';
    }

    public start(plan: StudyPlan): StudyPlan {
        return { ...plan, status: 'in_progress' };
    }

    public complete(plan: StudyPlan): StudyPlan {
        return { ...plan, status: 'completed' };
    }

    public reopen(plan: StudyPlan): StudyPlan {
        return plan;
    }

    public canEdit(): boolean {
        return true;
    }

    public canLogTime(): boolean {
        return true;
    }
}

export class InProgressState implements PlanState {
    public getStatus(): PlanStatus {
        return 'in_progress';
    }

    public start(plan: StudyPlan): StudyPlan {
        return plan;
    }

    public complete(plan: StudyPlan): StudyPlan {
        return { ...plan, status: 'completed' };
    }

    public reopen(plan: StudyPlan): StudyPlan {
        return { ...plan, status: 'todo' };
    }

    public canEdit(): boolean {
        return true;
    }

    public canLogTime(): boolean {
        return true;
    }
}

export class CompletedState implements PlanState {
    public getStatus(): PlanStatus {
        return 'completed';
    }

    public start(_plan: StudyPlan): StudyPlan {
        throw new Error('완료된 계획은 바로 진행 중으로 전환할 수 없습니다. 재시작 후 진행하세요.');
    }

    public complete(plan: StudyPlan): StudyPlan {
        return plan;
    }

    public reopen(plan: StudyPlan): StudyPlan {
        return { ...plan, status: 'in_progress' };
    }

    public canEdit(): boolean {
        return false;
    }

    public canLogTime(): boolean {
        return false;
    }
}

export class PlanStateContext {
    private state: PlanState;

    constructor(status: PlanStatus = 'todo') {
        this.state = createPlanState(status);
    }

    public syncStatus(status: PlanStatus): void {
        this.state = createPlanState(status);
    }

    public getStatus(): PlanStatus {
        return this.state.getStatus();
    }

    public canEdit(): boolean {
        return this.state.canEdit();
    }

    public canLogTime(): boolean {
        return this.state.canLogTime();
    }

    public start(plan: StudyPlan): StudyPlan {
        const next = this.state.start(plan);
        this.syncStatus(next.status);
        return next;
    }

    public complete(plan: StudyPlan): StudyPlan {
        const next = this.state.complete(plan);
        this.syncStatus(next.status);
        return next;
    }

    public reopen(plan: StudyPlan): StudyPlan {
        const next = this.state.reopen(plan);
        this.syncStatus(next.status);
        return next;
    }

    public logMinutes(plan: StudyPlan, minutes: number): StudyPlan {
        if (!Number.isFinite(minutes) || minutes <= 0) {
            throw new Error('학습 시간은 0보다 큰 숫자여야 합니다.');
        }
        this.syncStatus(plan.status);
        if (!this.state.canLogTime()) {
            throw new Error('완료된 계획에는 학습 시간을 추가할 수 없습니다.');
        }
        return {
            ...plan,
            actualMinutes: plan.actualMinutes + minutes,
        };
    }
}