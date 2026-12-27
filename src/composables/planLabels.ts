/**
 * The words for each feature a plan sells, as LITERAL `t()` calls (the
 * playgroundLabels.ts precedent): chosen by a value, a key would otherwise be
 * invisible to `check:i18n`.
 *
 * app 22's `features.name` is an identifier (`lab_feature`) the router matches, so
 * it is never printed. A feature this build does not know falls back to its own
 * description, then to its name with the machine part removed.
 */
import { t, td } from '@/i18n/runtime';

export function featureLabel(name: string, record?: any): string {
    switch (name) {
        case 'runbook_feature': return t('Runbooks and study guides');
        case 'exam_feature': return t('Exams, quizzes and certificates');
        case 'lab_feature': return t('Labs and playgrounds');
        case 'career_feature': return t('Career tools');
        case 'toastmasters_feature': return t('Public speaking');
        case 'ai_feature': return t('AI assistants');
        case 'creator_feature': return t('Roblox Creator Studio');
        case 'desktop_feature': return t('Desktop applications');
        case 'research_flow_feature': return t('Research Flow');
        default: return (record && td(record, 'description')) || name.replace(/_feature$/, '').replace(/_/g, ' ');
    }
}

export function featureDetail(name: string): string {
    switch (name) {
        case 'runbook_feature': return t('Step-by-step guides for every course');
        case 'exam_feature': return t('Practice papers, booked exams with a proctor, and a certificate when you pass');
        case 'lab_feature': return t('Linux, cloud, DevOps, data, networks, security, the hardware workbench and self-driving cars');
        case 'career_feature': return t('Mock job interviews with feedback, and the CV Builder');
        case 'toastmasters_feature': return t('Speech meetings with an evaluation of every talk');
        case 'ai_feature': return t('AI Chat that remembers your projects, with the career, creator and desktop tools');
        case 'creator_feature': return t('Build maps, vehicles and items for your own games');
        case 'desktop_feature': return t('SelfStudyCode, Video Editor, Office, Studio DB, Interview Helper and more');
        case 'research_flow_feature': return t('Projects, a library and an AI writer for academic papers');
        default: return '';
    }
}
