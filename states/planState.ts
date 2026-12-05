import type { PlanStatus, StudyPlan } from '../types/studyPlan';

export interface PlanState {
    getStatus(): PlanStatus;
    start(plan: StudyPlan): StudyPlan;
    complete(plan: StudyPlan): StudyPlan;
    reopen(plan: StudyPlan): StudyPlan;
    canEdit(): boolean;
    canLogTime(): boolean;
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
        return { ...plan, status: 'todo' };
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
        return { ...plan, status: 'in_progress' };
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

    public start(plan: StudyPlan): StudyPlan {
        throw new Error('완료한 계획은 되돌리기 불가능');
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