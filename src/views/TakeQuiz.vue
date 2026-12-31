<template>
  <div class="take-quiz-page">
    <!-- Loading State -->
    <div v-if="loading" class="loading-container">
      <div class="loading-spinner"></div>
      <p class="loading-text">{{ loadingMessage }}</p>
    </div>

    <!-- Quiz Content -->
    <div v-else-if="quiz" class="quiz-content">
      <!-- Quiz Header -->
      <div class="quiz-header">
        <div class="breadcrumb">
          <router-link :to="backToCourseLink" class="breadcrumb-link">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
            {{ $t('Back to Course') }}
          </router-link>
          <template v-if="lessonLink">
            <span class="breadcrumb-separator">/</span>
            <router-link :to="lessonLink" class="breadcrumb-link">{{ $t('The lesson') }}</router-link>
          </template>
          <span class="breadcrumb-separator">/</span>
          <span class="breadcrumb-current">{{ $t('Quiz: {v0}', { v0: $td(quiz) }) }}</span>
        </div>

        <div class="quiz-info">
          <h1 class="quiz-title">{{ $td(quiz) }}</h1>
          <!-- A short AI interview on THIS quiz's topic. Not while the quiz is being
               sat: its report shows correct answers, which would answer the paper. -->
          <div class="quiz-topic-interview">
            <TopicInterview :scope="interviewScope" compact
              :disabled="quizStarted && !showResult && !showVoid"
              :disabled-reason="$t('Available before you start the quiz and after you submit it.')" />
            <StudyHelp ref="studyHelp" :page="studyPage" :questions="studyQuestions" :definitions="!quizStarted || showResult || showVoid"
              @permitted="permitted = $event" @sheets="sheetTitles = $event.map(s => s.title)" />
          </div>
          <div class="quiz-meta">
            <div class="meta-item">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              <span>{{ $t('Time: {v0}', { v0: formatTime(remainingTime) }) }}</span>
            </div>
            <div class="meta-item">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
              </svg>
              <span>{{ $t('Questions: {v0}', { v0: quiz.questions?.length || 0 }) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!--
        THE REPRIMAND, and it replaces the result card rather than sitting
        beside it.

        A "you scored 0%" card over the top of an accusation reads as a marking
        error rather than as a penalty, which is the reverse of what a
        reprimand is for. It names the count, it says the quiz was submitted
        and scored zero, and it points at the record - because every action is
        on the ledger the candidate can read, and an accusation without the
        evidence beside it is just an accusation.
      -->
      <div v-if="showVoid" class="quiz-result">
        <div class="result-card failed" role="alertdialog" aria-modal="true">
          <div class="result-icon" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
              <line x1="12" y1="9" x2="12" y2="13"></line>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
          </div>
          <h2 class="result-title">{{ $t(FAIL_HEADLINE) }}</h2>
          <div class="result-score">
            <div class="score-display">
              <span class="score-value">0.0%</span>
              <span class="score-label">{{ $t('Recorded score') }}</span>
            </div>
          </div>
          <p class="result-message">
            {{ $t(FAIL_BODY, { v0: sitting.verdict.value.negatives, v1: sitting.verdict.value.limit }) }}
          </p>
          <ul class="void-breaches">
            <li v-for="event in voidedBreaches" :key="event.id">
              <span>{{ $t(event.label) }}</span>
              <span class="void-breaches__when">{{ breachTime(event.at) }}</span>
            </li>
          </ul>
          <div class="result-actions">
            <router-link v-if="!IS_DESKTOP" to="/leaderboard" class="btn-secondary">
              {{ $t('See my activity record') }}
            </router-link>
            <button v-if="lessonLink" class="btn-primary" @click="returnToLesson">
              {{ $t('Back to the lesson') }}
            </button>
            <button :class="lessonLink ? 'btn-secondary' : 'btn-primary'" @click="returnToCourse">
              {{ $t('Return to Course') }}
            </button>
          </div>
          <LessonTrail v-if="lessonLink" class="quiz-trail" here="quiz"
                       :course-id="trailCourseId" :lesson-id="trailLessonId"
                       :heading="$t('Keep going')" />
        </div>
      </div>

      <!-- Result Display (after submission) -->
      <div v-else-if="showResult" class="quiz-result">
        <div class="result-card" :class="resultClass">
          <div class="result-icon">
            <svg v-if="quizResult?.result_status === 'PASSED'" xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
              <polyline points="22 4 12 14.01 9 11.01"></polyline>
            </svg>
            <svg v-else xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="15" y1="9" x2="9" y2="15"></line>
              <line x1="9" y1="9" x2="15" y2="15"></line>
            </svg>
          </div>
          <h2 class="result-title">{{ quizResult?.result_status === 'PASSED' ? 'Quiz Passed!' : 'Quiz Failed' }}</h2>
          <div class="result-score">
            <div class="score-display">
              <span class="score-value">{{ formattedScore }}%</span>
              <span class="score-label">{{ $t('Your Score') }}</span>
            </div>
          </div>
          <p class="result-message">{{ quizResult?.result_message || '' }}</p>
          <!--
            BACK TO THE LESSON leads, because that is where the student was:
            a pass sends them on to the next lesson from there, a fail sends them
            back to re-read it before the retake. "Return to Course" was twenty
            lessons up the tree from either. The trail below adds the lesson's
            lab, its runbook and the next lesson, so the result card is a
            crossroads rather than a dead end.
          -->
          <div class="result-actions">
            <button v-if="lessonLink" class="btn-primary" @click="returnToLesson">
              {{ $t('Back to the lesson') }}
            </button>
            <button v-if="quizResult?.result_status === 'FAILED'" class="btn-secondary" @click="retakeQuiz">
              {{ $t('Retake Quiz') }}
            </button>
            <button :class="lessonLink ? 'btn-secondary' : 'btn-primary'" @click="returnToCourse">
              {{ $t('Return to Course') }}
            </button>
          </div>
          <LessonTrail v-if="lessonLink" class="quiz-trail" here="quiz"
                       :course-id="trailCourseId" :lesson-id="trailLessonId"
                       :heading="$t('Keep going')" />
        </div>
      </div>

      <!-- Quiz Instructions -->
      <div v-else-if="!quizStarted" class="quiz-instructions">
        <div class="instructions-card">
          <h2 class="instructions-title">{{ $t('Quiz Instructions') }}</h2>
          <div class="instructions-content">
            <p>{{ $td(quiz, 'description') }}</p>
            <div class="instructions-list">
              <div class="instruction-item">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
                <span>{{ $t('Time Limit: {v0} minutes', { v0: quiz.quiz_duration }) }}</span>
              </div>
              <div class="instruction-item">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
                <span>{{ $t('Total Questions: {v0}', { v0: quiz.questions?.length || 0 }) }}</span>
              </div>
              <div class="instruction-item">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                  <polyline points="22 4 12 14.01 9 11.01"></polyline>
                </svg>
                <span>{{ $t('Passing Score: 70%') }}</span>
              </div>
              <div class="instruction-item">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                </svg>
                <span>{{ $t('Flag questions to review later') }}</span>
              </div>
            </div>

            <!--
              THE RULES, on the screen that already existed for them.

              The exam needed a gate built because it had no start screen and
              its clock began on load; a quiz already asks the candidate to
              press Start, so the rules go where they will be read and the
              press is the acknowledgement. Same component, same catalogue,
              same limit - a quiz that tolerated more breaches than an exam
              would teach the wrong habit on the cheaper of the two.
            -->
            <IntegrityRules context="quiz" />
            <p v-if="sheetTitles.length" class="study-allowed">{{ $t('A cheat sheet is allowed in this paper: {v0}. Opening it is not a breach.', { v0: sheetTitles.join(', ') }) }}</p>
          </div>
          <div class="instructions-actions">
            <button class="btn-primary" @click="startQuiz">
              {{ $t('Start Quiz') }}
            </button>
            <button v-if="lessonLink" class="btn-secondary" @click="returnToLesson">
              {{ $t('Back to the lesson') }}
            </button>
            <button class="btn-secondary" @click="returnToCourse">
              {{ $t('Return to Course') }}
            </button>
          </div>
        </div>
      </div>

      <!-- Quiz Questions -->
      <div v-else class="quiz-questions">
        <div class="quiz-layout">
          <!-- Question Navigation Sidebar -->
          <div class="question-sidebar">
            <div class="timer-section">
              <div class="timer-display">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
                <span class="timer-text">{{ formatTime(remainingTime) }}</span>
              </div>
              <div class="timer-progress">
                <div class="progress-bar">
                  <div
                    class="progress-fill"
                    :style="{ width: `${(remainingTime / (quiz.quiz_duration * 60)) * 100}%` }"
                  ></div>
                </div>
              </div>
            </div>

            <!--
              Above the question grid, for the reason the exam's is first in its
              side panel: it is the only thing on the page that can end the
              sitting, and a count somebody has to hunt for only deters
              retrospectively.
            -->
            <IntegrityMeter
              context="quiz"
              :verdict="sitting.verdict.value"
              :events="sitting.log.value"
            />

            <div class="question-navigation">
              <h3 class="nav-title">{{ $t('Questions') }}</h3>
              <div class="question-grid">
                <button
                  v-for="(question, index) in quiz.questions"
                  :key="question.external_id"
                  class="question-nav-btn"
                  :class="{
                    'current': currentQuestionIndex === index,
                    'answered': userAnswers.has(question.external_id),
                    'flagged': flaggedQuestions.has(question.external_id)
                  }"
                  @click="goToQuestion(index)"
                >
                  {{ index + 1 }}
                  <span v-if="flaggedQuestions.has(question.external_id)" class="flag-indicator">
                    <svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path>
                      <line x1="4" y1="22" x2="4" y2="15"></line>
                    </svg>
                  </span>
                </button>
              </div>
            </div>

            <div class="flagged-questions">
              <h3 class="nav-title">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path>
                  <line x1="4" y1="22" x2="4" y2="15"></line>
                </svg>
                {{ $t('Flagged ({v0})', { v0: flaggedQuestions.size }) }}
              </h3>
              <div v-if="flaggedQuestions.size > 0" class="flagged-list">
                <button
                  v-for="(questionId, index) in Array.from(flaggedQuestions)"
                  :key="questionId"
                  class="flagged-btn"
                  @click="goToFlaggedQuestion(questionId)"
                >
                  Q{{ getQuestionNumber(questionId) + 1 }}
                </button>
              </div>
              <p v-else class="no-flagged">{{ $t('No flagged questions') }}</p>
            </div>

            <div class="sidebar-actions">
              <!-- `submitQuiz()`, CALLED rather than passed: it takes an
                   options object now, and `@click="submitQuiz"` would hand it
                   the MouseEvent as that argument. Harmless today, because
                   `event.voided` is undefined - and exactly the shape that
                   stops being harmless the moment a second option is added. -->
              <button
                class="btn-submit"
                :disabled="submitting"
                @click="submitQuiz()"
              >
                <span v-if="submitting" class="btn-loading"></span>
                <span v-else>{{ $t('Submit Quiz') }}</span>
              </button>
            </div>
          </div>

          <!-- Main Question Area -->
          <div class="question-main">
            <!-- Question Header -->
            <div class="question-header">
              <div class="question-counter">
                {{ $t('Question {v0} of {v1}', { v0: currentQuestionIndex + 1, v1: quiz.questions?.length || 0 }) }}
              </div>
              <div class="question-actions">
                <button
                  class="flag-btn"
                  :class="{ 'flagged': flaggedQuestions.has(currentQuestion.external_id) }"
                  @click="toggleFlag(currentQuestion.external_id)"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path>
                    <line x1="4" y1="22" x2="4" y2="15"></line>
                  </svg>
                  {{ flaggedQuestions.has(currentQuestion.external_id) ? 'Unflag' : 'Flag' }}
                </button>
              </div>
            </div>

            <!-- Question Text -->
            <div class="question-text">
              <h2>{{ $td(currentQuestion, 'text') }}</h2>
              <button v-if="permitted[currentQuestion.external_id]" type="button" class="study-allowed study-allowed--btn"
                      @click="studyHelp?.openSheet(permitted[currentQuestion.external_id])">{{ $t('A cheat sheet is allowed for this question. Open it') }}</button>
              <div class="question-score">
                <span class="score-badge">{{ $t('Score: {v0} points', { v0: currentQuestion.score }) }}</span>
              </div>
            </div>

            <!-- Answers -->
            <div class="answers-section">
              <div
                v-for="answer in currentQuestion.answers"
                :key="answer.external_id"
                class="answer-option"
                :class="{
                  'selected': selectedAnswer === answer.external_id,
                  'correct': showCorrectAnswers && answer.is_correct
                }"
                @click="selectAnswer(answer.external_id)"
              >
                <div class="answer-radio">
                  <div class="radio-circle" :class="{ 'checked': selectedAnswer === answer.external_id }"></div>
                </div>
                <div class="answer-content">
                  <p>{{ $td(answer, 'text') }}</p>
                  <span v-if="showCorrectAnswers && answer.is_correct" class="correct-indicator">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                      <polyline points="22 4 12 14.01 9 11.01"></polyline>
                    </svg>
                    {{ $t('Correct Answer') }}
                  </span>
                </div>
              </div>

              <div v-if="!currentQuestion.answers || currentQuestion.answers.length === 0" class="no-answers">
                <p>{{ $t('No answers available for this question.') }}</p>
              </div>
            </div>

            <!-- Navigation Buttons -->
            <div class="question-navigation-buttons">
              <button
                class="nav-btn prev-btn"
                :disabled="currentQuestionIndex === 0"
                @click="prevQuestion"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="15 18 9 12 15 6"></polyline>
                </svg>
                {{ $t('Previous') }}
              </button>

              <button
                class="nav-btn next-btn"
                @click="nextQuestion"
              >
                {{ currentQuestionIndex === (quiz.questions?.length || 0) - 1 ? 'Finish' : 'Next' }}
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="9 18 15 12 9 6"></polyline>
                </svg>
              </button>
            </div>

            <!-- Quiz Progress -->
            <div class="quiz-progress">
              <div class="progress-info">
                <span>{{ $t('Progress: {v0}/{v1}', { v0: currentQuestionIndex + 1, v1: quiz.questions?.length || 0 }) }}</span>
                <span>{{ Math.round(((currentQuestionIndex + 1) / (quiz.questions?.length || 1)) * 100) }}%</span>
              </div>
              <div class="progress-bar">
                <div
                  class="progress-fill"
                  :style="{ width: `${((currentQuestionIndex + 1) / (quiz.questions?.length || 1)) * 100}%` }"
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="error-container">
      <div class="error-icon">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
      </div>
      <h3 class="error-title">{{ $t('Unable to load quiz') }}</h3>
      <p class="error-message">{{ error }}</p>
      <button class="retry-btn" @click="loadQuiz">
        {{ $t('Try Again') }}
      </button>
      <button v-if="lessonLink" class="back-btn" @click="returnToLesson">
        {{ $t('Back to the lesson') }}
      </button>
      <button class="back-btn" @click="returnToCourse">
        {{ $t('Back to Course') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { IS_DESKTOP } from '@/utils/desktop';
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { quizService, type Quiz, type SubmitQuizResponse, type SubmitQuizRequest } from '@/services/quiz.service';
import { useAuthStore } from '@/store/auth';
import { serviceRegistry } from '@/services/config';
import IntegrityMeter from '@/components/practice/IntegrityMeter.vue';
import IntegrityRules from '@/components/practice/IntegrityRules.vue';
import { usePracticeSitting } from '@/composables/usePracticeSitting';
import { FAIL_BODY, FAIL_HEADLINE } from '@/utils/practiceIntegrity';
import LessonTrail from '@/components/LessonTrail.vue';
import TopicInterview from '@/components/topicinterview/TopicInterview.vue';
import StudyHelp from '@/components/study/StudyHelp.vue';
import type { StudyPage } from '@/utils/labDocs';
import '@/assets/css/study.css';
import { buildScope } from '@/utils/topicInterview';
import { coursePath, lessonPath } from '@/utils/learningTrail';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

// State
const quiz = ref<Quiz | null>(null);
const loading = ref(false);
const loadingMessage = ref('Loading quiz...');
const error = ref<string | null>(null);
const quizStarted = ref(false);
/** Which questions a sheet helps with, and the names of the sheets. */
const studyHelp = ref<InstanceType<typeof StudyHelp> | null>(null);
const permitted = ref<Record<string, string>>({});
const sheetTitles = ref<string[]>([]);
const studyQuestions = computed(() => (quiz.value?.questions || []).map(q => ({ id: String(q.external_id), text: String(q.text || '') })));
const studyPage = computed<StudyPage>(() => ({
  kind: 'quiz', title: quiz.value?.title || '', heading: quiz.value ? String(quiz.value.title || '') : '',
  text: [quiz.value?.description || '', ...studyQuestions.value.map(q => q.text)].join('\n'),
}));
const showResult = ref(false);
const submitting = ref(false);
const quizResult = ref<SubmitQuizResponse | null>(null);

// Quiz state
const currentQuestionIndex = ref(0);
const userAnswers = ref<Map<string, string>>(new Map());
const flaggedQuestions = ref<Set<string>>(new Set());
const showCorrectAnswers = ref(false);
const remainingTime = ref(0);
const timerInterval = ref<NodeJS.Timeout | null>(null);

// Replica pinning
const quizReplicaBaseUrl = ref<string | null>(null);

/* ------------------------------------------------------------------ *
 * The practice ledger
 * ------------------------------------------------------------------ */

const showVoid = ref(false);

/**
 * What "Interview on this topic" may ask about: the quiz's own questions and
 * their correct answers (so the report's model answers are right). Sent to app
 * 27 only, and only when the quiz is not being sat - see the template.
 */
const interviewScope = computed(() => {
  const q = quiz.value;
  const rows = (q?.questions || []).map((question, i) => {
    // The key only once the quiz is submitted: before it, an interview whose
    // report is built from the key would hand over the paper.
    const right = showResult.value
      ? (question.answers || []).filter(a => a.is_correct).map(a => a.text).join(" / ") : "";
    return `Q${i + 1}. ${question.text}${right ? `\nCorrect: ${right}` : ''}`;
  });
  return buildScope({
    kind: 'quiz',
    title: q?.title || '',
    refId: q?.external_id || '',
    url: route.fullPath,
    size: rows.length,
    parts: [q?.description, rows.join('\n')],
  });
});

/**
 * This sitting.
 *
 * `onVoided` submits, and the composable settles the ledger against app 20
 * before calling back - the service scores the paper from what has actually
 * landed, so submitting first would race the flush and a quiz could be scored
 * on four breaches and pass.
 */
const sitting = usePracticeSitting({
  context: 'quiz',
  onVoided: async () => {
    showVoid.value = true;
    quizStarted.value = false;
    if (timerInterval.value) {
      clearInterval(timerInterval.value);
      timerInterval.value = null;
    }
    await submitQuiz({ voided: true });
  },
});

/** The breaches that ended it, for the reprimand's own list. */
const voidedBreaches = computed(() =>
  sitting.log.value.filter(row => row.severity === 'negative'));

/** A wall clock reading, through `Intl` so an Arabic reader gets their own. */
function breachTime(at: number): string {
  return Number.isFinite(at) && at > 0
    ? new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : '';
}

// Cache keys
const getQuizCacheKey = (quizId: string) => `quiz_${quizId}`;

/** Round a number to 1 decimal place (e.g. 85.7364 -> 85.7) */
const round1 = (n: number): number => {
  if (!isFinite(n)) return 0;
  return Math.round(n * 10) / 10;
};

// Computed
const currentQuestion = computed(() => {
  if (!quiz.value?.questions || quiz.value.questions.length === 0) return null;
  return quiz.value.questions[currentQuestionIndex.value];
});

const selectedAnswer = computed(() => {
  if (!currentQuestion.value) return null;
  return userAnswers.value.get(currentQuestion.value.external_id) || null;
});

const resultClass = computed(() => {
  if (!quizResult.value) return '';
  return quizResult.value.result_status === 'PASSED' ? 'passed' : 'failed';
});

/*
  WHICH LESSON AND COURSE this quiz belongs to. The query is what the lesson and
  course pages send; the quiz record carries both as well, so a quiz opened from
  a bookmark, a notification or "My Results" with no query still knows its way
  back - the query only wins because it is there before the quiz has loaded.
*/
const trailCourseId = computed(() =>
  String(route.query.courseId || quiz.value?.course_id || '').trim());
const trailLessonId = computed(() =>
  String(route.query.lessonId || quiz.value?.lesson_id || '').trim());

const lessonLink = computed(() =>
  trailCourseId.value && trailLessonId.value
    ? lessonPath(trailCourseId.value, trailLessonId.value) : null);

const backToCourseLink = computed(() => {
  const courseId = trailCourseId.value;
  return courseId ? coursePath(courseId) : '/courses';
});

/** Display-only formatted score (always 1 decimal place, e.g. 85.7) */
const formattedScore = computed(() => {
  const raw = quizResult.value?.score;
  if (raw === undefined || raw === null || isNaN(Number(raw))) return '0.0';
  return round1(Number(raw)).toFixed(1);
});

// --- Ultimate Optimized loadQuiz ---
const loadQuiz = async () => {
  const quizId = route.query.quizId as string;
  const lessonId = route.query.lessonId as string;

  if (!quizId && !lessonId) {
    error.value = 'No quiz or lesson ID provided';
    return;
  }

  loading.value = true;
  loadingMessage.value = 'Loading quiz...';
  error.value = null;

  try {
    if (!authStore.user?.id || !authStore.user?.username) {
      error.value = 'You must be logged in to take a quiz';
      return;
    }

    // 1. Try router state (fastest)
    const state = history.state as { quiz?: Quiz } | null;
    if (state?.quiz) {
      if ((quizId && state.quiz.external_id === quizId) ||
          (lessonId && state.quiz.lesson_id === lessonId)) {
        quiz.value = state.quiz;
        // Check if already taken
        const existingResult = await quizService.getUserQuizResult(
          authStore.user.id,
          quiz.value.external_id,
          quizReplicaBaseUrl.value || undefined
        );
        if (existingResult) {
          showResult.value = true;
          quizResult.value = {
            external_id: existingResult.external_id,
            user_id: existingResult.user_id,
            username: existingResult.username,
            quiz: existingResult.quiz,
            score: round1(existingResult.score),
            date_taken: existingResult.date_taken || new Date().toISOString(),
            result_message: existingResult.result_message || '',
            result_status: existingResult.result_status
          };
        } else {
          remainingTime.value = quiz.value.quiz_duration * 60;
        }
        return;
      }
    }

    // 2. Try sessionStorage (for this session)
    if (quizId) {
      const cached = sessionStorage.getItem(getQuizCacheKey(quizId));
      if (cached) {
        try {
          const parsed = JSON.parse(cached) as Quiz;
          if (parsed.questions && parsed.questions.length > 0) {
            quiz.value = parsed;
            const existingResult = await quizService.getUserQuizResult(
              authStore.user.id,
              quiz.value.external_id,
              quizReplicaBaseUrl.value || undefined
            );
            if (existingResult) {
              showResult.value = true;
              quizResult.value = {
                external_id: existingResult.external_id,
                user_id: existingResult.user_id,
                username: existingResult.username,
                quiz: existingResult.quiz,
                score: round1(existingResult.score),
                date_taken: existingResult.date_taken || new Date().toISOString(),
                result_message: existingResult.result_message || '',
                result_status: existingResult.result_status
              };
            } else {
              remainingTime.value = quiz.value.quiz_duration * 60;
            }
            return;
          }
        } catch (e) {
          // Invalid cache, ignore
        }
      }
    }

    // 3. Fetch from API (parallel quiz + result)
    const replica = await quizService.getRandomQuizReplica();
    if (!replica) throw new Error('No exam service replicas available');
    quizReplicaBaseUrl.value = replica;

    let quizPromise: Promise<Quiz | null>;
    if (quizId) {
      quizPromise = quizService.getQuiz(quizId, quizReplicaBaseUrl.value);
    } else {
      quizPromise = quizService.getQuizByLessonId(lessonId, quizReplicaBaseUrl.value);
    }

    const resultsPromise = quizService.getUserQuizResult(authStore.user.id, quizId || '', quizReplicaBaseUrl.value);

    const [fetchedQuiz, existingResult] = await Promise.all([quizPromise, resultsPromise]);

    if (!fetchedQuiz) {
      error.value = 'Quiz not found for this lesson';
      return;
    }

    quiz.value = fetchedQuiz;

    // Cache in sessionStorage
    if (quizId) {
      try {
        sessionStorage.setItem(getQuizCacheKey(quizId), JSON.stringify(fetchedQuiz));
      } catch (e) {
        // Ignore
      }
    }

    if (existingResult) {
      showResult.value = true;
      quizResult.value = {
        external_id: existingResult.external_id,
        user_id: existingResult.user_id,
        username: existingResult.username,
        quiz: existingResult.quiz,
        score: round1(existingResult.score),
        date_taken: existingResult.date_taken || new Date().toISOString(),
        result_message: existingResult.result_message || '',
        result_status: existingResult.result_status
      };
    } else {
      remainingTime.value = fetchedQuiz.quiz_duration * 60;
    }

  } catch (err: any) {
    error.value = err.message || 'Failed to load quiz. Please try again.';
  } finally {
    loading.value = false;
  }
};

const startQuiz = () => {
  quizStarted.value = true;
  /*
    The ledger opens BEFORE the first question is on screen, and the press of
    Start is the acknowledgement - the rules were on the screen it was pressed
    from. Recorded in that order so a sitting that ends badly can be shown to
    have begun with them in front of the candidate.
  */
  sitting.begin(
    { id: quiz.value?.external_id || '', name: quiz.value?.title || '' },
    { userId: authStore.user?.id || '', username: authStore.user?.username || '' },
  );
  sitting.note('assessment.rules_acknowledged');
  sitting.note('assessment.started');
  startTimer();
};

const startTimer = () => {
  if (timerInterval.value) clearInterval(timerInterval.value);
  timerInterval.value = setInterval(() => {
    if (remainingTime.value <= 0) {
      clearInterval(timerInterval.value!);
      submitQuiz();
      return;
    }
    remainingTime.value--;
  }, 1000);
};

const formatTime = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
};

const goToQuestion = (index: number) => {
  if (quiz.value?.questions && index >= 0 && index < quiz.value.questions.length) {
    currentQuestionIndex.value = index;
  }
};

const goToFlaggedQuestion = (questionId: string) => {
  if (!quiz.value?.questions) return;
  const index = quiz.value.questions.findIndex(q => q.external_id === questionId);
  if (index !== -1) currentQuestionIndex.value = index;
};

const getQuestionNumber = (questionId: string): number => {
  if (!quiz.value?.questions) return 0;
  return quiz.value.questions.findIndex(q => q.external_id === questionId);
};

const selectAnswer = (answerId: string) => {
  if (!currentQuestion.value) return;
  userAnswers.value.set(currentQuestion.value.external_id, answerId);
};

const toggleFlag = (questionId: string) => {
  if (flaggedQuestions.value.has(questionId)) {
    flaggedQuestions.value.delete(questionId);
  } else {
    flaggedQuestions.value.add(questionId);
  }
};

const prevQuestion = () => {
  if (currentQuestionIndex.value > 0) currentQuestionIndex.value--;
};

const nextQuestion = () => {
  if (!quiz.value?.questions) return;
  if (currentQuestionIndex.value < quiz.value.questions.length - 1) {
    currentQuestionIndex.value++;
  } else {
    if (confirm('This is the last question. Do you want to submit the quiz?')) {
      submitQuiz();
    }
  }
};

const submitQuiz = async (opts: { voided?: boolean } = {}) => {
  if (!quiz.value || !authStore.user?.id || !authStore.user?.username) {
    error.value = 'Unable to submit quiz. Please try again.';
    return;
  }

  /*
    NO CONFIRMATION on a voided sitting.

    The candidate is not choosing to submit - the fifth breach did - and asking
    them to confirm would let them decline, which would leave the quiz open
    with a ledger that already says it is over. A dialog they cannot
    meaningfully answer is also the wrong way to deliver a reprimand.
  */
  if (!opts.voided
      && !confirm('Are you sure you want to submit your quiz? You cannot change answers after submission.')) {
    return;
  }

  /*
    The ledger is closed BEFORE the submission, and that ordering is the whole
    enforcement: app 20 recomputes the verdict from the events that have
    reached the store. A voided sitting has already been settled by
    `endSitting`, which is why that path skips it.
  */
  if (!opts.voided) {
    const answered = quiz.value.questions?.length
      ? userAnswers.value.size === quiz.value.questions.length : false;
    await sitting.finish({ allAnswered: answered });
  }

  submitting.value = true;

  try {
    if (timerInterval.value) {
      clearInterval(timerInterval.value);
      timerInterval.value = null;
    }

    const scoreData = quizService.calculateQuizResult(quiz.value, userAnswers.value);
    const submission: SubmitQuizRequest = quizService.createUserQuizResult(
      authStore.user.id,
      authStore.user.username,
      quiz.value.external_id,
      scoreData,
      userAnswers.value,
      // Which sitting to count. The only integrity field a client may set -
      // app 20 does the counting and writes the zero itself.
      sitting.sessionId.value,
    );

    const response = await quizService.submitQuiz(submission, quizReplicaBaseUrl.value || undefined);

    // Ensure score is exactly 1 decimal place
    if (response && typeof response.score === 'number') {
      response.score = round1(response.score);
    }

    quizResult.value = response;
    /*
      A voided sitting does NOT get the result card or the answer key.

      `showVoid` already owns the screen (see the template), and showing the
      correct answers to somebody whose quiz was just voided for copying hands
      them the answer key on the way out.
    */
    showResult.value = !opts.voided;
    showCorrectAnswers.value = !opts.voided;
    quizStarted.value = false;

    // Clear cache for this quiz (so retake fetches fresh)
    const quizId = quiz.value.external_id;
    sessionStorage.removeItem(getQuizCacheKey(quizId));
  } catch (err: any) {
    error.value = 'Failed to submit quiz. Please try again.';
    alert('Failed to submit quiz. Please check console for details.');
  } finally {
    submitting.value = false;
  }
};

const returnToCourse = () => {
  const courseId = trailCourseId.value;
  router.push(courseId ? coursePath(courseId) : '/courses');
};

const returnToLesson = () => {
  if (lessonLink.value) router.push(lessonLink.value);
  else returnToCourse();
};

const retakeQuiz = () => {
  quizStarted.value = false;
  showResult.value = false;
  /*
    A retake starts a NEW sitting, and `showVoid` has to be cleared or the
    reprimand would sit over it.

    The old sitting's ledger stays exactly where it is: it is a record of what
    happened, and `usePracticeSitting.begin` mints a fresh session id, so the
    new attempt starts on zero breaches. Carrying them over would mean one bad
    afternoon voided every retake for ever.
  */
  showVoid.value = false;
  showCorrectAnswers.value = false;
  userAnswers.value.clear();
  flaggedQuestions.value.clear();
  currentQuestionIndex.value = 0;
  if (quiz.value) {
    remainingTime.value = quiz.value.quiz_duration * 60;
  }
};

onMounted(() => {
  loadQuiz();
});

onUnmounted(() => {
  if (timerInterval.value) clearInterval(timerInterval.value);
});
</script>

<style scoped src="@/assets/css/take-quiz.css"></style>
