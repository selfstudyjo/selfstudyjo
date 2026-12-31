import { apiService } from './api';
import { serviceRegistry } from './config';
import { normalizePaginatedResponse, type PaginatedResponse } from '@/utils/api-utils';
import type { TranslationMap } from '@/i18n/records';
import { orderLessons } from '@/utils/lessonOrder';

export interface Course {
    /**
     * The Arabic and Chinese copies of this record's own text, keyed by language
     * then by field. English is NOT in here -- it is the field beside it.
     *
     * Always present from a backend carrying `utils/translations.py`, and
     * `{}` when nothing has been translated yet; optional here because this
     * bundle and those services deploy separately, so a record from an
     * older replica has no such key at all. Read it with `$td(record)` /
     * `td(record)` rather than by hand -- see `src/i18n/records.ts`.
     */
    translations?: TranslationMap;
    id?: number | string;
    external_course_id: string;
    title: string;
    description: string;
    date_added?: string;
    image_url: string;
    lessons_count?: number;
    comments_count?: number;
}

export interface Lesson {
    /**
     * The Arabic and Chinese copies of this record's own text, keyed by language
     * then by field. English is NOT in here -- it is the field beside it.
     *
     * Always present from a backend carrying `utils/translations.py`, and
     * `{}` when nothing has been translated yet; optional here because this
     * bundle and those services deploy separately, so a record from an
     * older replica has no such key at all. Read it with `$td(record)` /
     * `td(record)` rather than by hand -- see `src/i18n/records.ts`.
     */
    translations?: TranslationMap;
    id?: number | string;
    external_lesson_id: string;
    title: string;
    course?: string;
    course_external_id?: string;
    source_code_url?: string;
    reading_url?: string;
    /**
     * The lesson's own write-up, and the reason /course/:id/lesson/:id exists.
     *
     * Plain text in a small notation (`## `, `- `, `1. `, `> `, ``` fences) that
     * `src/utils/lessonContent.ts` turns into blocks. NEVER rendered with
     * v-html -- it is a record fetched over the network and the page is open to
     * a signed-out visitor (working rule 13).
     *
     * Always a string from a backend carrying it, `''` when nothing has been
     * written, and `undefined` from a replica that has not been deployed yet.
     * Read it with `$td(lesson, 'content')`, never off the record: the English
     * field on an Arabic page is exactly the half-translated failure working
     * rule 41 exists for.
     */
    content?: string;
    /** One line each: what the student will be able to do, and what to remember. */
    goals?: string;
    key_points?: string;
    /**
     * Media held in Self Study Media (app 18) against this lesson id.
     *
     * App 18 pushes these onto the lesson record when an image or a video is
     * uploaded (`update_lesson_image` / `update_lesson_video` in
     * selfstudymedia/main/external_apps.py), so the lesson page needs one
     * request rather than a second service call per lesson -- which against a
     * cold media replica is ~20 seconds to decide whether to draw a picture.
     */
    image_url?: string | null;
    video_url?: string | null;
    /**
     * The lab (app 11) this lesson practises, if an operator linked one.
     *
     * `lab_id` is the reference; `lab_track` and `lab_title` are what app 11
     * called the lab at the moment it was linked, cached on the lesson so a
     * course page can draw a Practise button on each of twenty rows WITHOUT
     * twenty cross-service lookups against a replica whose first answer of the
     * day is ~20 seconds. They go stale if a lab is renamed, and that is
     * deliberate: a slightly old label on a button that still leads to the right
     * lab beats a course page that will not render because app 11 is cold. The
     * lab page itself always shows app 11's own live title.
     *
     * `''` from a deployed replica when nothing is linked, `undefined` from one
     * that has not pulled the build - the same three-states-not-two shape as
     * `content` above, and the reason nothing here tests truthiness of the
     * whole triple.
     */
    lab_id?: string;
    lab_track?: string;
    lab_title?: string;
    date_added?: string;
    homeworks?: Homework[];
}

export interface Comment {
    id?: number | string;
    external_comment_id: string;
    content: string;
    date_added?: string;
    user_id: string;
    course?: string;
    course_external_id?: string;
    /**
     * Which lesson the comment is on, or null/absent for the course itself.
     *
     * A comment on a lesson STILL names its course -- the lesson is an extra
     * reference, never a replacement, because every reader on the platform calls
     * `?course_id=` and a comment that named only a lesson would vanish from all
     * of them at once. So the course page filters to `!lesson_external_id` and
     * the lesson page asks for `?lesson_id=<id>`.
     */
    lesson_external_id?: string | null;
    lesson?: string | null;
}

