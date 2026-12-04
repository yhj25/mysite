
# 학습 계획 관리 웹서비스 (Study Planner)

Vue 3, TypeScript, Firebase(Authentication Firestore)를 기반으로 구현한 학습 계획 관리 서비스입니다.

## 도구 설치 및 빌드 방법

### 1. 사용 도구 및 환경
Node.js / npm: Node.js LTS(20.x 또는 24.x), npm
프론트엔드: Vue 3, TypeScript, Vite
백엔드/인증/DB: Firebase Authentication, Cloud Firestore 
배포 환경: JCloud(Ubuntu + Nginx), GitHub Actions

### 2. 환경 변수 설정
프로젝트 루트에 `.env.example`을 복사해 `.env.local`을 만들고 Firebase 웹 앱 설정값 4개를 입력합니다.
VITE_FIREBASE_API_KEY=YOUR_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=YOUR_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_APP_ID=YOUR_APP_ID

### 3. 설치, 실행 및 빌드 명령어

```bash
npm install 
npm install firebase
npm run dev
npm run build

변경 사항을 main 브랜치에 커밋하고 푸시해 GitHub Actions 빌드,검증을 확인