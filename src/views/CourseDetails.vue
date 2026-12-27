<template>
  <div class="course-details-page">
    <div v-if="loading" class="loading-container">
      <div class="loading-spinner"></div>
      <p class="loading-text">{{ $t('Loading course details...') }}</p>
    </div>

    <div v-else-if="error" class="error-container">
      <div class="error-icon">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
      </div>
      <h3 class="error-title">{{ $t('Unable to load course') }}</h3>
      <p class="error-message">{{ error }}</p>
      <button class="retry-btn" @click="fetchCourseData">{{ $t('Try Again') }}</button>
      <router-link to="/courses" class="back-btn" style="margin-top: 0.75rem;">{{ $t('Back to Courses') }}</router-link>
    </div>

    <div v-else-if="course" class="course-content-wrapper">
      <div class="breadcrumb">
        <router-link to="/courses" class="breadcrumb-link">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          {{ $t('Courses') }}
        </router-link>
        <span class="breadcrumb-separator">/</span>
        <span class="breadcrumb-current">{{ $td(course) }}</span>
      </div>

      <div class="course-content">
        <div class="course-hero">
          <div class="course-image-container">
            <Planet
              :imageUrl="course.image_url"
              :courseName="$td(course)"
              :width="planetSize"
              :height="planetSize"
            />
            <div class="image-overlay"></div>
          </div>

          <div class="course-info">
            <div class="course-meta">
              <span class="course-badge">{{ $t('Course') }}</span>
              <span class="course-date">{{ $t('Added {v0}', { v0: formatDate(course.date_added) }) }}</span>
            </div>

            <h1 class="course-title">{{ $td(course) }}</h1>

            <div class="course-stats">
              <div class="stat-item">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
                <div class="stat-content">
                  <span class="stat-number">{{ lessons.length }}</span>
                  <span class="stat-label">{{ $t('Lessons') }}</span>
                </div>
              </div>

              <div class="stat-item">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <div class="stat-content">
                  <span class="stat-number">{{ comments.length }}</span>
                  <span class="stat-label">{{ $t('Comments') }}</span>
                </div>
              </div>
            </div>

            <div v-if="canShowRegistration && !regCheckLoading" class="course-registration-actions">
              <button
                v-if="!isUserRegistered"
                class="register-action-btn register-action-btn--enroll"
                :disabled="registrationLoading"
                @click="handleRegister"
              >
                <span v-if="registrationLoading" class="btn-spinner-lg"></span>
                <svg v-else xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="8.5" cy="7" r="4"></circle>
                  <line x1="20" y1="8" x2="20" y2="14"></line>
                  <line x1="23" y1="11" x2="17" y2="11"></line>
                </svg>
                <span>{{ registrationLoading ? 'Enrolling...' : 'Enroll in Course' }}</span>
              </button>
              <button
                v-else
                class="register-action-btn register-action-btn--enrolled"
                :disabled="registrationLoading"
                @click="handleUnregister"
              >
                <span v-if="registrationLoading" class="btn-spinner-lg"></span>
                <svg v-else xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 6 9 17l-5-5"></path>
                </svg>
                <span>{{ registrationLoading ? 'Working...' : 'Enrolled — Click to Unenroll' }}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="main-content">
          <div class="mobile-tabs">
            <button
              v-for="tab in tabs"
              :key="tab.id"
              class="mobile-tab"
              :class="{ active: activeTab === tab.id }"
              @click="activeTab = tab.id"
            >
              <span class="tab-icon">{{ tab.icon }}</span>
              <span class="tab-label">{{ tab.label }}</span>
            </button>
          </div>

          <div class="content-grid">
            <div class="left-column">
              <section class="section lessons-section" :class="{ active: activeTab === 'lessons' }">
                <div class="section-header">
                  <h2 class="section-title">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M12 20h9"></path>
                      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                    </svg>
                    {{ $t('Lessons') }}
                  </h2>
                  <span class="section-count">{{ lessons.length }}</span>
                </div>

                <!-- The course's own exams, by title. No questions travel here (see app 20's /assessment-titles/). -->
                <div v-if="courseExams.length" class="course-exams">
                  <span class="course-exams__label">{{ $t('Final exams') }}</span>
                  <router-link v-for="exam in courseExams" :key="exam.external_id" class="course-exams__link"
                               :to="{ path: '/exams', query: { q: exam.title } }">{{ $td(exam) }}</router-link>
                </div>
                <div class="lessons-list">
                  <div v-if="lessons.length === 0" class="empty-lessons">
                    <p>{{ $t('No lessons available for this course yet.') }}</p>
                  </div>

                  <div
                    v-for="lesson in lessons"
                    :key="lesson.external_lesson_id"
                    class="lesson-card"
                  >
                    <div class="lesson-info">
                      <div class="lesson-header">
                        <!--
                          THE TITLE IS THE WAY IN. A lesson has had a page of its
                          own since 2026-08-27 -- its write-up, its media, its
                          runbook, its homework and its own discussion -- and the
                          title is where a reader clicks to open a thing they are
                          looking at the name of.

                          A <router-link> with no target="_blank": an internal
                          destination stays in the tab, the same rule linkify.ts
                          follows. It is NOT gated on enrolment or on a
                          subscription, because `/course/:courseId/lesson/:id`
                          carries `requiresAuth: false` exactly as this page
                          does -- a catalogue whose contents cannot be opened is
                          an advertisement with dead links in it.
                        -->
                        <h3 class="lesson-title">
                          <router-link
                            v-if="mayUse('lessons')"
                            :to="`/course/${route.params.id}/lesson/${lesson.external_lesson_id}`"
                            class="lesson-title-link"
                          >{{ $td(lesson) }}</router-link>
                          <span v-else :title="$t('Not available to you')">🔒 {{ $td(lesson) }}</span>
                        </h3>
                        <div class="lesson-badges">
                          <template v-if="lesson.hasQuiz && isUserRegistered && mayUse('quizzes')">
                          <div v-for="(quiz, at) in lesson.quizzes" :key="quiz.external_id" class="lesson-badge quiz-badge" :title="quiz.title" @click="navigateToQuiz(lesson, quiz)">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
                              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
                              <path d="M4 22h16"></path>
                              <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path>
                              <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path>
                              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
                            </svg>
                            <span>{{ (lesson.quizzes || []).length > 1 ? $t('Quiz {v0}', { v0: at + 1 }) : $t('Take Quiz') }}</span>
                          </div>
                          </template>

                          <div v-if="lesson.hasHomework" class="lesson-badge homework-badge" @click="navigateToHomework(lesson)">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                              <polyline points="14 2 14 8 20 8"></polyline>
                              <line x1="16" y1="13" x2="8" y2="13"></line>
                              <line x1="16" y1="17" x2="8" y2="17"></line>
                              <polyline points="10 9 9 9 8 9"></polyline>
                            </svg>
                            <span>{{ $t('Homework ({v0})', { v0: lesson.homeworkCount }) }}</span>
                          </div>
                        </div>
                      </div>

                      <p class="lesson-date">{{ $t('Added {v0}', { v0: formatDate(lesson.date_added) }) }}</p>

                      <div class="lesson-links">
                        <!--
                          The lesson's own page leads the row, ahead of the
                          runbook it used to lead with. That is a reordering
                          rather than an addition: everything else in this row is
                          ALSO on the lesson page, so it is the one destination
                          that cannot be reached from any of the others, and it is
                          where the write-up and the discussion are.
                        -->
                        <router-link
                          v-if="mayUse('lessons')"
                          :to="`/course/${route.params.id}/lesson/${lesson.external_lesson_id}`"
                          class="lesson-link lesson-link--page"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                            <line x1="9" y1="11" x2="16" y2="11"></line>
                          </svg>
                          {{ $t('Open Lesson') }}
                        </router-link>

                        <!--
                          The lab (app 11) this lesson practises, when an
                          operator has linked one.

                          SECOND IN THE ROW, ahead of the runbook, the reading
                          material and the source code: those three are things to
                          READ about the lesson and this is the one thing that is
                          doing it. It is also the only destination here that
                          keeps per-student state, so a returning reader is
                          picking up where they left off rather than starting
                          again.

                          NO EXTRA REQUEST. `lab_id` and `lab_title` are cached
                          on the lesson record by app 19 precisely so a page with
                          twenty rows does not make twenty cross-service lookups
                          against a replica whose first answer of the day is ~20
                          seconds. The title may be a rename behind app 11's own;
                          that is the trade, and the lab page shows the live one.

                          ONLY FOR SOMEBODY WHO CAN OPEN ONE, exactly as with the
                          runbook: `/lab/:labId` carries
                          `requiredFeatures: ['lab_feature']`, so without it the
                          guard bounces the click and a button that goes nowhere
                          reads as broken rather than as locked. The sidebar hides
                          its Labs entry on the same flag.
                        -->
                        <router-link
                          v-if="lesson.lab_id && authStore.hasLabAccess && mayUse('labs')"
                          :to="labPath(lesson.lab_id, course?.external_course_id || String(route.params.id || ''), lesson.external_lesson_id)"
                          class="lesson-link lesson-link--lab"
                          :title="lesson.lab_title || lesson.lab_id"
                        >
                          <FlaskConical :size="16" />
                          {{ $t('Practise in the lab') }}
                        </router-link>

                        <!--
                          The lesson's runbook, when one has been written for it.

                          A router-link rather than an <a href>, and no
                          target="_blank": this is a page inside the app, and the
                          same rule linkify.ts follows — an internal destination
                          stays in the tab, an external one does not.

                          It comes second, after the lesson's own page: a
                          runbook is the step-by-step version of the lesson, so
                          it is what somebody working through the material wants
                          before the reading material or the source code, and
                          those two are references beside it.
                        -->
                        <router-link
                          v-if="lesson.runbook && mayUse('runbooks')"
                          :to="`/runbooks/${lesson.runbook.id}`"
                          class="lesson-link lesson-link--runbook"
                          :title="lesson.runbook.title"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
                            <line x1="9" y1="7" x2="16" y2="7"></line>
                            <line x1="9" y1="11" x2="16" y2="11"></line>
                          </svg>
                          {{ $t('Runbook') }}
                        </router-link>

                        <a v-if="lesson.reading_url" :href="lesson.reading_url" target="_blank" rel="noopener" class="lesson-link">
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                            <polyline points="15 3 21 3 21 9"></polyline>
                            <line x1="10" y1="14" x2="21" y2="3"></line>
                          </svg>
                          {{ $t('Reading Material') }}
                        </a>

                        <a v-if="lesson.source_code_url" :href="lesson.source_code_url" target="_blank" rel="noopener" class="lesson-link">
                          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="16 18 22 12 16 6"></polyline>
                            <polyline points="8 6 2 12 8 18"></polyline>
                          </svg>
                          {{ $t('Source Code') }}
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section class="section comments-section" :class="{ active: activeTab === 'comments' }">
                <div class="section-header">
                  <h2 class="section-title">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                    </svg>
                    {{ $t('Comments') }}
                  </h2>
                  <span class="section-count">{{ comments.length }}</span>
                </div>

                <div class="add-comment-form">
                  <div class="form-header">
                    <h3 class="form-title">{{ $t('Add a Comment') }}</h3>
                    <p class="form-subtitle" v-if="!authStore.user">
                      {{ $t('Please') }} <router-link :to="loginLink">{{ $t('login') }}</router-link> {{ $t('to comment') }}
                    </p>
                  </div>
                  <form v-if="authStore.user" @submit.prevent="submitComment">
                    <div class="form-group">
                      <div class="mention-input-container">
                        <textarea
                          v-model="newComment"
                          ref="commentTextarea"
                          placeholder="Share your thoughts about this course... Use @ to mention users"
                          class="comment-input"
                          rows="4"
                          :disabled="submittingComment"
                          required
                          @input="handleMentionInput"
                          @keydown="handleMentionKeydown"
                        ></textarea>

                        <div
                          v-if="showMentionDropdown && filteredUsernames.length > 0"
                          class="mention-dropdown"
                          :style="{ top: mentionDropdownTop + 'px', left: mentionDropdownLeft + 'px' }"
                        >
                          <div
                            v-for="(username, index) in filteredUsernames"
                            :key="username"
                            class="mention-option"
                            :class="{ selected: selectedMentionIndex === index }"
                            @click="selectMention(username)"
                            @mouseenter="selectedMentionIndex = index"
                          >
                            <div class="mention-avatar" :style="paint(getUserColor(username))">
                              {{ getUserInitials(username) }}
                            </div>
                            <span class="mention-username">{{ username }}</span>
                          </div>
                        </div>
                      </div>

                      <div v-if="commentError" class="error-message" style="margin-top: 0.5rem;">
                        {{ commentError }}
                      </div>
                    </div>
                    <div class="form-actions">
                      <button type="submit" class="submit-btn" :disabled="!newComment.trim() || submittingComment">
                        <span v-if="submittingComment" class="btn-loading"></span>
                        <span v-else>{{ $t('Post Comment') }}</span>
                      </button>
                    </div>
                  </form>
                </div>

                <div class="comments-list">
                  <div v-if="comments.length === 0" class="empty-comments">
                    <p>{{ $t('No comments yet. Be the first to share your thoughts!') }}</p>
                  </div>

                  <div v-for="comment in comments" :key="comment.external_comment_id" class="comment-card">
                    <div class="comment-header">
                      <div class="user-info">
                        <div class="user-avatar-container">
                          <img
                            v-if="comment.user_profile?.image_url && isImageUrlValid(comment.user_profile.image_url)"
                            :src="getSecureMediaUrl(comment.user_profile.image_url)"
                            :alt="comment.user_profile.username || 'User'"
                            class="user-avatar-image"
                            @error="handleAvatarError(comment.user_id)"
                          />
                          <div
                            v-else
                            class="user-avatar-generated"
                            :style="paint(getUserColor(comment.user_profile?.username || comment.user_id))"
                          >
                            {{ getUserInitials(comment.user_profile?.username || comment.user_id) }}
                          </div>
                        </div>

                        <div class="user-details">
                          <div class="user-name-row">
                            <span class="user-name">{{ comment.user_profile?.username || getUserDisplayName(comment.user_id) }}</span>
                            <span v-if="comment.user_profile?.first_name || comment.user_profile?.last_name" class="user-full-name">
                              ({{ comment.user_profile?.first_name || '' }} {{ comment.user_profile?.last_name || '' }})
                            </span>
                          </div>
                          <span class="comment-date">{{ formatDate(comment.date_added) }}</span>
                        </div>
                      </div>

                      <div v-if="comment.user_id === authStore.user?.id || comment.user_id === authStore.user?.username" class="comment-actions">
                        <button
                          class="action-btn delete-btn"
                          @click="deleteComment(comment.external_comment_id)"
                          :disabled="deletingCommentId === comment.external_comment_id"
                          :aria-label="$t('Delete comment')"
                        >
                          <span v-if="deletingCommentId === comment.external_comment_id" class="btn-loading"></span>
                          <svg v-else xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                          </svg>
                        </button>
                      </div>
                    </div>

                    <div class="comment-content">
                      <!--
                        Was `v-html="parseMentions(comment.content)"`, where
                        parseMentions ran a bare `.replace(/@(\w+)/…)` over the
                        raw comment and handed the result straight to v-html —
                        so a comment containing `<img src=x onerror=…>`
                        executed. RichText escapes first and only then inserts
                        the anchors it built itself; see src/utils/linkify.ts.
                        It also makes a URL in a comment clickable, which is
                        what it looks like it is doing.
                      -->
                      <!--
                        Mentions stay styled-but-unlinked, as they were. There
                        is no `/profile/:username` route — `/profile` is your
                        own — so linking one would send a reader to a dead
                        path. Give RichText a `mention-href` on the day that
                        route exists.
                      -->
                      <RichText :text="comment.content" />
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <div class="right-column">
              <section class="section description-section">
                <div class="section-header">
                  <h2 class="section-title">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
                    </svg>
                    {{ $t('About') }}
                  </h2>
                </div>

                <div class="description-content">
                  <p>{{ $td(course, 'description') || $t('No description available.') }}</p>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, nextTick, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { FlaskConical } from 'lucide-vue-next';
