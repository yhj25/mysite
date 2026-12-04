import { loadEnv } from 'vite';

const env = { ...loadEnv('production', process.cwd(), ''), ...process.env };
const keys = [
    'VITE_FIREBASE_API_KEY',
    'VITE_FIREBASE_AUTH_DOMAIN',
    'VITE_FIREBASE_PROJECT_ID',
    'VITE_FIREBASE_APP_ID',
];

const missing = keys.filter((k) => !env[k] || env[k].includes('YOUR_'));
if (missing.length > 0) {
    console.error('Firebase 설정 누락:', missing.join(', '));
    process.exit(1);
}