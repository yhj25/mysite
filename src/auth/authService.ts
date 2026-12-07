export interface AuthUserSession {
    uid: string;
    email: string | null;
}

export interface AuthGateway {
    onAuthStateChanged(callback: (user: AuthUserSession | null) => void): () => void;
    signInWithEmail(email: string, password: string): Promise<AuthUserSession>;
    signUpWithEmail(email: string, password: string): Promise<AuthUserSession>;
    signOut(): Promise<void>;
}

export function normalizeAuthError(error: unknown): string {
    if (error instanceof Error) {
        const code = (error as { code?: string }).code ?? '';
        if (code.includes('auth/invalid-credential') || code.includes('auth/wrong-password')) {
            return '이메일 또는 비밀번호가 올바르지 않음.';
        }
        if (code.includes('auth/email-already-in-use')) {
            return '이미 가입된 이메일 주소.';
        }
        if (code.includes('auth/weak-password')) {
            return '비밀번호 조건을 확인.'
        }
        if (code.includes('auth/network-request-failed')) {
            return '네트워크 연결을 확인한 뒤 다시 시도.';
        }
        return error.message || '인증 처리 중 오류가 발생.';
    }
    return '인증 처리 중 오류가 발생.';
}

export class PlanAuthService {
    private gateway: AuthGateway;

    constructor(gateway: AuthGateway) {
        this.gateway = gateway;
    }

    public subscribe(callback: (user: AuthUserSession | null) => void): () => void {
        return this.gateway.onAuthStateChanged(callback);
    }

    public async login(email: string, password: string): Promise<AuthUserSession> {
        const trimmedEmail = email.trim();
        if (!trimmedEmail || !password) {
            throw new Error('이메일과 비밀번호를 모두 입력.');
        }
        try {
            return await this.gateway.signInWithEmail(trimmedEmail, password);
        } catch (error) {
            throw new Error(normalizeAuthError(error));
        }
    }

    public async register(email: string, password: string): Promise<AuthUserSession> {
        const trimmedEmail = email.trim();
        if (!trimmedEmail || !password) {
            throw new Error('이메일과 비밀번호를 모두 입력');
        }
        try {
            return await this.gateway.signUpWithEmail(trimmedEmail, password);
        } catch (error) {
            throw new Error(normalizeAuthError(error));
        }
    }

    public async logout(): Promise<void> {
        try {
            await this.gateway.signOut();
        } catch (error) {
            throw new Error(normalizeAuthError(error));
        }
    }
}