import { courseService, type Course, type Lesson, type Comment, type Homework, type CourseRegistration } from '@/services/course.service';
import { quizService, type Quiz } from '@/services/quiz.service';
import { apiService } from '@/services/api';
import { courseAccessService } from '@/services/courseAccess.service';
import { canUse, OPEN_ACCESS, type CourseAccess, type CourseComponent } from '@/utils/courseAccess';
import { runbookService, type Runbook } from '@/services/runbook.service';
import { userService, type UserProfile } from '@/services/user.service';
import { notificationService } from '@/services/notification.service';
import { useAuthStore } from '@/store/auth';
import { serviceRegistry } from '@/services/config';
import Planet from '@/components/Planet.vue';
import RichText from '@/components/RichText.vue';
import { paint } from '@/theme/contrast';
import { getSecureMediaUrl } from '@/utils/mediaUtils';
import { browserStore, labPath, rememberOrigins } from '@/utils/learningTrail';

const DEBUG = true;
const log = (...a: any[]) => { if (DEBUG) console.log('[CourseDetails]', ...a); };

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

// Per-course permissions (selfstudyadmin -> Courses -> Permissions). Hidden
// links only - the route guard is what actually closes each page.
const courseAccess = ref<CourseAccess>(OPEN_ACCESS);
function mayUse(component: CourseComponent): boolean {
  return authStore.isAdmin || canUse(courseAccess.value, route.params.id, component);
}
courseAccessService.get(authStore.user?.id).then((a) => { courseAccess.value = a; });

