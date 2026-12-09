<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  PlanAsyncController,
  type PlanAsyncState,
  type PlanDraftForm,
} from './services/planAsynController';
import { canModifyCompletedPlan } from './services/planRules';
import type { PlanServicePort } from './decorators/planServiceDecorator';
import type { StudyPlan } from './types/studyPlan';

const isloading = computed(() => viewState.value.phase === 'loading');
const props = defineProps<{
  service: PlanServicePort;
  buildPlan: (draft: PlanDraftForm, editingPlanId: string | null) => StudyPlan;
}>();

const defaultDueDate = new Date().toISOString().slice(0, 10);
const controller = new PlanAsyncController(props.service, defaultDueDate);
const viewState = ref<PlanAsyncState>(controller.getState());

const sync = (next: PlanAsyncState) => {
  viewState.value = next;
};

onMounted(async () => {
  sync(await controller.loadPlans());
});

const handleSubmit = async () => {
  sync(await controller.submitDraft(props.buildPlan, defaultDueDate));
};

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
</script>

<template>
  <section aria-label="학습 계획 관리">
    <form @submit.prevent="handleSubmit">
      <h2>{{ viewState.editingPlanId ? '학습 계획 수정' : '새 학습 계획 등록' }}</h2>

      <div>
        <label for="plan-title">제목</label>
        <input
            id="plan-title"
            v-model="viewState.draft.title"
            type="text"
            :disabled="viewState.phase === 'loading'"
            placeholder="예: TypeScript 제네릭 복습"
        />
      </div>

      <div>
        <label for="plan-subject">과목</label>
        <input
            id="plan-subject"
            v-model="viewState.draft.subject"
            type="text"
            :disabled="viewState.phase === 'loading'"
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
        />
      </div>

      <div>
        <button type="submit" :disabled="viewState.phase === 'loading'">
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
      <p>{{ viewState.errorMessage }}</p>
      <button
          type="button"
          :disabled="isloading"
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

    <ul v-if="viewState.plans.length > 0">
      <li v-for="plan in viewState.plans" :key="plan.id">
        <strong>{{ plan.title }}</strong> ({{ plan.subject }} · {{ plan.period }}) —
        <span>{{ plan.status }}</span> / <span>{{ plan.targetMinutes }}분</span> /
        <span>마감 {{ plan.dueDate }}</span>
        <div>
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