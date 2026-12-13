<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  PlanAsyncController,
  type PlanAsyncState,
  type PlanDraftForm,
} from './services/planAsynController';
import { canModifyCompletedPlan } from './services/planRules';
import { StudyPlanCrudService } from './services/planCrudservice';
import { StudyPlanBuilder } from './builders/studyPlanBuilder';
import {
  LoggingPlanServiceDecorator,
  SafeMessagePlanServiceDecorator,
  type PlanServicePort,
} from './decorators/planServiceDecorator';
import { PlanAuthGuard } from './auth/authGuard';
import {
  PlanAuthService,
  type AuthGateway,
  type AuthUserSession,
} from './auth/authService';
import { FirebasePlanCollectionAdapter } from './repositories/firestorePlanAdapter';
import {
  FirestorePlanRepository,
  type PlanCollectionAdapter,
} from './repositories/planRepository';
import { FirebaseClient } from './config/firebaseClient';
import type { StudyPlan } from './types/studyPlan';
import { PlanStateContext } from './states/planState';
import {
  PlanSubjectStore,
  PlanSummaryObserver,
  type PlanSummary,
} from './observers/planObserver';

const firebaseClient = FirebaseClient.getInstance();
const authGuard = new PlanAuthGuard();

function createFirebaseAuthGateway(): AuthGateway {
  const auth = firebaseClient.auth;
  if (!auth) {
    return {
      onAuthStateChanged(callback) {
        callback(null);
        return () => {};
      },
      async signInWithEmail() {
        throw new Error('Firebase Auth가 초기화되지 않았습니다. .env.local 설정을 확인해 주세요.');
      },
      async signUpWithEmail() {
        throw new Error('Firebase Auth가 초기화되지 않았습니다. .env.local 설정을 확인해 주세요.');
      },
      async signOut() {},
    };
  }

  return {
    onAuthStateChanged(callback) {
      return onAuthStateChanged(auth, (firebaseUser) => {
        callback(
            firebaseUser
                ? { uid: firebaseUser.uid, email: firebaseUser.email }
                : null
        );
      });
    },
    async signInWithEmail(email: string, password: string): Promise<AuthUserSession> {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      return {
        uid: credential.user.uid,
        email: credential.user.email,
      };
    },
    async signUpWithEmail(email: string, password: string): Promise<AuthUserSession> {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      return {
        uid: credential.user.uid,
        email: credential.user.email,
      };
    },
    async signOut(): Promise<void> {
      await signOut(auth);
    },
  };
}

const fallbackAdapter: PlanCollectionAdapter = {
  async listDocs() {
    return [];
  },
  async setDoc() {},
  async deleteDoc() {},
};

const authService = new PlanAuthService(createFirebaseAuthGateway());
const collectionAdapter: PlanCollectionAdapter = firebaseClient.db
    ? new FirebasePlanCollectionAdapter(firebaseClient.db)
    : fallbackAdapter;
const repository = new FirestorePlanRepository(collectionAdapter);
const baseService = new StudyPlanCrudService(repository, authGuard);
const service: PlanServicePort = new SafeMessagePlanServiceDecorator(
    new LoggingPlanServiceDecorator(baseService)
);

const buildPlan = (draft: PlanDraftForm, editingPlanId: string | null): StudyPlan => {
  const ownerId = authGuard.requireUid();
  const builder = new StudyPlanBuilder(ownerId, draft.title.trim())
      .withPeriod(draft.period)
      .withTargetMinutes(draft.targetMinutes)
      .withDueDate(draft.dueDate);

  if (draft.subject.trim()) {
    builder.withSubject(draft.subject.trim());
  }

  const built = builder.build();
  return editingPlanId ? { ...built, id: editingPlanId } : built;
};

const defaultDueDate = new Date().toISOString().slice(0, 10);
const controller = new PlanAsyncController(service, defaultDueDate);
const viewState = ref<PlanAsyncState>(controller.getState());
const isLoading = computed(() => viewState.value.phase === 'loading');
const setupError = ref<string | null>(firebaseClient.setupError);

const currentUser = ref<AuthUserSession | null>(authGuard.getUser());
const emailInput = ref('');
const passwordInput = ref('');
const isSignupMode = ref(false);
const authBusy = ref(false);
const authError = ref<string | null>(null);