const course = ref<Course | null>(null);
const lessons = ref<(Lesson & {
  hasQuiz: boolean;
  quizzes?: Quiz[];
  hasHomework: boolean;
  homeworkCount: number;
  runbook?: Runbook;
})[]>([]);
const comments = ref<(Comment & { user_profile?: UserProfile })[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const activeTab = ref('lessons');
const newComment = ref('');
const submittingComment = ref(false);
const commentError = ref<string | null>(null);
const deletingCommentId = ref<string | null>(null);

const isUserRegistered = ref(false);
const userRegistration = ref<CourseRegistration | null>(null);
const registrationLoading = ref(false);
const regCheckLoading = ref(false);

const windowWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1200);
const planetSize = computed(() => {
  const w = windowWidth.value;
  if (w < 360) return 220;
  if (w < 480) return 260;
  if (w < 768) return 320;
  if (w < 1024) return 380;
  if (w < 1440) return 440;
  return 500;
});
const handleResize = () => { windowWidth.value = window.innerWidth; };

const courseReplicaBaseUrl = ref<string | null>(null);
const quizReplicaBaseUrl = ref<string | null>(null);
const courseExams = ref<{ external_id: string; title: string; course_id?: string }[]>([]);

const allUsernames = ref<string[]>([]);
const filteredUsernames = ref<string[]>([]);
const showMentionDropdown = ref(false);
const selectedMentionIndex = ref(0);
const mentionDropdownTop = ref(0);
const mentionDropdownLeft = ref(0);
const mentionSearch = ref('');
const commentTextarea = ref<HTMLTextAreaElement | null>(null);
const userProfileCache = new Map<string, UserProfile>();

