import type { AuthUserSession } from './authService';

export interface AuthGuardDecision {
    allowed: boolean;
    uid: string | null;
    reason?: string;
}

export function evaluatePlanAccess(user: AuthUserSession | null): AuthGuardDecision {
    if (!user || !user.uid.trim()) {
        return {
            allowed: false,
            uid: null,
            reason: '로그인한 사용자만 접근 가능.',
        };
    }

    return {
        allowed: true,
        uid: user.uid,
    };
}

export class PlanAuthGuard {
    private currentUser: AuthUserSession | null;

    constructor(initialUser: AuthUserSession | null = null) {
        this.currentUser = initialUser;
    }

    public setUser(user: AuthUserSession | null): AuthGuardDecision {
        this.currentUser = user;
        return this.checkAccess();
    }

    public getUser(): AuthUserSession | null {
        return this.currentUser;
    }

    public checkAccess(): AuthGuardDecision {
        return evaluatePlanAccess(this.currentUser);
    }

    public requireUid(): string {
        const decision = this.checkAccess();
        if (!decision.allowed || !decision.uid) {
            throw new Error(decision.reason ?? '로그인 필요.');
        }
        return decision.uid;
    }
}