export interface Homework {
    /**
     * The Arabic and Chinese copies of this record's own text, keyed by language
     * then by field. English is NOT in here -- it is the field beside it.
     *
     * Always present from a backend carrying `utils/translations.py`, and
     * `{}` when nothing has been translated yet; optional here because this
     * bundle and those services deploy separately, so a record from an
     * older replica has no such key at all. Read it with `$td(record)` /
     * `td(record)` rather than by hand -- see `src/i18n/records.ts`.
     */
    translations?: TranslationMap;
    id?: number | string;
    external_homework_id: string;
    title: string;
    homework_url: string;
    course?: string;
    course_external_id?: string;
    lesson?: string;
    lesson_external_id?: string;
    description: string;
}

export interface SubmittedHomework {
    id?: number | string;
    external_submitted_homework_id: string;
    user_id: string;
    homework: string | number;
    homework_external_id?: string;
    submitted_homework_url: string;
    description?: string;
    date_submitted?: string;
}

export interface CourseRegistration {
    id?: number | string;
    external_id: string;
    user_id: string;
    course: string;
    course_external_id?: string;
    date_registered?: string;
}

export interface CourseFilters {
    search?: string;
    page?: number;
    page_size?: number;
    ordering?: string;
}

const DEBUG = true;
const dlog = (...args: any[]) => { if (DEBUG) console.log('[CourseService]', ...args); };
const dwarn = (...args: any[]) => { if (DEBUG) console.warn('[CourseService]', ...args); };
const derr = (...args: any[]) => console.error('[CourseService]', ...args);

/** Runaway guard on the page-follow loop below; 50 pages is far past any real catalogue. */
const MAX_COURSE_PAGES = 50;

class CourseService {
    private readonly APP_ID = parseInt(import.meta.env.VITE_COURSE_APP_ID || '19');

    async getCourseReplicas(): Promise<string[]> {
        return serviceRegistry.getServiceReplicas(this.APP_ID, 'course');
    }

    async getRandomCourseReplica(): Promise<string | null> {
        const replicas = await this.getCourseReplicas();
        return serviceRegistry.getRandomReplica(replicas, this.APP_ID);
    }

    /** Fetch ALL homeworks for a course (filter by course_id). */
    async getHomeworksForCourse(courseId: string, baseUrl?: string): Promise<Homework[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        try {
            dlog(`GET ${url}/homeworks/?course_id=${courseId}`);
            const response = await apiService.get<any>(url, `/homeworks/?course_id=${courseId}`);
            const list = normalizePaginatedResponse<Homework>(response).results;
            dlog(`Got ${list.length} homeworks for course=${courseId}`, list);
            return list;
        } catch (error) {
            derr('getHomeworksForCourse failed:', error);
            return [];
        }
    }