const tabs = computed(() => [
  { id: 'lessons', label: 'Lessons', icon: '📚' },
  { id: 'comments', label: 'Comments', icon: '💬' },
]);

const canShowRegistration = computed(() =>
  authStore.isAuthenticated && authStore.hasActiveSubscription
);

const loginLink = computed(() => ({
  path: '/login',
  query: { redirect: route.fullPath, message: 'You need to login first to add a comment.' }
}));

const buildUserIdCandidates = (): string[] => {
  const u = authStore.user;
  if (!u) return [];
  const list: string[] = [];
  if (u.id) list.push(String(u.id));
  if (u.username) { list.push(String(u.username)); list.push(String(u.username).toLowerCase()); }
  return [...new Set(list)];
};

const loadUserRegistrationStatus = async () => {
  if (!course.value || !authStore.user) {
    isUserRegistered.value = false; userRegistration.value = null; return;
  }
  const ids = buildUserIdCandidates();
  if (ids.length === 0) { isUserRegistered.value = false; userRegistration.value = null; return; }
  regCheckLoading.value = true;
  try {
    const reg = await courseService.getUserRegistrationForCourse(
      ids, course.value.external_course_id, courseReplicaBaseUrl.value || undefined
    );
    userRegistration.value = reg;
    isUserRegistered.value = !!reg;
    log('isUserRegistered =', isUserRegistered.value, 'reg =', reg);
  } catch (err) {
    console.warn('[CourseDetails] Failed to load registration status:', err);
    isUserRegistered.value = false; userRegistration.value = null;
  } finally {
    regCheckLoading.value = false;
  }
};

const handleRegister = async () => {
  if (!authStore.user || !course.value || registrationLoading.value) return;
  registrationLoading.value = true;
  try {
    const userId = String(authStore.user.id || authStore.user.username);
    const reg = await courseService.registerUserForCourse(
      userId, course.value.external_course_id, courseReplicaBaseUrl.value || undefined
    );
    userRegistration.value = reg;
    isUserRegistered.value = true;
  } catch (err: any) {
    const msg = (err?.message || '').toLowerCase();
    if (err?.status === 400 && msg.includes('already registered')) {
      await loadUserRegistrationStatus();
    } else {
      console.error('Enroll failed:', err);
      alert(err?.message || 'Failed to enroll. Please try again.');
    }
  } finally {
    registrationLoading.value = false;
  }
};