type PeriodFilter = 'all' | 'daily' | 'weekly' | 'monthly';

const selectedPeriod = ref<PeriodFilter>('all');

const filteredPlans = computed(() => {
  if (selectedPeriod.value === 'all') {
    return viewState.value.plans;
  }
  return viewState.value.plans.filter((plan) => plan.period === selectedPeriod.value);
});

const subjectStore = new PlanSubjectStore();
const summaryObserver = new PlanSummaryObserver();
subjectStore.register(summaryObserver);

const planSummary = computed<PlanSummary>(() => {
  subjectStore.setPlans(filteredPlans.value);
  return summaryObserver.getSummary();
});

let unsubscribeAuth: (() => void) | null = null;

const sync = (next: PlanAsyncState) => {
  viewState.value = next;
};

const updateDraft = (patch: Partial<PlanDraftForm>) => {
  sync(controller.setDraft(patch));
};

onMounted(async () => {
  unsubscribeAuth = authService.subscribe(async (user: AuthUserSession | null) => {
    currentUser.value = user;
    authGuard.setUser(user);
    sync(await controller.loadPlans());
  });
});

onUnmounted(() => {
  unsubscribeAuth?.();
});

const handleAuthSubmit = async () => {
  if (authBusy.value) return;
  authBusy.value = true;
  authError.value = null;
  try {
    if (isSignupMode.value) {
      await authService.register(emailInput.value, passwordInput.value);
    } else {
      await authService.login(emailInput.value, passwordInput.value);
    }
    passwordInput.value = '';
  } catch (error) {
    authError.value = error instanceof Error ? error.message : '인증 처리 중 오류가 발생했습니다.';
  } finally {
    authBusy.value = false;
  }
};

const handleLogout = async () => {
  if (authBusy.value) return;
  authBusy.value = true;
  authError.value = null;
  try {
    await authService.logout();
  } catch (error) {
    authError.value = error instanceof Error ? error.message : '로그아웃 중 오류가 발생했습니다.';
  } finally {
    authBusy.value = false;
  }
};

const dueDateError = ref<string | null>(null);

const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getCurrentMinDueDate = (): string => formatLocalDate(new Date());


const handleSubmit = async () => {
  dueDateError.value = null;
  const minDueDate = getCurrentMinDueDate();

  if (viewState.value.draft.dueDate && viewState.value.draft.dueDate < minDueDate) {
    dueDateError.value = `현재 시점 기준 과거 날짜(${viewState.value.draft.dueDate})는 마감일로 설정할 수 없습니다. ${minDueDate} 이후로 선택해 주세요.`;
    return;
  }

  controller.setDraft(viewState.value.draft);
  const nextState = await controller.submitDraft(buildPlan, minDueDate);
  sync(nextState);
};

const dueDateInputRef = ref<HTMLInputElement | null>(null);

const openDueDatePicker = () => {
  const input = dueDateInputRef.value;
  if (!input || input.disabled) return;

  if (typeof input.showPicker === 'function') {
    input.showPicker();
  } else {
    input.focus();
  }
};


const stateContext = new PlanStateContext();

const handleEdit = (plan: StudyPlan) => {
  sync(controller.startEdit(plan));
};

const handleCancelEdit = () => {
  sync(controller.cancelEdit(defaultDueDate));
};

const handleDelete = async (planId: string) => {
  sync(await controller.deletePlan(planId));
};

const handleRetryLoad = async () => {
  sync(await controller.loadPlans());
};

const handleToggleStatus = async (plan: StudyPlan) => {
  if (viewState.value.phase === 'loading') return;

  stateContext.syncStatus(plan.status);
  const nextPlan =
      plan.status === 'completed'
          ? stateContext.reopen(plan)
          : stateContext.complete(plan);

  const prevDraft = viewState.value.draft;
  const prevEditingId = viewState.value.editingPlanId;

  // nextPlan의 값으로 임시 초안을 맞추고 기존 수정 상태는 유지
  controller.setDraft({
    title: nextPlan.title,
    subject: nextPlan.subject,
    period: nextPlan.period,
    dueDate: nextPlan.dueDate,
    targetMinutes: nextPlan.targetMinutes,
  });

  const resultState = await controller.submitDraft(
      () => nextPlan,
      defaultDueDate
  );

  controller.setDraft(prevDraft);
  if (prevEditingId && resultState.phase === 'success') {
    const editingTarget = resultState.plans.find((p) => p.id === prevEditingId);
    if (editingTarget) {
      sync(controller.startEdit(editingTarget));
      return;
    }
  }

  sync({
    ...resultState,
    editingPlanId: resultState.phase === 'error' ? prevEditingId : resultState.editingPlanId,
    draft: resultState.phase === 'error' ? prevDraft : resultState.draft,
  });
};
</script>