    /** Fallback: fetch homeworks per-lesson (used when per-course returns empty). */
    async getHomeworksForLessons(lessonIds: string[], baseUrl?: string): Promise<Homework[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) return [];
        const all: Homework[] = [];
        for (const lid of lessonIds) {
            try {
                const resp = await apiService.get<any>(url, `/homeworks/?lesson_id=${encodeURIComponent(lid)}`);
                const list = normalizePaginatedResponse<Homework>(resp).results;
                all.push(...list);
            } catch (e) {
                dwarn(`getHomeworksForLessons failed for lesson=${lid}`, e);
            }
        }
        dlog(`getHomeworksForLessons total=${all.length}`);
        return all;
    }

    async getCourses(filters?: CourseFilters, baseUrl?: string): Promise<PaginatedResponse<Course>> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const params = new URLSearchParams();
        if (filters?.search) params.append('search', filters.search);
        if (filters?.page) params.append('page', filters.page.toString());
        if (filters?.page_size) params.append('page_size', filters.page_size.toString());
        if (filters?.ordering) params.append('ordering', filters.ordering);
        const query = params.toString();
        const endpoint = query ? `/courses/?${query}` : '/courses/';
        const response = await apiService.get<any>(url, endpoint);
        return normalizePaginatedResponse<Course>(response);
    }

    /**
     * Every course, not one page of them.
     *
     * App 19 paginates only when asked, but when it does, `count` is the TOTAL
     * and `results` is just the window — so a caller that measures the catalogue
     * by `results.length` shows one page and believes that is all there is. That
     * is exactly what the Courses page did. It also ignores `search` and
     * `ordering` (it always sorts by `date_added`), so filtering and sorting have
     * to happen over the whole set on this side, which means having the whole set.
     *
     * Pinned to the replica the first call resolved: every replica holds the same
     * records, but re-picking mid-loop would page through a second snapshot and
     * could hand back the same course twice or skip one.
     */
    async getAllCourses(baseUrl?: string): Promise<Course[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');

        const first = await this.getCourses({}, url);
        const collected: Course[] = [...first.results];
        const total = typeof first.count === 'number' ? first.count : collected.length;
        const windowSize = collected.length;

        if (windowSize > 0 && total > windowSize) {
            const pages = Math.ceil(total / windowSize);
            const capped = Math.min(pages, MAX_COURSE_PAGES);
            if (capped < pages) dwarn(`Course list capped at ${capped} of ${pages} pages`);
            for (let page = 2; page <= capped; page++) {
                const next = await this.getCourses({ page, page_size: windowSize }, url);
                if (!next.results.length) break;
                collected.push(...next.results);
            }
        }

        const seen = new Set<string>();
        const unique = collected.filter(c => {
            const key = String(c.external_course_id ?? c.id ?? '');
            if (!key) return true;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
        dlog(`getAllCourses -> ${unique.length} courses (count=${total})`);
        return unique;
    }

    async getCourse(courseId: string, baseUrl?: string): Promise<Course> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        return await apiService.get<Course>(url, `/courses/${courseId}/`);
    }

    async getCourseById(courseId: number | string, baseUrl?: string): Promise<Course> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const response = await apiService.get<any>(url, '/courses/');
        const courses = normalizePaginatedResponse<Course>(response).results;
        const course = courses.find(c => String(c.id) === String(courseId));
        if (!course) throw new Error(`Course with ID ${courseId} not found`);
        return course;
    }

    async getCourseLessons(courseId: string, baseUrl?: string): Promise<Lesson[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        dlog(`GET ${url}/lessons/?course_id=${courseId}`);
        const response = await apiService.get<any>(url, `/lessons/?course_id=${courseId}`);
        const list = normalizePaginatedResponse<Lesson>(response).results;
        // ORDERED HERE, not in the views. App 19 answers in its store's own
        // insertion order, which for seventeen of the twenty-five courses is
        // reversed or shuffled -- Big Data starts at Module 31, Django
        // e-commerce starts at "Shipping Address and Coupon". Both the course
        // page and the lesson page read this one method, and the lesson page
        // derives prev/next and its "3 of 16" counter by INDEX into it, so
        // sorting once here is what makes Next mean forwards. See
        // src/utils/lessonOrder.ts for why the title's number is the signal.
        const ordered = orderLessons(list);
        dlog(`Got ${ordered.length} lessons for course=${courseId}`,
             ordered.map(l => ({ external_lesson_id: l.external_lesson_id, title: l.title, course: (l as any).course || l.course_external_id })));
        return ordered;
    }

    /**
     * The lessons that practise one lab - the lab workspace's "Review the
     * lesson" button. App 19 filters with `?lab_id=`; the filter is applied
     * here AGAIN because a replica a release behind ignores the parameter and
     * answers with every lesson, and a modal listing the whole platform would
     * be worse than one saying there is no lesson.
     */
    async getLessonsForLab(labId: string, baseUrl?: string): Promise<Lesson[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const response = await apiService.get<any>(url, `/lessons/?lab_id=${encodeURIComponent(labId)}`);
        const list = normalizePaginatedResponse<Lesson>(response).results;
        return list.filter(row => String(row.lab_id || '') === labId);
    }

    async getLesson(lessonId: string, baseUrl?: string): Promise<Lesson> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        return await apiService.get<Lesson>(url, `/lessons/${lessonId}/`);
    }

    async getCourseComments(courseId: string, baseUrl?: string): Promise<Comment[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const response = await apiService.get<any>(url, `/comments/?course_id=${courseId}`);
        return normalizePaginatedResponse<Comment>(response).results;
    }

    /**
     * The course's OWN discussion -- what a reader on /course/:id should see.
     *
     * `?lesson_id=none` rather than filtering here, so a course with two hundred
     * lesson comments does not download all of them to draw a count of four. The
     * unfiltered route is deliberately unchanged and still answers with
     * everything, because that is what every other caller on the platform sends.
     */
    async getCourseOwnComments(courseId: string, baseUrl?: string): Promise<Comment[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const response = await apiService.get<any>(
            url, `/comments/?course_id=${encodeURIComponent(courseId)}&lesson_id=none`);
        return normalizePaginatedResponse<Comment>(response).results;
    }

    /** One lesson's discussion. */
    async getLessonComments(courseId: string, lessonId: string, baseUrl?: string): Promise<Comment[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const response = await apiService.get<any>(
            url,
            `/comments/?course_id=${encodeURIComponent(courseId)}`
            + `&lesson_id=${encodeURIComponent(lessonId)}`);
        return normalizePaginatedResponse<Comment>(response).results;
    }

    async createComment(commentData: Partial<Comment>, baseUrl?: string): Promise<Comment> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const reg = await import('./config').then(m => m.serviceRegistry);
        reg.clearCache();
        const commentPayload: Record<string, unknown> = {
            external_comment_id: commentData.external_comment_id,
            content: commentData.content,
            user_id: commentData.user_id,
            course_external_id: commentData.course,
        };
        // ONLY WHEN THERE IS ONE. Sending `lesson_external_id: undefined` is
        // fine over JSON and sending `null` is not the same request: app 19
        // reads the key's presence, so a course comment must not mention the
        // field at all. Getting that wrong would file every course comment
        // against a lesson id of `null` and, more usefully wrong, would make an
        // edit from the course page move a lesson comment off its lesson.
        const lesson = commentData.lesson_external_id || commentData.lesson;
        if (lesson) commentPayload.lesson_external_id = lesson;
        try {
            return await apiService.post<Comment>(url, '/comments/', commentPayload);
        } catch (error: any) {
            if (error.status === 404 || error.status === 400) {
                return await apiService.post<Comment>(url, '/api/sync/comments/', commentPayload);
            }
            throw error;
        }
    }

    async updateComment(commentId: string, commentData: Partial<Comment>, baseUrl?: string): Promise<Comment> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        return await apiService.put<Comment>(url, `/comments/${commentId}/`, commentData);
    }

    async deleteComment(commentId: string, baseUrl?: string): Promise<void> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const reg = await import('./config').then(m => m.serviceRegistry);
        reg.clearCache();
        try {
            await apiService.delete(url, `/comments/${commentId}/`);
        } catch (error: any) {
            if (error.status === 404) {
                try {
                    await apiService.delete(url, `/api/sync/comments/${commentId}/`);
                    return;
                } catch {}
            }
            throw error;
        }
    }

    async getLessonHomeworks(lessonId: string, baseUrl?: string): Promise<Homework[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const response = await apiService.get<any>(url, `/homeworks/?lesson_id=${lessonId}`);
        return normalizePaginatedResponse<Homework>(response).results;
    }

    async getHomework(homeworkId: string, baseUrl?: string): Promise<Homework> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        return await apiService.get<Homework>(url, `/homeworks/${homeworkId}/`);
    }

    async getHomeworkByExternalId(externalHomeworkId: string, baseUrl?: string): Promise<Homework> {
        return this.getHomework(externalHomeworkId, baseUrl);
    }

    async submitHomework(submissionData: Partial<SubmittedHomework>, baseUrl?: string): Promise<SubmittedHomework> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const homeworkExternalId = submissionData.homework_external_id || (submissionData.homework as string);
        const payload: any = {
            external_submitted_homework_id: submissionData.external_submitted_homework_id,
            user_id: submissionData.user_id,
            submitted_homework_url: submissionData.submitted_homework_url,
            description: submissionData.description,
        };
        if (homeworkExternalId) payload.homework_external_id = homeworkExternalId;
        return await apiService.post<SubmittedHomework>(url, '/submitted-homeworks/', payload);
    }

    async getHomeworkById(homeworkId: number | string, baseUrl?: string): Promise<Homework> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const response = await apiService.get<any>(url, '/homeworks/');
        const homeworks = normalizePaginatedResponse<Homework>(response).results;
        const homework = homeworks.find(h => String(h.id) === String(homeworkId));
        if (!homework) throw new Error(`Homework with ID ${homeworkId} not found`);
        return homework;
    }

    async updateHomeworkSubmission(submissionId: string, submissionData: Partial<SubmittedHomework>, baseUrl?: string): Promise<SubmittedHomework> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const updatePayload: any = {
            external_submitted_homework_id: submissionData.external_submitted_homework_id,
            user_id: submissionData.user_id,
            submitted_homework_url: submissionData.submitted_homework_url,
            description: submissionData.description,
        };
        if (submissionData.homework !== undefined) {
            if (typeof submissionData.homework === 'number') {
                updatePayload.homework = submissionData.homework;
            } else if (typeof submissionData.homework === 'string') {
                if (submissionData.homework.includes('-')) {
                    updatePayload.homework_external_id = submissionData.homework;
                } else {
                    updatePayload.homework = parseInt(submissionData.homework);
                }
            }
        } else if (submissionData.homework_external_id) {
            updatePayload.homework_external_id = submissionData.homework_external_id;
        }
        return await apiService.put<SubmittedHomework>(url, `/submitted-homeworks/${submissionId}/`, updatePayload);
    }

    async getUserSubmissions(userId: string, homeworkId?: string, baseUrl?: string): Promise<SubmittedHomework[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const query = homeworkId
            ? `?user_id=${encodeURIComponent(userId)}&homework_id=${encodeURIComponent(homeworkId)}`
            : `?user_id=${encodeURIComponent(userId)}`;
        const response = await apiService.get<any>(url, `/submitted-homeworks/${query}`);
        return normalizePaginatedResponse<SubmittedHomework>(response).results;
    }

    async getUserSubmissionForHomework(userId: string, homeworkExternalId: string, baseUrl?: string): Promise<SubmittedHomework | null> {
        try {
            const submissions = await this.getUserSubmissions(userId, homeworkExternalId, baseUrl);
            return submissions.length > 0 ? submissions[0] : null;
        } catch {
            return null;
        }
    }

    async getUserRegistrations(userId: string | string[], baseUrl?: string): Promise<CourseRegistration[]> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');

        const rawIds = Array.isArray(userId) ? userId : [userId];
        const ids = [...new Set(rawIds.filter(Boolean).map(s => String(s).trim()))];
        if (ids.length === 0) return [];

        const all: CourseRegistration[] = [];
        await Promise.all(
            ids.map(async (id) => {
                try {
                    const response = await apiService.get<any>(
                        url, `/registrations/?user_id=${encodeURIComponent(id)}`
                    );
                    const regs = normalizePaginatedResponse<CourseRegistration>(response).results;
                    all.push(...regs);
                } catch (err) {
                    dwarn(`getUserRegistrations failed for user_id=${id}`, err);
                }
            })
        );

        const seen = new Set<string | number>();
        return all.filter(r => {
            const key = r.external_id ?? r.id ?? `${r.user_id}_${r.course_external_id || r.course}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }

    async isUserRegisteredForCourse(userId: string | string[], courseId: string, baseUrl?: string): Promise<boolean> {
        try {
            const registrations = await this.getUserRegistrations(userId, baseUrl);
            return registrations.some(reg =>
                reg.course_external_id === courseId || reg.course === courseId
            );
        } catch {
            return false;
        }
    }

    async getUserRegistrationForCourse(userId: string | string[], courseExternalId: string, baseUrl?: string): Promise<CourseRegistration | null> {
        try {
            const registrations = await this.getUserRegistrations(userId, baseUrl);
            return registrations.find(reg =>
                reg.course_external_id === courseExternalId || reg.course === courseExternalId
            ) || null;
        } catch {
            return null;
        }
    }

    async registerUserForCourse(userId: string, courseExternalId: string, baseUrl?: string): Promise<CourseRegistration> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const registrationData = {
            user_id: userId,
            course_external_id: courseExternalId,
            external_id: `reg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        };
        return await apiService.post<CourseRegistration>(url, '/register-user/', registrationData);
    }

    async unregisterUserFromCourse(registrationExternalId: string, baseUrl?: string): Promise<void> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const reg = await import('./config').then(m => m.serviceRegistry);
        reg.clearCache();
        await apiService.delete(url, `/registrations/${registrationExternalId}/`);
    }

    async unregisterUserFromCourseByCourse(userId: string | string[], courseExternalId: string, baseUrl?: string): Promise<boolean> {
        const url = baseUrl || await this.getRandomCourseReplica();
        if (!url) throw new Error('No course service replicas available');
        const registration = await this.getUserRegistrationForCourse(userId, courseExternalId, url);
        if (!registration?.external_id) return false;
        await this.unregisterUserFromCourse(registration.external_id, url);
        return true;
    }
}

export const courseService = new CourseService();