const handleUnregister = async () => {
  if (!authStore.user || !course.value || registrationLoading.value) return;
  if (!confirm(`Unenroll from "${course.value.title}"?`)) return;
  registrationLoading.value = true;
  try {
    if (userRegistration.value?.external_id) {
      await courseService.unregisterUserFromCourse(userRegistration.value.external_id, courseReplicaBaseUrl.value || undefined);
    } else {
      await courseService.unregisterUserFromCourseByCourse(
        buildUserIdCandidates(), course.value.external_course_id, courseReplicaBaseUrl.value || undefined
      );
    }
    userRegistration.value = null;
    isUserRegistered.value = false;
  } catch (err: any) {
    console.error('Unenroll failed:', err);
    alert(err?.message || 'Failed to unenroll.');
  } finally {
    registrationLoading.value = false;
  }
};

const fetchCourseData = async () => {
  const courseId = route.params.id as string;
  if (!courseId) { error.value = 'Invalid course ID'; return; }

  loading.value = true;
  error.value = null;

  try {
    const courseReplica = await courseService.getRandomCourseReplica();
    if (!courseReplica) throw new Error('No course service replicas available');
    courseReplicaBaseUrl.value = courseReplica;
    log('Course replica =', courseReplica);

    const quizReplica = await quizService.getRandomQuizReplica();
    if (!quizReplica) throw new Error('No exam service replicas available');
    quizReplicaBaseUrl.value = quizReplica;
    log('Quiz/exam replica =', quizReplica);

    const [fetchedCourse, fetchedLessons, fetchedComments] = await Promise.all([
      courseService.getCourse(courseId, courseReplicaBaseUrl.value),
      courseService.getCourseLessons(courseId, courseReplicaBaseUrl.value),
      // THE COURSE'S OWN DISCUSSION, not every comment on the course.
      //
      // Since a lesson has a page with a comment box on it, `?course_id=` alone
      // answers with both scopes -- and it has to, because that is what every
      // other client on the platform sends. Rendered here that would list a
      // question about lesson 14 on the course page with nothing saying which
      // lesson it was about, and would make the "Comments" count on the hero
      // disagree with the number of rows underneath it. `?lesson_id=none` is
      // narrowed on the SERVER rather than filtered here, so a course with two
      // hundred lesson comments does not download all of them to draw a four.
      courseService.getCourseOwnComments(courseId, courseReplicaBaseUrl.value)
    ]);
    course.value = fetchedCourse;
    log('Course =', fetchedCourse);
    log('Lessons external_lesson_ids =', fetchedLessons.map(l => l.external_lesson_id));

    // The exams of this course. A link row that fails to load is not drawn.
    void apiService.get<any>(quizReplica, '/assessment-titles/').then((answer) => {
      courseExams.value = ((answer?.exams || []) as any[]).filter(row => row.course_id === courseId)
        .sort((a, b) => String(a.title).localeCompare(String(b.title), 'en', { numeric: true }));
    }).catch(() => { courseExams.value = []; });

    // ---------- QUIZZES (with fallback to per-lesson) ----------
    const quizzesByLessonId = new Map<string, Quiz[]>();
    try {
      let lightQuizzes = await quizService.getQuizzesForCourseLight(courseId, quizReplicaBaseUrl.value);
      log('Quizzes via course_id filter:', lightQuizzes.length);

      // Fallback: try per-lesson if course-level filter returned nothing
      if (lightQuizzes.length === 0 && fetchedLessons.length > 0) {
        log('Falling back to per-lesson quiz lookup');
        const lessonIds = fetchedLessons.map(l => l.external_lesson_id).filter(Boolean);
        lightQuizzes = await quizService.getQuizzesForLessons(lessonIds, quizReplicaBaseUrl.value);
        log('Quizzes via per-lesson lookup:', lightQuizzes.length);
      }

      lightQuizzes.forEach(q => {
        if (q.lesson_id) {
          const row = { external_id: q.external_id, lesson_id: q.lesson_id, title: q.title || '' } as Quiz;
          quizzesByLessonId.set(q.lesson_id, [...(quizzesByLessonId.get(q.lesson_id) || []), row]
            .sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }) || a.external_id.localeCompare(b.external_id)));
        }
      });
      log('quizzesByLessonId keys:', Array.from(quizzesByLessonId.keys()));
    } catch (err) {
      console.error('[CourseDetails] Failed loading quizzes:', err);
    }

    // ---------- HOMEWORKS (with fallback to per-lesson) ----------
    const homeworksByLessonId = new Map<string, Homework[]>();
    try {
      let allHomeworks = await courseService.getHomeworksForCourse(courseId, courseReplicaBaseUrl.value);
      log('Homeworks via course_id filter:', allHomeworks.length);

      if (allHomeworks.length === 0 && fetchedLessons.length > 0) {
        log('Falling back to per-lesson homework lookup');
        const lessonIds = fetchedLessons.map(l => l.external_lesson_id).filter(Boolean);
        allHomeworks = await courseService.getHomeworksForLessons(lessonIds, courseReplicaBaseUrl.value);
        log('Homeworks via per-lesson lookup:', allHomeworks.length);
      }

      allHomeworks.forEach(hw => {
        const lid = hw.lesson_external_id || (hw as any).lesson;
        if (lid) {
          if (!homeworksByLessonId.has(lid)) homeworksByLessonId.set(lid, []);
          homeworksByLessonId.get(lid)!.push(hw);
        } else {
          log('Homework has no lesson reference:', hw);
        }
      });
      log('homeworksByLessonId keys:', Array.from(homeworksByLessonId.keys()));
    } catch (err) {
      console.error('[CourseDetails] Failed loading homeworks:', err);
    }

    // ---------- RUNBOOKS ----------
    //
    // One request for the whole course, keyed by lesson. Asked per lesson this
    // would be twenty round trips against a replica whose first answer of the
    // day takes ~20 seconds, to decide whether to draw a link.
    //
    // ONLY FOR SOMEBODY WHO CAN OPEN ONE. `/runbooks/:id` carries
    // `requiredFeatures: ['runbook_feature']`, so without it the guard bounces
    // the click — and a button that goes nowhere reads as broken rather than as
    // locked. The sidebar hides its Runbooks entry on exactly the same flag, so
    // this is the behaviour a user already sees everywhere else. It also skips
    // the request entirely for most visitors.
    let runbooksByLessonId = new Map<string, Runbook>();
    if (authStore.hasRunbookAccess) {
      // Never throws — see the service. A course page must not fail to render
      // because app 17 is cold; the links simply do not appear.
      runbooksByLessonId = await runbookService.getRunbooksByLesson(courseId);
      log('Runbooks by lesson:', Array.from(runbooksByLessonId.keys()));
    }

    // Lab -> lesson, for the lab page's "Back to the lesson" when a lab is
    // later opened from the catalogue rather than from this course.
    rememberOrigins(browserStore(), fetchedLessons.map(lesson => ({
      labId: lesson.lab_id || '', courseId, lessonId: lesson.external_lesson_id,
    })), Date.now());

    // ---------- Build final lessons array ----------
    lessons.value = fetchedLessons.map(lesson => {
      const quizzes = quizzesByLessonId.get(lesson.external_lesson_id) || [];
      const lessonHomeworks = homeworksByLessonId.get(lesson.external_lesson_id) || [];
      return {
        ...lesson,
        hasQuiz: quizzes.length > 0,
        quizzes,
        hasHomework: lessonHomeworks.length > 0,
        homeworkCount: lessonHomeworks.length,
        runbook: runbooksByLessonId.get(lesson.external_lesson_id)
      };
    });

    log('Lessons with badges →',
        lessons.value.map(l => ({
          external_lesson_id: l.external_lesson_id,
          hasQuiz: l.hasQuiz,
          hasHomework: l.hasHomework,
          homeworkCount: l.homeworkCount,
        })));

    // ---------- Comments user profiles ----------
    const uniqueUserIds = [...new Set(fetchedComments.map(c => c.user_id))];
    const profilePromises = uniqueUserIds.map(async (uid) => {
      if (userProfileCache.has(uid)) return;
      try {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        let profile: UserProfile | null = null;
        if (uuidRegex.test(uid)) profile = await userService.getUserProfile(uid);
        else {
          try { profile = await userService.getUserProfileByUsername(uid); } catch {}
        }
        if (profile) userProfileCache.set(uid, profile);
      } catch {}
    });
    await Promise.all(profilePromises);

    comments.value = fetchedComments.map(c => ({
      ...c, user_profile: userProfileCache.get(c.user_id)
    }));

    await loadUserRegistrationStatus();
    await fetchAllUsernames();
  } catch (err: any) {
    error.value = err.message || 'Failed to load course details. Please try again.';
    console.error('[CourseDetails] fetchCourseData error:', err);
  } finally {
    loading.value = false;
  }
};

