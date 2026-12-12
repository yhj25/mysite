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
import { toStudyPlanDocument } from './repositories/planRepository';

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

const handleSubmit = async () => {
  controller.setDraft(viewState.value.draft);
  console.log('1. handleSubmit 진입!', { user: currentUser.value, draft: viewState.value.draft });
  const nextState = await controller.submitDraft(buildPlan, defaultDueDate);
  console.log('2. submitDraft 끝:', nextState);
  sync(nextState);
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


const handleToggleStatus = async (plan: StudyPlan) => {
  try {
    const uid = authGuard.requireUid();
    stateContext.syncStatus(plan.status);
    const nextPlan =
        plan.status === 'completed'
            ? stateContext.reopen(plan)
            : stateContext.complete(plan);

    await collectionAdapter.setDoc(
        `users/${uid}/plans/${nextPlan.id}`,
        toStudyPlanDocument(nextPlan)
    );

    sync(await controller.loadPlans());
  } catch (err) {
    viewState.value = {
      ...viewState.value,
      phase: 'error',
      errorMessage:
          err instanceof Error ? err.message : '학습 계획 상태 변경에 실패했습니다.',
    };
  }
};
const handleRetryLoad = async () => {
  sync(await controller.loadPlans());
};
</script>
<template>
  <section aria-label="학습 계획 관리">
    <p v-if="viewState.errorMessage" role="alert">{{ viewState.errorMessage }}</p>
    <p v-if="setupError" role="alert">{{ setupError }}</p>
    <section v-if="!currentUser">
      <h2>{{ isSignupMode ? '회원가입' : '로그인' }}</h2>
      <form @submit.prevent="handleAuthSubmit">
        <input
            v-model="emailInput"
            type="email"
            placeholder="이메일"
            autocomplete="username"
            :disabled="authBusy"
            @keydown.enter.prevent="handleSubmit"
            required
        />
        <input
            v-model="passwordInput"
            type="password"
            placeholder="비밀번호"
            autocomplete="current-password"
            :disabled="authBusy"
            @keydown.enter.prevent="handleSubmit"
            required
        />
        <button type="submit" :disabled="authBusy">
          {{ authBusy ? '처리 중...' : isSignupMode ? '회원가입' : '로그인' }}
        </button>
        <button type="button" :disabled="authBusy" @click="isSignupMode = !isSignupMode">
          {{ isSignupMode ? '기존 계정으로 로그인' : '새 계정 만들기' }}
        </button>
      </form>
      <p v-if="authError" role="alert">{{ authError }}</p>
    </section>

    <div v-else>
      <span>로그인 계정: {{ currentUser.email ?? currentUser.uid }}</span>
      <button type="button" :disabled="authBusy" @click="handleLogout">로그아웃</button>
    </div>

    <form @submit.prevent="handleSubmit">
      <h2>{{ viewState.editingPlanId ? '학습 계획 수정' : '새 학습 계획 등록' }}</h2>

      <div>
        <label for="plan-title">제목</label>
        <input
            id="plan-title"
            :value="viewState.draft.title"
            type="text"
            :disabled="viewState.phase === 'loading'"
            placeholder="예: TypeScript 제네릭 복습"
            @input="updateDraft({ title: ($event.target as HTMLInputElement).value })"
            @keydown.enter.prevent="handleSubmit"
        />
      </div>

      <div>
        <label for="plan-subject">과목</label>
        <input
            id="plan-subject"
            v-model="viewState.draft.subject"
            type="text"
            :disabled="viewState.phase === 'loading'"
            @keydown.enter.prevent="handleSubmit"
        />
      </div>

      <div>
        <label for="plan-period">기간</label>
        <select
            id="plan-period"
            v-model="viewState.draft.period"
            :disabled="viewState.phase === 'loading'"
        >
          <option value="daily">일간</option>
          <option value="weekly">주간</option>
          <option value="monthly">월간</option>
        </select>
      </div>

      <div>
        <label for="plan-due-date">마감일</label>
        <input
            id="plan-due-date"
            v-model="viewState.draft.dueDate"
            type="date"
            :disabled="viewState.phase === 'loading'"
            @keydown.enter.prevent="handleSubmit"
        />
      </div>

      <div>
        <label for="plan-target-minutes">목표 시간(분)</label>
        <input
            id="plan-target-minutes"
            v-model.number="viewState.draft.targetMinutes"
            type="number"
            min="1"
            :disabled="viewState.phase === 'loading'"
            @keydown.enter.prevent="handleSubmit"
        />
      </div>

      <div>
        <button type="submit" :disabled="viewState.phase === 'loading' || !currentUser">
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
            :disabled="viewState.phase === 'loading'"
            @click="handleCancelEdit"
        >
          수정 취소
        </button>
      </div>
    </form>

    <div v-if="viewState.warnings.length > 0" role="status">
      <ul>
        <li v-for="msg in viewState.warnings" :key="msg">{{ msg }}</li>
      </ul>
    </div>

    <div v-if="viewState.phase === 'error' && viewState.errorMessage" role="alert">
      <button
          type="button"
          :disabled="isLoading"
          @click="handleRetryLoad"
      >
        목록 다시 불러오기
      </button>
    </div>

    <p v-if="viewState.phase === 'loading' && viewState.plans.length === 0">
      학습 계획을 불러오는 중입니다...
    </p>

    <p
        v-else-if="
        viewState.phase !== 'loading' &&
        viewState.isEmpty &&
        viewState.phase !== 'error'
      "
    >
      등록된 학습 계획이 아직 없습니다. 위 폼에서 첫 계획을 추가해 보세요.
    </p>

    <div v-if="viewState.plans.length > 0" role="group" aria-label="기간별 필터">
      <button
          type="button"
          :aria-pressed="selectedPeriod === 'all'"
          @click="selectedPeriod = 'all'"
      >
        전체 ({{ viewState.plans.length }})
      </button>
      <button
          type="button"
          :aria-pressed="selectedPeriod === 'daily'"
          @click="selectedPeriod = 'daily'"
      >
        일간
      </button>
      <button
          type="button"
          :aria-pressed="selectedPeriod === 'weekly'"
          @click="selectedPeriod = 'weekly'"
      >
        주간
      </button>
      <button
          type="button"
          :aria-pressed="selectedPeriod === 'monthly'"
          @click="selectedPeriod = 'monthly'"
      >
        월간
      </button>
    </div>

    <p v-if="viewState.plans.length > 0 && filteredPlans.length === 0">
      선택한 기간에 해당하는 학습 계획이 없습니다.
    </p>

    <ul v-if="filteredPlans.length > 0">
      <li v-for="plan in filteredPlans" :key="plan.id">
        <strong>{{ plan.title }}</strong> ({{ plan.subject }} · {{ plan.period }}) —
        <span>{{ plan.status }}</span> / <span>{{ plan.targetMinutes }}분</span> /
        <span>마감 {{ plan.dueDate }}</span>
        <div>
          <button
              type="button"
              :disabled="viewState.phase === 'loading'"
              @click="handleToggleStatus(plan)"
          >
            {{ plan.status === 'completed' ? '진행중으로 변경' : '완료 처리' }}
          </button>
          <button
              type="button"
              :disabled="viewState.phase === 'loading' || !canModifyCompletedPlan(plan)"
              @click="handleEdit(plan)"
          >
            {{ canModifyCompletedPlan(plan) ? '수정' : '완료됨(수정 불가)' }}
          </button>
          <button
              type="button"
              :disabled="viewState.phase === 'loading' || !canModifyCompletedPlan(plan)"
              @click="handleDelete(plan.id)"
          >
            삭제
          </button>
        </div>
      </li>
    </ul>

    <ul v-if="filteredPlans.length > 0">
      <li v-for="plan in viewState.plans" :key="plan.id">
        <strong>{{ plan.title }}</strong> ({{ plan.subject }} · {{ plan.period }}) —
        <span>{{ plan.status }}</span> / <span>{{ plan.targetMinutes }}분</span> /
        <span>마감 {{ plan.dueDate }}</span>
        <div>
          <button
              type="button"
              :disabled="viewState.phase === 'loading'"
              @click="handleToggleStatus(plan)"
          >
            {{ plan.status === 'completed' ? '진행중으로 변경' : '완료 처리' }}
          </button>
          <button
              type="button"
              :disabled="viewState.phase === 'loading' || !canModifyCompletedPlan(plan)"
              @click="handleEdit(plan)"
          >
            {{ canModifyCompletedPlan(plan) ? '수정' : '완료됨(수정 불가)' }}
          </button>
          <button
              type="button"
              :disabled="viewState.phase === 'loading' || !canModifyCompletedPlan(plan)"
              @click="handleDelete(plan.id)"
          >
            삭제
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>