import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export class FirebaseClient {
    private static readonly instance: FirebaseClient = new FirebaseClient();

    public readonly app: FirebaseApp | null = null;
    public readonly auth: Auth | null = null;
    public readonly db: Firestore | null = null;
    public readonly setupError: string | null = null;

    private constructor() {
        const config = {
            apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
            authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
            projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
            appId: import.meta.env.VITE_FIREBASE_APP_ID,
        };

        const missing = Object.values(config).some(
            (value) => !value || String(value).includes('YOUR_')
        );

        if (missing) {
            this.setupError =
                'Firebase 환경변수(.env.local)가 누락되었거나 기본값(YOUR_)이 남아 있습니다.';
            return;
        }

        const firebaseApp =
            getApps().length > 0 ? getApps()[0] : initializeApp(config);

        this.app = firebaseApp;
        this.auth = getAuth(firebaseApp);
        this.db = getFirestore(firebaseApp);
    }

    public static getInstance(): FirebaseClient {
        return FirebaseClient.instance;
    }
}

export const firebaseClient = FirebaseClient.getInstance();