const fetchAllUsernames = async () => {
  try { allUsernames.value = await userService.getAllUsernames(); }
  catch { allUsernames.value = []; }
};

const handleAvatarError = (_uid: string) => {};

const isImageUrlValid = (url: string): boolean => {
  if (!url) return false;
  const placeholders = ['default.jpg', 'placeholder', 'missing.png', 'no-image', 'default-profile', 'anonymous', 'null', 'undefined'];
  return !placeholders.some(p => url.toLowerCase().includes(p.toLowerCase()));
};

const handleMentionInput = (event: Event) => {
  const ta = event.target as HTMLTextAreaElement;
  const v = ta.value;
  const cp = ta.selectionStart;
  const before = v.substring(0, cp);
  const lastAt = before.lastIndexOf('@');
  if (lastAt >= 0) {
    const wordMatch = before.substring(lastAt + 1).match(/^(\w+)/);
    if (wordMatch) {
      mentionSearch.value = wordMatch[1].toLowerCase();
      filteredUsernames.value = allUsernames.value.filter(u =>
        u.toLowerCase().includes(mentionSearch.value) && u !== authStore.user?.username);
      if (filteredUsernames.value.length > 0) {
        showMentionDropdown.value = true;
        selectedMentionIndex.value = 0;
        const styles = window.getComputedStyle(ta);
        const lineHeight = parseInt(styles.lineHeight);
        const pTop = parseInt(styles.paddingTop);
        const pLeft = parseInt(styles.paddingLeft);
        const lines = before.substring(0, lastAt).split('\n');
        mentionDropdownTop.value = (lines.length * lineHeight) + pTop + lineHeight;
        mentionDropdownLeft.value = pLeft;
      } else { showMentionDropdown.value = false; }
    } else { showMentionDropdown.value = false; }
  } else { showMentionDropdown.value = false; }
};

const handleMentionKeydown = (event: KeyboardEvent) => {
  if (!showMentionDropdown.value) return;
  switch (event.key) {
    case 'ArrowDown': event.preventDefault();
      selectedMentionIndex.value = Math.min(selectedMentionIndex.value + 1, filteredUsernames.value.length - 1); break;
    case 'ArrowUp': event.preventDefault();
      selectedMentionIndex.value = Math.max(selectedMentionIndex.value - 1, 0); break;
    case 'Enter': case 'Tab':
      if (filteredUsernames.value.length > 0) { event.preventDefault();
        selectMention(filteredUsernames.value[selectedMentionIndex.value]); } break;
    case 'Escape': showMentionDropdown.value = false; break;
  }
};