<template>
  <div class="sky-page">
    <section class="cloud-shell" aria-label="학습 계획 관리">
      <header class="sky-header">
        <span class="sky-badge">☁️ Study Cloud</span>
        <h1 class="sky-title">나의 학습 계획</h1>
        <p class="sky-subtitle">구름처럼 가볍게 계획을 세우고 차근차근 채워 보세요</p>
      </header>

      <!-- 최상단 피드백 영역 -->
      <div v-if="viewState.errorMessage || setupError" class="feedback-stack">
        <p v-if="viewState.errorMessage" class="feedback-banner feedback-error" role="alert">
          <span class="feedback-tag">오류</span>
          <span>{{ viewState.errorMessage }}</span>
        </p>
        <p v-if="setupError" class="feedback-banner feedback-error" role="alert">
          <span class="feedback-tag">설정 오류</span>
          <span>{{ setupError }}</span>
        </p>
      </div>

      <!-- 로그인 / 회원가입 또는 로그인 상태 -->
      <section v-if="!currentUser" class="cloud-card auth-card">
        <h2 class="card-title">{{ isSignupMode ? '회원가입' : '로그인' }}</h2>
        <form class="auth-form" @submit.prevent="handleAuthSubmit">
          <input
              v-model="emailInput"
              class="cloud-input"
              type="email"
              placeholder="이메일"
              autocomplete="username"
              :disabled="authBusy"
              @keydown.enter.prevent="handleSubmit"
              required
          />
          <input
              v-model="passwordInput"
              class="cloud-input"
              type="password"
              placeholder="비밀번호"
              autocomplete="current-password"
              :disabled="authBusy"
              @keydown.enter.prevent="handleSubmit"
              required
          />
          <div class="btn-row">
            <button type="submit" class="pill-btn pill-primary" :disabled="authBusy">
              {{ authBusy ? '처리 중...' : isSignupMode ? '회원가입' : '로그인' }}
            </button>
            <button
                type="button"
                class="pill-btn pill-soft"
                :disabled="authBusy"
                @click="isSignupMode = !isSignupMode"
            >
              {{ isSignupMode ? '기존 계정으로 로그인' : '새 계정 만들기' }}
            </button>
          </div>
        </form>
        <p v-if="authError" class="feedback-banner feedback-error feedback-mt" role="alert">
          <span class="feedback-tag">인증 알림</span>
          <span>{{ authError }}</span>
        </p>
      </section>

      <div v-else class="cloud-card user-bar">
        <span class="user-info">
          <span class="user-dot"></span>
          로그인 계정: <strong>{{ currentUser.email ?? currentUser.uid }}</strong>
        </span>
        <button type="button" class="pill-btn pill-soft pill-sm" :disabled="authBusy" @click="handleLogout">
          로그아웃
        </button>
      </div>

      <!-- 학습 계획 등록 / 수정 폼 -->
      <form class="cloud-card plan-form" @submit.prevent="handleSubmit">
        <h2 class="card-title">
          {{ viewState.editingPlanId ? '학습 계획 수정' : '새 학습 계획 등록' }}
        </h2>

        <div class="form-grid">
          <div class="field-group field-full">
            <label class="field-label" for="plan-title">제목</label>
            <input
                id="plan-title"
                class="cloud-input"
                :value="viewState.draft.title"
                type="text"
                :disabled="viewState.phase === 'loading'"
                placeholder="예: TypeScript 제네릭 복습"
                @input="updateDraft({ title: ($event.target as HTMLInputElement).value })"
                @keydown.enter.prevent="handleSubmit"
            />
          </div>

          <div class="field-group">
            <label class="field-label" for="plan-subject">과목</label>
            <input
                id="plan-subject"
                v-model="viewState.draft.subject"
                class="cloud-input"
                type="text"
                :disabled="viewState.phase === 'loading'"
                @keydown.enter.prevent="handleSubmit"
            />
          </div>

          <div class="field-group">
            <label class="field-label" for="plan-period">기간</label>
            <select
                id="plan-period"
                v-model="viewState.draft.period"
                class="cloud-input cloud-select"
                :disabled="viewState.phase === 'loading'"
            >
              <option value="daily">일간</option>
              <option value="weekly">주간</option>
              <option value="monthly">월간</option>
            </select>
          </div>

          <div class="field-group">
            <label class="field-label" for="plan-due-date">마감일</label>
            <div class="date-input-wrap">
              <input
                  ref="dueDateInputRef"
                  id="plan-due-date"
                  v-model="viewState.draft.dueDate"
                  class="cloud-input date-input"
                  type="date"
                  :min="getCurrentMinDueDate()"
                  :aria-invalid="!!dueDateError"
                  :aria-describedby="dueDateError ? 'due-date-error' : undefined"
                  :disabled="viewState.phase === 'loading'"
                  @change="dueDateError = null"
                  @keydown.enter.prevent="handleSubmit"
              />
              <button
                  type="button"
                  class="calendar-trigger-btn"
                  aria-label="마감일 달력 열기"
                  :disabled="viewState.phase === 'loading'"
                  @click="openDueDatePicker"
              >
                📅
              </button>
            </div>
            <p v-if="dueDateError" id="due-date-error" class="field-error" role="alert">
              {{ dueDateError }}
            </p>
          </div>

          <div class="field-group">
            <label class="field-label" for="plan-target-minutes">목표 시간(분)</label>
            <input
                id="plan-target-minutes"
                v-model.number="viewState.draft.targetMinutes"
                class="cloud-input"
                type="number"
                min="1"
                :disabled="viewState.phase === 'loading'"
                @keydown.enter.prevent="handleSubmit"
            />
          </div>
        </div>

        <div class="btn-row form-actions">
          <button
              type="submit"
              class="pill-btn pill-primary"
              :disabled="viewState.phase === 'loading' || !currentUser"
          >
            {{
              viewState.phase === 'loading'
                  ? '저장 중...'
                  : viewState.editingPlanId
                      ? '수정 저장 / 재시도'
                      : '계획 저장 / 재시도'
            }}
          </button>

          <button
              v-if="viewState.editingPlanId"
              type="button"
              class="pill-btn pill-soft"
              :disabled="viewState.phase === 'loading'"
              @click="handleCancelEdit"
          >
            수정 취소
          </button>
        </div>
      </form>

      <!-- 경고 / 재시도 / 로딩 / 빈 목록 피드백 -->
      <div v-if="viewState.warnings.length > 0" class="feedback-banner feedback-warn" role="status">
        <span class="feedback-tag">안내</span>
        <ul class="warning-list">
          <li v-for="msg in viewState.warnings" :key="msg">{{ msg }}</li>
        </ul>
      </div>

      <div v-if="viewState.phase === 'error' && viewState.errorMessage" class="feedback-banner feedback-error retry-box" role="alert">
        <div class="retry-inner">
          <span class="feedback-tag">불러오기 실패</span>
          <span>목록을 불러오지 못했어요.</span>
        </div>
        <button
            type="button"
            class="pill-btn pill-alert pill-sm"
            :disabled="isLoading"
            @click="handleRetryLoad"
        >
          목록 다시 불러오기
        </button>
      </div>

      <p v-if="viewState.phase === 'loading' && viewState.plans.length === 0" class="feedback-banner feedback-info">
        <span class="feedback-tag">로딩 중</span>
        <span>학습 계획을 불러오는 중입니다...</span>
      </p>

      <p
          v-else-if="
          viewState.phase !== 'loading' &&
          viewState.isEmpty &&
          viewState.phase !== 'error'
        "
          class="feedback-banner feedback-info"
      >
        <span class="feedback-tag">비어 있음</span>
        <span>등록된 학습 계획이 아직 없습니다. 위 폼에서 첫 계획을 추가해 보세요.</span>
      </p>

      <!-- 기간 필터 & 달성률 요약 -->
      <section v-if="viewState.plans.length > 0" class="cloud-card summary-card">
        <div class="filter-bar" role="group" aria-label="기간별 필터">
          <button
              type="button"
              class="chip-btn"
              :class="{ 'is-active': selectedPeriod === 'all' }"
              :aria-pressed="selectedPeriod === 'all'"
              @click="selectedPeriod = 'all'"
          >
            전체 ({{ viewState.plans.length }})
          </button>
          <button
              type="button"
              class="chip-btn"
              :class="{ 'is-active': selectedPeriod === 'daily' }"
              :aria-pressed="selectedPeriod === 'daily'"
              @click="selectedPeriod = 'daily'"
          >
            일간
          </button>
          <button
              type="button"
              class="chip-btn"
              :class="{ 'is-active': selectedPeriod === 'weekly' }"
              :aria-pressed="selectedPeriod === 'weekly'"
              @click="selectedPeriod = 'weekly'"
          >
            주간
          </button>
          <button
              type="button"
              class="chip-btn"
              :class="{ 'is-active': selectedPeriod === 'monthly' }"
              :aria-pressed="selectedPeriod === 'monthly'"
              @click="selectedPeriod = 'monthly'"
          >
            월간
          </button>
        </div>

        <div v-if="planSummary.totalCount > 0" class="progress-box">
          <div class="progress-top">
            <span class="progress-label">
              달성률: <strong>{{ planSummary.progressRate }}%</strong>
            </span>
            <span class="progress-detail">
              {{ planSummary.completedCount }} / {{ planSummary.totalCount }} 완료 ·
              진행중 {{ planSummary.inProgressCount }} · 대기 {{ planSummary.todoCount }}
            </span>
          </div>
          <div class="progress-track" aria-hidden="true">
            <div
                class="progress-fill"
                :style="{ width: `${Math.min(100, Math.max(0, planSummary.progressRate))}%` }"
            ></div>
          </div>
        </div>
      </section>

      <p
          v-if="viewState.plans.length > 0 && filteredPlans.length === 0"
          class="feedback-banner feedback-info"
      >
        <span class="feedback-tag">필터 안내</span>
        <span>선택한 기간에 해당하는 학습 계획이 없습니다.</span>
      </p>

      <!-- 계획 카드 목록 -->
      <ul v-if="filteredPlans.length > 0" class="plan-list">
        <li
            v-for="plan in filteredPlans"
            :key="plan.id"
            class="cloud-card plan-item"
            :class="{ 'is-completed': plan.status === 'completed' }"
        >
          <div class="plan-main">
            <div class="plan-title-row">
              <strong class="plan-title">{{ plan.title }}</strong>
              <span class="status-pill" :data-status="plan.status">{{ plan.status }}</span>
            </div>
            <div class="plan-meta">
              <span>{{ plan.subject }} · {{ plan.period }}</span>
              <span>{{ plan.targetMinutes }}분</span>
              <span>마감 {{ plan.dueDate }}</span>
            </div>
          </div>

          <div class="plan-actions">
            <button
                type="button"
                class="pill-btn pill-primary pill-sm"
                :disabled="viewState.phase === 'loading'"
                @click="handleToggleStatus(plan)"
            >
              {{ plan.status === 'completed' ? '진행중으로 변경' : '완료 처리' }}
            </button>
            <button
                type="button"
                class="pill-btn pill-soft pill-sm"
                :disabled="viewState.phase === 'loading' || !canModifyCompletedPlan(plan)"
                @click="handleEdit(plan)"
            >
              {{ canModifyCompletedPlan(plan) ? '수정' : '완료됨(수정 불가)' }}
            </button>
            <button
                type="button"
                class="pill-btn pill-danger pill-sm"
                :disabled="viewState.phase === 'loading' || !canModifyCompletedPlan(plan)"
                @click="handleDelete(plan.id)"
            >
              삭제
            </button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.sky-page {
  min-height: 100vh;
  padding: 32px 16px 64px;
  background:
      radial-gradient(circle at 15% 12%, rgba(255, 255, 255, 0.92) 0%, rgba(255, 255, 255, 0) 38%),
      radial-gradient(circle at 85% 18%, rgba(214, 240, 255, 0.88) 0%, rgba(214, 240, 255, 0) 42%),
      linear-gradient(180deg, #dff1ff 0%, #eef8ff 48%, #fbfdff 100%);
  color: #23415c;
  font-family: 'Pretendard', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, sans-serif;
}

.sky-page *,
.sky-page *::before,
.sky-page *::after {
  box-sizing: border-box;
}

.cloud-shell {
  max-width: 760px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.sky-header {
  text-align: center;
  padding: 14px 18px 6px;
}

.sky-badge {
  display: inline-block;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid #cce7ff;
  color: #2f75b5;
  font-size: 0.85rem;
  font-weight: 700;
  box-shadow: 0 6px 18px rgba(126, 184, 232, 0.22);
}

.sky-title {
  margin: 10px 0 6px;
  font-size: 1.95rem;
  font-weight: 800;
  color: #1f4668;
  letter-spacing: -0.02em;
}

.sky-subtitle {
  margin: 0;
  font-size: 0.96rem;
  color: #557b9c;
}

.cloud-card {
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(8px);
  border: 2px solid #d8ecff;
  border-radius: 26px;
  padding: 22px 24px;
  box-shadow:
      0 14px 32px rgba(116, 177, 228, 0.18),
      0 4px 10px rgba(154, 203, 242, 0.14),
      inset 0 2px 0 rgba(255, 255, 255, 0.95);
}

.card-title {
  margin: 0 0 16px;
  font-size: 1.15rem;
  font-weight: 700;
  color: #234b6e;
}

.user-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px;
  border-radius: 999px;
}

.user-info {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.92rem;
  color: #2d567a;
  word-break: break-all;
}

.user-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #6bc4ff;
  box-shadow: 0 0 0 4px rgba(107, 196, 255, 0.25);
  flex-shrink: 0;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-full {
  grid-column: 1 / -1;
}

.field-label {
  font-size: 0.88rem;
  font-weight: 700;
  color: #356187;
  padding-left: 4px;
}

.cloud-input {
  width: 100%;
  padding: 12px 16px;
  border-radius: 18px;
  border: 1.5px solid #cde6fc;
  background: #f8fcff;
  color: #1f405e;
  font-size: 0.95rem;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.cloud-input:focus {
  outline: none;
  background: #ffffff;
  border-color: #6ab9ff;
  box-shadow: 0 0 0 4px rgba(106, 185, 255, 0.22);
}

.cloud-input:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 6px;
}

.form-actions {
  margin-top: 16px;
}

.pill-btn {
  border: none;
  border-radius: 999px;
  padding: 11px 20px;
  font-size: 0.92rem;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

.pill-btn:hover:not(:disabled) {
  transform: translateY(-2px);
}

.pill-btn:active:not(:disabled) {
  transform: translateY(0);
}

.pill-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.pill-sm {
  padding: 8px 14px;
  font-size: 0.84rem;
}

.pill-primary {
  background: linear-gradient(135deg, #74c2ff 0%, #4da3f5 100%);
  color: #ffffff;
  box-shadow: 0 8px 18px rgba(77, 163, 245, 0.3);
}

.pill-primary:hover:not(:disabled) {
  box-shadow: 0 10px 22px rgba(77, 163, 245, 0.38);
}

.pill-soft {
  background: #eaf5ff;
  color: #2b6599;
  border: 1px solid #cce6fc;
  box-shadow: 0 5px 12px rgba(132, 189, 238, 0.18);
}

.pill-danger {
  background: #ffe9ee;
  color: #b83b56;
  border: 1px solid #ffc7d4;
  box-shadow: 0 5px 12px rgba(224, 96, 126, 0.14);
}

.pill-alert {
  background: #d9485f;
  color: #ffffff;
  box-shadow: 0 6px 14px rgba(217, 72, 95, 0.28);
}

/* 피드백 문구 강조 */
.feedback-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.feedback-mt {
  margin-top: 12px;
}

.feedback-banner {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px;
  border-radius: 20px;
  font-weight: 700;
  font-size: 0.94rem;
  box-shadow: 0 10px 24px rgba(72, 126, 173, 0.14);
}

.feedback-tag {
  flex-shrink: 0;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.feedback-error {
  background: #fff0f3;
  color: #9e233b;
  border: 1.5px solid #ffb8c6;
  border-left: 6px solid #e04863;
}

.feedback-error .feedback-tag {
  background: #e04863;
  color: #ffffff;
}

.feedback-warn {
  background: #fff9e6;
  color: #7c5809;
  border: 1.5px solid #ffe08a;
  border-left: 6px solid #f0b429;
}

.feedback-warn .feedback-tag {
  background: #f0b429;
  color: #ffffff;
}

.feedback-info {
  background: #eef8ff;
  color: #245682;
  border: 1.5px solid #bfe2ff;
  border-left: 6px solid #57afff;
}

.feedback-info .feedback-tag {
  background: #57afff;
  color: #ffffff;
}

.warning-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.retry-box {
  justify-content: space-between;
  flex-wrap: wrap;
}

.retry-inner {
  display: flex;
  align-items: center;
  gap: 10px;
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip-btn {
  border: 1.5px solid #cfe8ff;
  background: #f5faff;
  color: #36658f;
  border-radius: 999px;
  padding: 8px 16px;
  font-size: 0.88rem;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;
}

.chip-btn:hover {
  background: #e5f3ff;
  transform: translateY(-1px);
}

.chip-btn.is-active {
  background: linear-gradient(135deg, #74c2ff 0%, #4da3f5 100%);
  border-color: transparent;
  color: #ffffff;
  box-shadow: 0 6px 16px rgba(77, 163, 245, 0.28);
}

.progress-box {
  background: #f4faff;
  border: 1px solid #d7ecff;
  border-radius: 20px;
  padding: 14px 16px;
}

.progress-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.progress-label {
  font-size: 1rem;
  color: #20486b;
}

.progress-detail {
  font-size: 0.85rem;
  color: #567d9e;
}

.progress-track {
  width: 100%;
  height: 12px;
  border-radius: 999px;
  background: #dceeff;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #8fd3ff 0%, #4da3f5 100%);
  transition: width 0.28s ease;
}

.plan-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.plan-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 22px;
  transition: transform 0.16s ease, box-shadow 0.2s ease;
}

.plan-item:hover {
  transform: translateY(-2px);
  box-shadow:
      0 18px 36px rgba(116, 177, 228, 0.22),
      0 6px 14px rgba(154, 203, 242, 0.16);
}

.plan-item.is-completed {
  background: rgba(244, 250, 255, 0.82);
  border-color: #cce3f7;
}

.plan-item.is-completed .plan-title {
  text-decoration: line-through;
  color: #6f91ad;
}

.plan-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.plan-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.plan-title {
  font-size: 1.04rem;
  font-weight: 700;
  color: #1f4466;
}

.status-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 700;
  background: #e6f3ff;
  color: #2f72ad;
}

.status-pill[data-status='completed'] {
  background: #dff6ec;
  color: #1f7a58;
}

.status-pill[data-status='in_progress'] {
  background: #fff3d6;
  color: #966608;
}

.plan-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 0.86rem;
  color: #5b80a1;
}

.plan-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  flex-shrink: 0;
}

@media (max-width: 640px) {
  .sky-page {
    padding: 20px 12px 48px;
  }

  .cloud-card {
    padding: 18px 16px;
    border-radius: 22px;
  }

  .sky-title {
    font-size: 1.6rem;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .user-bar,
  .plan-item {
    flex-direction: column;
    align-items: stretch;
  }

  .plan-actions {
    justify-content: flex-start;
  }
}

.date-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.date-input {
  width: 100%;
  padding-right: 44px;
}

.date-input::-webkit-calendar-picker-indicator {
  opacity: 0;
  position: absolute;
  right: 0;
  width: 40px;
  height: 100%;
  cursor: pointer;
}

/* 입력창 오른쪽 끝 안쪽에 자리 잡는 버튼 */
.calendar-trigger-btn {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 30px;
  height: 30px;
  padding: 0;
  margin: 0;
  border: none;
  border-radius: 999px;
  background: transparent;
  font-size: 1rem;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 2;
  transition: background-color 0.16s ease, transform 0.16s ease;
}

.calendar-trigger-btn:hover:not(:disabled) {
  background: #e6f3ff;
  transform: translateY(-50%) scale(1.06);
}

.calendar-trigger-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