const selectMention = (username: string) => {
  const ta = commentTextarea.value; if (!ta) return;
  const v = ta.value; const cp = ta.selectionStart;
  const before = v.substring(0, cp); const lastAt = before.lastIndexOf('@');
  if (lastAt >= 0) {
    const after = v.substring(cp);
    const wAfter = before.substring(lastAt + 1).match(/^(\w+)/);
    if (wAfter) {
      newComment.value = before.substring(0, lastAt) + `@${username} ` + after;
      showMentionDropdown.value = false;
      nextTick(() => {
        const newPos = lastAt + username.length + 2;
        ta.focus(); ta.setSelectionRange(newPos, newPos);
      });
    }
  }
};


const extractMentions = (text: string): string[] => {
  if (!text) return [];
  const m = text.match(/@(\w+)/g);
  return m ? [...new Set(m.map(x => x.substring(1)))] : [];
};

/**
 * Tell the people a comment named that it named them.
 *
 * The wording, the category and the destination come from the catalogue
 * (`src/utils/notificationEvents.ts`) rather than from a template string here —
 * this used to build both by hand and smuggle the destination into the message
 * body as an HTML comment, which is why the admin console rendered the comment.
 *
 * Everybody mentioned is notified in **one** bulk call, so a comment naming five
 * classmates is one request and one replication push rather than five of each.
 */
const createMentionNotifications = async (content: string, _commentId: string) => {
  const author = authStore.user?.username;
  if (!author || !course.value) return;

  const mentions = extractMentions(content).filter(u => u !== author);
  if (!mentions.length) return;

  // A mention is only worth sending to somebody who exists. `@lunch` in a
  // sentence is not a person, and a notification addressed to a username nobody
  // holds is a record that will never be read or cleared.
  const recipients: string[] = [];
  for (const username of mentions) {
    try {
      const profile = await userService.getUserProfileByUsername(username);
      if (profile?.username) recipients.push(profile.username);
    } catch {
      // Unknown username, or the profile service is cold. Either way, skip it
      // rather than sending into the void.
    }
  }
  if (!recipients.length) return;

  serviceRegistry.clearCache();
  const excerpt = content.trim().slice(0, 120) + (content.trim().length > 120 ? '…' : '');
  await notificationService.notify('course.mentioned', {
    to: recipients,
    sender: author,
    params: {
      author: `@${author}`,
      course: course.value.title,
      courseId: course.value.external_course_id,
      excerpt,
    },
  });
};

const submitComment = async () => {
  if (!newComment.value.trim() || !course.value || !authStore.user?.id) return;
  submittingComment.value = true; commentError.value = null;
  try {
    serviceRegistry.clearCache();
    const userId = authStore.user.username || authStore.user.id;
    const commentData = {
      external_comment_id: `comment_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      content: newComment.value.trim(),
      user_id: userId,
      course: course.value.external_course_id,
    };
    const newCommentObj = await courseService.createComment(commentData, courseReplicaBaseUrl.value || undefined);

    let profile: UserProfile | undefined;
    try {
      if (authStore.user.username) profile = await userService.getUserProfileByUsername(authStore.user.username);
      else profile = await userService.getUserProfile(authStore.user.id);
      if (profile) userProfileCache.set(userId, profile);
    } catch {}

    comments.value.unshift({ ...newCommentObj, user_profile: profile });
    newComment.value = '';
    await createMentionNotifications(commentData.content, newCommentObj.external_comment_id);
  } catch (err: any) {
    commentError.value = err.message || 'Failed to submit comment.';
  } finally {
    submittingComment.value = false;
  }
};

const deleteComment = async (commentId: string) => {
  if (!confirm('Delete this comment?')) return;
  deletingCommentId.value = commentId;
  try {
    serviceRegistry.clearCache();
    await courseService.deleteComment(commentId, courseReplicaBaseUrl.value || undefined);
    comments.value = comments.value.filter(c => c.external_comment_id !== commentId);
  } catch {
    alert('Failed to delete comment.');
  } finally {
    deletingCommentId.value = null;
  }
};

const navigateToQuiz = (lesson: any, quiz: Quiz) => {
  try { sessionStorage.setItem(`quiz_${quiz.external_id}`, JSON.stringify(quiz)); } catch {}
  router.push({
    path: '/take-quiz',
    query: {
      quizId: quiz.external_id,
      lessonId: lesson.external_lesson_id,
      courseId: course.value?.external_course_id
    }
  });
};

const navigateToHomework = (lesson: any) => {
  if (!lesson.hasHomework) return;
  router.push({ path: `/course/${route.params.id}/lesson/${lesson.external_lesson_id}/homework` });
};

const formatDate = (s?: string) => {
  if (!s) return 'Recently';
  try {
    const d = new Date(s); const n = new Date();
    const dd = Math.floor(Math.abs(n.getTime() - d.getTime()) / 86400000);
    if (dd === 0) return 'Today';
    if (dd === 1) return 'Yesterday';
    if (dd < 7) return `${dd} days ago`;
    if (dd < 30) return `${Math.floor(dd / 7)} weeks ago`;
    if (dd < 365) return `${Math.floor(dd / 30)} months ago`;
    return `${Math.floor(dd / 365)} years ago`;
  } catch { return 'Recently'; }
};

const getUserInitials = (uid: string) => {
  if (!uid) return 'U';
  if (!uid.includes('-')) return uid.substring(0, 2).toUpperCase();
  return uid.charAt(0).toUpperCase();
};

const getUserDisplayName = (uid: string) => {
  if (!uid) return 'User';
  if (uid === authStore.user?.id || uid === authStore.user?.username) return 'You';
  const uuidR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidR.test(uid)) return 'User';
  return uid;
};

const getUserColor = (uid: string) => {
  const colors = ['#667eea','#764ba2','#f56565','#ed8936','#48bb78','#38b2ac','#4299e1','#9f7aea','#ed64a6','#f6ad55'];
  const idx = uid.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length;
  return colors[idx];
};

const handleDocumentClick = (e: MouseEvent) => {
  if (showMentionDropdown.value && commentTextarea.value && !commentTextarea.value.contains(e.target as Node)) {
    showMentionDropdown.value = false;
  }
};

watch(
  () => [authStore.isAuthenticated, authStore.user?.id, authStore.user?.username, authStore.hasActiveSubscription],
  () => {
    if (course.value && authStore.isAuthenticated) loadUserRegistrationStatus();
    else { isUserRegistered.value = false; userRegistration.value = null; }
  }
);

onMounted(() => {
  fetchCourseData();
  window.addEventListener('resize', handleResize);
  document.addEventListener('click', handleDocumentClick);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  document.removeEventListener('click', handleDocumentClick);
});
</script>

<style scoped src="@/assets/css/course-details.css"></style>

<style scoped>
.course-registration-actions {
  margin-top: 1.5rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.register-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: none;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  color: var(--sfs-on-accent, #fff);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.2);
  transition: transform 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
}

.register-action-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 10px 22px rgba(0, 0, 0, 0.25);
}

.register-action-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.register-action-btn--enroll {
  background: linear-gradient(135deg, var(--sfs-accent, #667eea), var(--sfs-accent-2, #764ba2));
}

.register-action-btn--enrolled {
  background: linear-gradient(135deg, var(--sfs-success, #48bb78), var(--sfs-success, #38a169));
  /* Its own ink. The base rule this shares with the other variants can only
     hold one `color`, and that one belongs to whichever variant came first —
     so an amber or green button inherited the ink meant for the indigo one.
     A fill decides its own ink. */
  color: var(--sfs-on-success, #fff);
}

.register-action-btn--enrolled:hover:not(:disabled) {
  background: linear-gradient(135deg, var(--sfs-danger, #e53e3e), var(--sfs-danger, #c53030));
  /* Its own ink. The base rule this shares with the other variants can only
     hold one `color`, and that one belongs to whichever variant came first —
     so an amber or green button inherited the ink meant for the indigo one.
     A fill decides its own ink. */
  color: var(--sfs-on-danger, #fff);
}

/*
  The runbook link. It reuses `.lesson-link` for its geometry and only states
  the accent, so it sits in the same row as Reading Material and Source Code
  and is still recognisably a different kind of destination — internal, and the
  one thing in that row written for this lesson specifically.

  A fill and its ink are set together (working rule 12): `--sfs-accent-wash`
  decides the surface, `--sfs-accent-text` the text on it. Deriving only one of
  them is how a coloured pill ends up with near-invisible text in the light
  galaxies, which is the single largest cause of that in this app's history.
*/
/*
  The lesson's own page. It reuses `.lesson-link` for its geometry and states
  only its fill and its ink, so it sits in the same row as the runbook, the
  reading material and the source code and still reads as the primary
  destination. A fill and its ink are decided together (working rule 12).
*/
.lesson-link--page {
  background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.22);
  border-color: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.45);
  color: var(--sfs-accent-text, #667eea);
  font-weight: 700;
}

.lesson-link--page:hover {
  background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.32);
}

/*
  The title is a link now. It inherits the heading's colour rather than taking
  the accent, because a whole row of accent-coloured headings reads as a list of
  buttons; the underline on hover is what says it is clickable.
*/
.lesson-title-link {
  color: inherit;
  text-decoration: none;
}

.lesson-title-link:hover,
.lesson-title-link:focus-visible {
  text-decoration: underline;
  text-underline-offset: 3px;
}

/*
  The lab link. Same geometry as its neighbours and the INFO family rather than
  the accent, for two reasons: it is the one destination in the row that is a
  place to DO something rather than a document to read, and a third
  accent-coloured pill beside `--page` and `--runbook` is three shades of one hue
  that several galaxies cannot separate (working rule 37).

  The same colour as `.lesson-res--lab` on the lesson page, deliberately - it is
  the same button in two places, and a reader who learns it here should recognise
  it there.

  Fill and ink decided together (working rule 12): `--sfs-info-text` is derived
  against this wash, which is the harder of the two backdrops in both modes.
*/
.lesson-link--lab {
  background: rgb(var(--sfs-info-rgb, 78 205 196) / 0.18);
  border-color: rgb(var(--sfs-info-rgb, 78 205 196) / 0.38);
  color: var(--sfs-info-text, #4ecdc4);
  font-weight: 700;
}

.lesson-link--lab:hover {
  background: rgb(var(--sfs-info-rgb, 78 205 196) / 0.28);
}

.lesson-link--runbook {
  background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.14);
  border-color: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.35);
  color: var(--sfs-accent-text, #667eea);
  font-weight: 600;
}

.lesson-link--runbook:hover {
  background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.24);
}

.btn-spinner-lg {
  width: 18px;
  height: 18px;
  border: 2px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.4);
  border-top-color: var(--sfs-border-strong, #fff);
  border-radius: 50%;
  animation: detail-spin 0.7s linear infinite;
}

@keyframes detail-spin {
  to { transform: rotate(360deg); }
}
</style>