<template>
  <div class="ll" :class="{ 'll--motion': motionOk }">
    <!-- ======== loading / error ======== -->
    <div v-if="!pack && loading" class="ll-state" role="status">{{ $t('Loading the language course…') }}</div>
    <div v-else-if="!pack" class="ll-state ll-state--error" role="alert">
      <p>{{ loadError || $t('The language course could not be loaded.') }}</p>
      <button class="ll-btn" @click="loadPack">{{ $t('Try again') }}</button>
    </div>

    <!-- ======== setup: native + target + level ======== -->
    <section v-else-if="!progress" class="ll-setup">
      <header class="ll-hero">
        <h1>{{ $t('Learn a language') }}</h1>
        <p>{{ $t('Pick the language you speak and the one you want to learn. Every lesson can be translated into your language at any time.') }}</p>
      </header>
      <div class="ll-setup__grid">
        <label class="ll-field">
          <span>{{ $t('I speak') }}</span>
          <select v-model="setupNative">
            <option v-for="l in pack.manifest.languages" :key="l.id" :value="l.id">{{ l.native_name }} · {{ l.name }}</option>
          </select>
        </label>
        <label class="ll-field">
          <span>{{ $t('I want to learn') }}</span>
          <select v-model="setupTarget">
            <option v-for="l in pack.manifest.languages" :key="l.id" :value="l.id" :disabled="l.id === setupNative">{{ l.native_name }} · {{ l.name }}</option>
          </select>
        </label>
      </div>
      <h2 class="ll-h2">{{ $t('Your level') }}</h2>
      <div class="ll-levels">
        <button v-for="lv in pack.levels" :key="lv.id" class="ll-level" :class="{ 'is-on': setupLevel === lv.id }"
                :aria-pressed="setupLevel === lv.id" @click="setupLevel = lv.id">
          <strong>{{ lv.id }}</strong><span>{{ lv.title }}</span><small>{{ lv.summary }}</small>
        </button>
      </div>
      <p v-if="setupTarget === setupNative" class="ll-warn">{{ $t('Choose two different languages.') }}</p>
      <button class="ll-btn ll-btn--primary" :disabled="setupTarget === setupNative" @click="startCourse">{{ $t('Start learning') }}</button>
    </section>

    <!-- ======== the course ======== -->
    <template v-else>
      <header class="ll-bar">
        <div class="ll-bar__lang">
          <span class="ll-badge">{{ targetInfo?.native_name }}</span>
          <span class="ll-muted">{{ $t('from') }} {{ nativeInfo?.native_name }}</span>
        </div>
        <label class="ll-bar__level">
          <span class="sr-only">{{ $t('Level') }}</span>
          <select :value="progress.level" @change="setLevel(($event.target as HTMLSelectElement).value)">
            <option v-for="lv in pack.levels" :key="lv.id" :value="lv.id">{{ lv.id }} · {{ lv.title }}</option>
          </select>
        </label>
        <div class="ll-stats">
          <span :title="$t('Experience points')">⭐ {{ progress.xp }} XP</span>
          <span :title="$t('Days in a row')">🔥 {{ streakDays }}</span>
          <span :title="$t('Words mastered')">🧠 {{ masteredCount }}/{{ allWords.length }}</span>
        </div>
        <button class="ll-btn ll-btn--ghost" @click="changeLanguages">{{ $t('Change languages') }}</button>
      </header>

      <!-- hub -->
      <section v-if="!tool" class="ll-hub">
        <div class="ll-path">
          <h2 class="ll-h2">{{ level?.id }} · {{ level?.title }}</h2>
          <p class="ll-muted">{{ level?.summary }}</p>
          <ol class="ll-steps">
            <li v-for="t in levelTopics" :key="'t' + t.id">
              <button class="ll-step" @click="openObjects(t.id)">
                <span class="ll-step__icon">{{ t.icon }}</span>
                <span><strong>{{ $t('Words') }}: {{ t.title }}</strong><small>{{ topicMastery(t.id) }}</small></span>
              </button>
            </li>
            <li v-for="g in level?.grammar || []" :key="'g' + g.id">
              <button class="ll-step" @click="openGrammar(g.id)">
                <span class="ll-step__icon">{{ isDone('grammar:' + g.id) ? '✅' : '📘' }}</span>
                <span><strong>{{ $t('Grammar') }}</strong><small>{{ g.title }}</small></span>
              </button>
            </li>
            <li>
              <button class="ll-step" @click="go('quiz')">
                <span class="ll-step__icon">{{ isDone('quiz:' + progress.level) ? '🏆' : '🎯' }}</span>
                <span><strong>{{ $t('Level quiz') }}</strong><small>{{ $t('Finish the level') }}</small></span>
              </button>
            </li>
          </ol>
        </div>
        <h2 class="ll-h2">{{ $t('Tools') }}</h2>
        <div class="ll-tools">
          <button class="ll-tool" @click="openObjects(levelTopics[0]?.id)"><span>🍎</span><strong>{{ $t('Object recognition') }}</strong><small>{{ $t('See a realistic object, hear its name and reveal the translation.') }}</small></button>
          <button class="ll-tool" @click="go('flashcards')"><span>🃏</span><strong>{{ $t('Vocabulary review') }}</strong><small>{{ $t('{v0} words to review today', { v0: dueCount }) }}</small></button>
          <button class="ll-tool" @click="go('grammar')"><span>📘</span><strong>{{ $t('Grammar & dialogues') }}</strong><small>{{ $t('An AI teacher explains each point in your language.') }}</small></button>
          <button class="ll-tool" @click="go('phrases')"><span>💬</span><strong>{{ $t('Phrases') }}</strong><small>{{ $t('The sentences you need on day one.') }}</small></button>
          <button class="ll-tool" @click="go('listening')"><span>🎧</span><strong>{{ $t('Listening') }}</strong><small>{{ $t('Hear a word and pick the picture.') }}</small></button>
          <button class="ll-tool" @click="go('speaking')"><span>🎙️</span><strong>{{ $t('Speaking') }}</strong><small>{{ $t('Say the word and check your pronunciation.') }}</small></button>
          <button class="ll-tool" @click="go('conversation')"><span>🤖</span><strong>{{ $t('Conversation') }}</strong><small>{{ $t('Chat with an AI partner at your level.') }}</small></button>
          <button class="ll-tool" @click="go('reading')"><span>📰</span><strong>{{ $t('Reading') }}</strong><small>{{ $t('Short news on sport, technology and travel. Never politics.') }}</small></button>
          <button class="ll-tool" @click="go('quiz')"><span>🎯</span><strong>{{ $t('Level quiz') }}</strong><small>{{ $t('Mixed questions to finish a level.') }}</small></button>
        </div>
        <router-link to="/toastmasters" class="ll-tm">
          <span>🎤</span>
          <span><strong>{{ $t('Practise speaking in a Toastmasters meeting') }}</strong>
            <small>{{ $t('Give a speech, get evaluated and grow your communication skills in the language you are learning.') }}</small></span>
        </router-link>
      </section>

      <!-- tool panels -->
      <section v-else class="ll-panel">
        <div class="ll-panel__head">
          <button class="ll-btn ll-btn--ghost" @click="go('')">← {{ $t('Back') }}</button>
          <h2>{{ toolTitle }}</h2>
        </div>

        <!-- OBJECT RECOGNITION -->
        <div v-if="tool === 'objects'" class="ll-objects">
          <div class="ll-chips" role="tablist">
            <button v-for="t in pack.manifest.topics" :key="t.id" class="ll-chip" :class="{ 'is-on': topicId === t.id }"
                    role="tab" :aria-selected="topicId === t.id" @click="topicId = t.id; wordIndex = 0; revealed = false">{{ t.icon }} {{ t.title }}</button>
          </div>
          <div v-if="currentWord" class="ll-stage-wrap">
            <div class="ll-stage" :key="currentWord.id" @click="spin++">
              <div class="ll-stage__light" />
              <div class="ll-stage__obj" :style="{ '--spin': spin }">
                <img v-if="currentWord.image && !broken[currentWord.id]" :src="currentWord.image" :alt="say(currentWord, native)"
                     loading="lazy" decoding="async" @error="broken[currentWord.id] = true">
                <span v-else class="ll-emoji" aria-hidden="true">{{ currentWord.emoji }}</span>
              </div>
              <div class="ll-stage__shadow" />
            </div>
            <div class="ll-word">
              <p class="ll-word__target" :dir="dirOf(target)" :lang="target">{{ say(currentWord, target) }}</p>
              <p v-if="revealed" class="ll-word__native" :dir="dirOf(native)" :lang="native">{{ say(currentWord, native) }}</p>
              <div class="ll-row">
                <button class="ll-btn ll-btn--primary" @click="speak(say(currentWord, target), target)">🔊 {{ $t('Listen') }}</button>
                <button class="ll-btn" :aria-pressed="revealed" @click="revealed = !revealed">🌐 {{ revealed ? $t('Hide translation') : $t('Translate') }}</button>
              </div>
              <div class="ll-row">
                <button class="ll-btn" @click="stepWord(-1)">←</button>
                <span class="ll-muted">{{ wordIndex + 1 }} / {{ topicWords.length }}</span>
                <button class="ll-btn" @click="stepWord(1)">→</button>
              </div>
              <div class="ll-row">
                <button class="ll-btn ll-btn--ghost" @click="grade(currentWord.id, false); stepWord(1)">{{ $t('Not yet') }}</button>
                <button class="ll-btn ll-btn--ok" @click="grade(currentWord.id, true); stepWord(1)">{{ $t('I know this word') }}</button>
              </div>
            </div>
          </div>
        </div>

        <!-- FLASHCARDS (spaced repetition) -->
        <div v-else-if="tool === 'flashcards'" class="ll-cards">
          <p v-if="!cardWord" class="ll-done">🎉 {{ $t('Nothing left to review today. Come back tomorrow!') }}</p>
          <template v-else>
            <p class="ll-muted">{{ $t('{v0} left in this session', { v0: queue.length }) }}</p>
            <button class="ll-flash" :class="{ 'is-flipped': flipped }" @click="flipped = !flipped" :aria-label="$t('Flip the card')">
              <span class="ll-flash__face">
                <img v-if="cardWord.image && !broken[cardWord.id]" :src="cardWord.image" alt="" @error="broken[cardWord.id] = true">
                <span v-else class="ll-emoji">{{ cardWord.emoji }}</span>
                <small>{{ $t('What is this called? Tap to check.') }}</small>
              </span>
              <span class="ll-flash__face ll-flash__back">
                <strong :dir="dirOf(target)" :lang="target">{{ say(cardWord, target) }}</strong>
                <span :dir="dirOf(native)" :lang="native">{{ say(cardWord, native) }}</span>
              </span>
            </button>
            <div class="ll-row">
              <button class="ll-btn" @click="speak(say(cardWord, target), target)">🔊</button>
              <button class="ll-btn ll-btn--ghost" @click="answerCard(false)">{{ $t('Again') }}</button>
              <button class="ll-btn ll-btn--ok" @click="answerCard(true)">{{ $t('I knew it') }}</button>
            </div>
          </template>
        </div>

        <!-- GRAMMAR & DIALOGUES -->
        <div v-else-if="tool === 'grammar'" class="ll-grammar">
          <template v-if="!lesson && !lessonBusy">
            <h3>{{ $t('Grammar') }} · {{ level?.id }}</h3>
            <div class="ll-list">
              <button v-for="g in level?.grammar || []" :key="g.id" class="ll-item" @click="openGrammar(g.id)">
                <span>{{ isDone('grammar:' + g.id) ? '✅' : '📘' }}</span> {{ g.title }}</button>
            </div>
            <h3>{{ $t('Dialogues') }}</h3>
            <div class="ll-list">
              <button v-for="t in dialogueTopics" :key="t.id" class="ll-item" @click="openDialogue(t.id, t.title)">
                <span>{{ isDone('dialogue:' + t.id) ? '✅' : t.icon }}</span> {{ t.title }}</button>
            </div>
          </template>
          <p v-if="lessonBusy" class="ll-state" role="status">✍️ {{ $t('Your AI teacher is writing this lesson…') }}</p>
          <p v-if="lessonError" class="ll-warn" role="alert">{{ lessonError }}</p>
          <article v-if="lesson" class="ll-lesson">
            <button class="ll-btn ll-btn--ghost" @click="lesson = null">← {{ $t('All lessons') }}</button>
            <h3 :dir="dirOf(native)">{{ lesson.title }}</h3>
            <p v-if="lesson.explanation" class="ll-explain" :dir="dirOf(native)" :lang="native">{{ lesson.explanation }}</p>
            <ul v-if="lesson.lines.length" class="ll-dialogue">
              <li v-for="(line, i) in lesson.lines" :key="i" :class="'ll-who-' + (line.speaker === 'B' ? 'b' : 'a')">
                <span class="ll-who">{{ line.speaker }}</span>
                <span class="ll-say">
                  <span :dir="dirOf(target)" :lang="target">{{ line.text }}</span>
                  <small v-if="showTr" :dir="dirOf(native)">{{ line.translation }}</small>
                </span>
                <button class="ll-icon" :aria-label="$t('Listen')" @click="speak(line.text, target)">🔊</button>
              </li>
            </ul>
            <ul v-if="lesson.examples.length" class="ll-examples">
              <li v-for="(ex, i) in lesson.examples" :key="i">
                <button class="ll-icon" :aria-label="$t('Listen')" @click="speak(ex.text, target)">🔊</button>
                <span><strong :dir="dirOf(target)" :lang="target">{{ ex.text }}</strong>
                  <small v-if="showTr" :dir="dirOf(native)">{{ ex.translation }}</small>
                  <em v-if="ex.note" :dir="dirOf(native)">{{ ex.note }}</em></span>
              </li>
            </ul>
            <label class="ll-toggle"><input v-model="showTr" type="checkbox"> {{ $t('Show translations') }}</label>
            <div v-if="lesson.vocabulary.length" class="ll-vocab">
              <span v-for="(v, i) in lesson.vocabulary" :key="i" class="ll-chip"><b :lang="target">{{ v.text }}</b> · {{ v.translation }}</span>
            </div>
            <div v-if="lesson.exercises.length" class="ll-ex">
              <h4>{{ $t('Practice') }}</h4>
              <div v-for="(ex, i) in lesson.exercises" :key="i" class="ll-q">
                <p :dir="dirOf(native)">{{ i + 1 }}. {{ ex.question }}</p>
                <div class="ll-opts">
                  <button v-for="o in ex.options" :key="o" class="ll-opt"
                          :class="{ 'is-right': exAnswers[i] && o === ex.answer, 'is-wrong': exAnswers[i] === o && o !== ex.answer }"
                          :disabled="!!exAnswers[i]" @click="answerExercise(i, o)">{{ o }}</button>
                </div>
                <small v-if="exAnswers[i] && ex.explanation" class="ll-muted" :dir="dirOf(native)">{{ ex.explanation }}</small>
              </div>
            </div>
            <button class="ll-btn ll-btn--ok" @click="finishLesson">{{ $t('Mark lesson complete') }}</button>
          </article>
        </div>

        <!-- PHRASES -->
        <div v-else-if="tool === 'phrases'" class="ll-phrases">
          <label class="ll-toggle"><input v-model="showTr" type="checkbox"> {{ $t('Show translations') }}</label>
          <ul class="ll-examples">
            <li v-for="p in pack.phrases" :key="p.id">
              <button class="ll-icon" :aria-label="$t('Listen')" @click="speak(p.text[target], target)">🔊</button>
              <span><strong :dir="dirOf(target)" :lang="target">{{ p.text[target] }}</strong>
                <small v-if="showTr" :dir="dirOf(native)">{{ p.text[native] }}</small></span>
            </li>
          </ul>
        </div>

        <!-- LISTENING -->
        <div v-else-if="tool === 'listening'" class="ll-quiz">
          <template v-if="listenQ">
            <p class="ll-muted">{{ $t('Listen and choose the right picture.') }} · {{ listenScore }}/{{ listenTotal }}</p>
            <button class="ll-btn ll-btn--primary ll-big" @click="speak(say(listenQ.prompt, target), target)">🔊 {{ $t('Play the word') }}</button>
            <div class="ll-pics">
              <button v-for="o in listenQ.options" :key="o.id" class="ll-pic"
                      :class="{ 'is-right': listenPicked && o.id === listenQ.answer, 'is-wrong': listenPicked === o.id && o.id !== listenQ.answer }"
                      :disabled="!!listenPicked" :aria-label="o.label" @click="pickListen(o.id)">
                <img v-if="o.image && !broken[o.id]" :src="o.image" alt="" @error="broken[o.id] = true"><span v-else class="ll-emoji">{{ o.emoji }}</span>
                <small v-if="listenPicked" :lang="target">{{ o.label }}</small>
              </button>
            </div>
            <button v-if="listenPicked" class="ll-btn" @click="nextListen">{{ $t('Next') }} →</button>
          </template>
        </div>

        <!-- SPEAKING -->
        <div v-else-if="tool === 'speaking'" class="ll-speak">
          <div v-if="speakWord" class="ll-stage-wrap">
            <div class="ll-stage ll-stage--small">
              <div class="ll-stage__obj">
                <img v-if="speakWord.image && !broken[speakWord.id]" :src="speakWord.image" alt="" @error="broken[speakWord.id] = true">
                <span v-else class="ll-emoji">{{ speakWord.emoji }}</span>
              </div>
            </div>
            <div class="ll-word">
              <p class="ll-word__target" :dir="dirOf(target)" :lang="target">{{ say(speakWord, target) }}</p>
              <p class="ll-muted" :dir="dirOf(native)">{{ say(speakWord, native) }}</p>
              <div class="ll-row">
                <button class="ll-btn" @click="speak(say(speakWord, target), target)">🔊 {{ $t('Listen first') }}</button>
                <button class="ll-btn ll-btn--primary" :disabled="recording" @click="recordSpeech">🎙️ {{ recording ? $t('Listening…') : $t('Say it') }}</button>
              </div>
              <label class="ll-field ll-field--inline">
                <span>{{ $t('Or type what you said') }}</span>
                <input v-model="heard" :dir="dirOf(target)" :lang="target" @keyup.enter="checkSpeech">
              </label>
              <p v-if="speakResult" class="ll-result" :class="'is-' + speakResult" role="status">
                {{ speakResult === 'great' ? $t('Excellent pronunciation!') : speakResult === 'close' ? $t('Close - try once more.') : $t('Not quite. Listen and try again.') }}
                <span v-if="heard" class="ll-muted">“{{ heard }}”</span>
              </p>
              <p v-if="speakError" class="ll-warn">{{ speakError }}</p>
              <button class="ll-btn" @click="nextSpeak">{{ $t('Next word') }} →</button>
            </div>
          </div>
        </div>

        <!-- CONVERSATION -->
        <div v-else-if="tool === 'conversation'" class="ll-chat">
          <div class="ll-chips">
            <button v-for="t in pack.manifest.topics" :key="t.id" class="ll-chip" :class="{ 'is-on': chatTopic === t.id }"
                    @click="chatTopic = t.id; chat = []; startChat()">{{ t.icon }} {{ t.title }}</button>
          </div>
          <div ref="chatBox" class="ll-chat__log" aria-live="polite">
            <div v-for="(m, i) in chat" :key="i" class="ll-msg" :class="'ll-msg--' + m.role">
              <p :dir="dirOf(target)" :lang="target">{{ m.content }}</p>
              <small v-if="m.translation && showTr" :dir="dirOf(native)">{{ m.translation }}</small>
              <small v-if="m.correction" class="ll-fix">✏️ <span :lang="target">{{ m.correction }}</span></small>
              <small v-if="m.tip" class="ll-muted" :dir="dirOf(native)">💡 {{ m.tip }}</small>
              <button v-if="m.role === 'assistant'" class="ll-icon" :aria-label="$t('Listen')" @click="speak(m.content, target)">🔊</button>
            </div>
            <p v-if="chatBusy" class="ll-muted">…</p>
          </div>
          <p v-if="chatError" class="ll-warn" role="alert">{{ chatError }}</p>
          <form class="ll-chat__form" @submit.prevent="sendChat">
            <input v-model="chatInput" :dir="dirOf(target)" :lang="target" :placeholder="$t('Write in the language you are learning…')" maxlength="500">
            <button class="ll-btn ll-btn--primary" :disabled="chatBusy || !chatInput.trim()">{{ $t('Send') }}</button>
          </form>
          <label class="ll-toggle"><input v-model="showTr" type="checkbox"> {{ $t('Show translations') }}</label>
        </div>

        <!-- READING -->
        <div v-else-if="tool === 'reading'" class="ll-reading">
          <p class="ll-muted">{{ readingNote }}</p>
          <p v-if="newsBusy" class="ll-state">{{ $t('Loading articles…') }}</p>
          <p v-if="newsError" class="ll-warn">{{ newsError }}</p>
          <article v-for="a in news" :key="a.id" class="ll-article">
            <img v-if="a.image" :src="a.image" alt="" loading="lazy" referrerpolicy="no-referrer" @error="a.image = ''">
            <div>
              <small class="ll-muted">{{ a.category_label }} · {{ a.source_label }}</small>
              <h3 :dir="dirOf(a.language)" :lang="a.language">{{ a.title }}</h3>
              <p :dir="dirOf(a.language)" :lang="a.language">{{ a.summary }}</p>
              <p v-if="translations[a.id]" class="ll-trans" :dir="dirOf(translateTo(a.language))">{{ translations[a.id] }}</p>
              <div class="ll-row">
                <button class="ll-btn" @click="speak(a.title + '. ' + a.summary, a.language)">🔊 {{ $t('Read aloud') }}</button>
                <button class="ll-btn" :disabled="translating[a.id]" @click="translateArticle(a)">🌐 {{ translating[a.id] ? '…' : $t('Translate') }}</button>
              </div>
            </div>
          </article>
        </div>

        <!-- QUIZ -->
        <div v-else-if="tool === 'quiz'" class="ll-quiz">
          <template v-if="quizIndex < quiz.length">
            <p class="ll-muted">{{ $t('Question {v0} of {v1}', { v0: quizIndex + 1, v1: quiz.length }) }} · {{ quizScore }} ✓</p>
            <div class="ll-qcard">
              <template v-if="quizQ.kind === 'pick-word'">
                <img v-if="quizQ.prompt.image && !broken[quizQ.prompt.id]" :src="quizQ.prompt.image" alt="" @error="broken[quizQ.prompt.id] = true">
                <span v-else class="ll-emoji">{{ quizQ.prompt.emoji }}</span>
                <p>{{ $t('What is this?') }}</p>
              </template>
              <template v-else-if="quizQ.kind === 'pick-translation'">
                <p class="ll-word__target" :dir="dirOf(target)" :lang="target">{{ say(quizQ.prompt, target) }}</p>
                <p>{{ $t('What does it mean?') }}</p>
              </template>
              <template v-else>
                <p class="ll-word__target" :dir="dirOf(target)" :lang="target">{{ say(quizQ.prompt, target) }}</p>
                <p>{{ $t('Choose the picture.') }}</p>
              </template>
            </div>
            <div :class="quizQ.kind === 'pick-picture' ? 'll-pics' : 'll-opts'">
              <button v-for="o in quizQ.options" :key="o.id" :class="[quizQ.kind === 'pick-picture' ? 'll-pic' : 'll-opt', { 'is-right': quizPicked && o.id === quizQ.answer, 'is-wrong': quizPicked === o.id && o.id !== quizQ.answer }]"
                      :disabled="!!quizPicked" @click="pickQuiz(o.id)">
                <template v-if="quizQ.kind === 'pick-picture'"><img v-if="o.image && !broken[o.id]" :src="o.image" alt="" @error="broken[o.id] = true"><span v-else class="ll-emoji">{{ o.emoji }}</span></template>
                <span v-else :dir="dirOf(quizQ.kind === 'pick-translation' ? native : target)">{{ o.label }}</span>
              </button>
            </div>
            <button v-if="quizPicked" class="ll-btn" @click="quizPicked = ''; quizIndex++">{{ $t('Next') }} →</button>
          </template>
          <div v-else class="ll-done">
            <p>🏁 {{ $t('You scored {v0} out of {v1}.', { v0: quizScore, v1: quiz.length }) }}</p>
            <p v-if="quizScore >= Math.ceil(quiz.length * 0.7)">🏆 {{ $t('Level complete! You can move to the next level.') }}</p>
            <button class="ll-btn" @click="newQuiz">{{ $t('Try another quiz') }}</button>
          </div>
        </div>
      </section>
    </template>
    <p v-if="pack" class="ll-foot ll-muted">{{ $t('Content version') }} {{ pack.version }}<span v-if="offline"> · {{ $t('offline copy') }}</span> · {{ $t('Pictures: Microsoft Fluent Emoji (MIT)') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/store/auth';
import { localeId, t } from '@/i18n/runtime';
import { languagesService, errorText, type Lesson } from '@/services/languages.service';
import { newsService, type NewsHeadline } from '@/services/news.service';
import {
    dueQueue, emptyProgress, makeQuestion, makeQuiz, mastered, newsAllowed, recordActivity, review,
    similarity, streak, verdict, LEVEL_IDS, type LangId, type LevelId, type Pack, type Progress, type Question, type Word,
} from '@/utils/languageLearning';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const CURRENT_KEY = 'sfs-lang-current';
const progressKey = (target: string) => `sfs-lang-progress:${target}`;

const pack = ref<Pack | null>(languagesService.cachedPack());
const offline = ref(!!pack.value);
const loading = ref(true);
const loadError = ref('');
const progress = ref<Progress | null>(null);
const motionOk = typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
const broken = reactive<Record<string, boolean>>({});
const showTr = ref(true);

const setupNative = ref<LangId>(localeId.value || 'en');
const setupTarget = ref<LangId>(localeId.value === 'en' ? 'tr' : 'en');
const setupLevel = ref<LevelId>('A1');

async function loadPack() {
    loading.value = true; loadError.value = '';
    try { pack.value = await languagesService.pack(); offline.value = false; }
    catch (e) { if (!pack.value) loadError.value = errorText(e); }
    finally { loading.value = false; }
}

function readJson<T>(key: string): T | null { try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; } catch { return null; } }
function save() {
    if (!progress.value) return;
    try {
        localStorage.setItem(progressKey(progress.value.target), JSON.stringify(progress.value));
        localStorage.setItem(CURRENT_KEY, JSON.stringify({ target: progress.value.target, native: progress.value.native }));
    } catch { /* storage full */ }
}
function openCourse(target: LangId, native: LangId, level?: LevelId) {
    const stored = readJson<Progress>(progressKey(target));
    const p = stored && stored.target === target ? { ...emptyProgress(target, native), ...stored, native } : emptyProgress(target, native);
    if (level) p.level = level;
    if (!LEVEL_IDS.includes(p.level)) p.level = 'A1';
    progress.value = p;
    save();
}
function startCourse() { openCourse(setupTarget.value, setupNative.value, setupLevel.value); }
function changeLanguages() {
    if (progress.value) { setupTarget.value = progress.value.target; setupNative.value = progress.value.native; setupLevel.value = progress.value.level; }
    progress.value = null; go('');
}
function setLevel(id: string) { if (progress.value && LEVEL_IDS.includes(id as LevelId)) { progress.value.level = id as LevelId; save(); } }

const target = computed(() => progress.value?.target || 'en');
const native = computed(() => progress.value?.native || 'en');
const langInfo = (id: string) => pack.value?.manifest.languages.find(l => l.id === id);
const targetInfo = computed(() => langInfo(target.value));
const nativeInfo = computed(() => langInfo(native.value));
const dirOf = (id: string) => (langInfo(id)?.dir === 'rtl' ? 'rtl' : 'ltr');
const say = (w: Word, lang: string) => w.text[lang] || w.text.en || '';
const level = computed(() => pack.value?.levels.find(l => l.id === progress.value?.level));
const allWords = computed(() => Object.values(pack.value?.topics || {}).flat());
const levelTopics = computed(() => {
    const ids = level.value?.topics?.length ? level.value.topics : (pack.value?.manifest.topics || []).map(t => t.id);
    return (pack.value?.manifest.topics || []).filter(t => ids.includes(t.id));
});
const dialogueTopics = computed(() => pack.value?.manifest.topics || []);
const masteredCount = computed(() => mastered(progress.value?.cards || {}));
const streakDays = computed(() => streak(progress.value?.days || [], Date.now()));
const isDone = (key: string) => !!progress.value?.done[`${progress.value?.level}:${key}`] || !!progress.value?.done[key];
function topicMastery(topic: string) {
    const ws = pack.value?.topics[topic] || [];
    const m = ws.filter(w => (progress.value?.cards[w.id]?.box || 0) >= 3).length;
    return t('{v0} of {v1} words mastered', { v0: m, v1: ws.length });
}
function award(xp: number) { if (progress.value) { progress.value = recordActivity(progress.value, xp, Date.now()); save(); } }
function grade(id: string, correct: boolean) {
    if (!progress.value) return;
    progress.value.cards[id] = review(progress.value.cards[id], correct, Date.now());
    award(correct ? 5 : 1);
}

// ---- navigation
const tool = computed(() => String(route.params.tool || ''));
const TITLES: Record<string, string> = {
    objects: 'Object recognition', flashcards: 'Vocabulary review', grammar: 'Grammar & dialogues', phrases: 'Phrases',
    listening: 'Listening', speaking: 'Speaking', conversation: 'Conversation', reading: 'Reading', quiz: 'Level quiz',
};
const toolTitle = computed(() => t(TITLES[tool.value] || 'Learn a language'));
function go(name: string) { router.push(name ? `/languages/${name}` : '/languages'); }

// ---- speech out
let voices: SpeechSynthesisVoice[] = [];
function loadVoices() { try { voices = window.speechSynthesis?.getVoices() || []; } catch { voices = []; } }
let audio: HTMLAudioElement | null = null;
async function speak(text: string, lang: string) {
    if (!text) return;
    const tag = langInfo(lang)?.speech || lang;
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    const voice = voices.find(v => v.lang?.toLowerCase().startsWith(lang.toLowerCase()));
    if (synth && voice) {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice; u.lang = voice.lang; u.rate = 0.9;
        synth.speak(u);
        return;
    }
    if (['ar', 'en', 'zh'].includes(lang)) {
        try {
            const clip = await newsService.speech(text, lang as any, 'female', 1, '', true);
            audio?.pause(); audio = new Audio(clip.url); await audio.play(); return;
        } catch { /* fall through to the platform voice */ }
    }
    if (synth) {
        synth.cancel();
        // No voice assigned: lets the platform match on the language itself.
        const u = new SpeechSynthesisUtterance(text); u.lang = tag; u.rate = 0.9; synth.speak(u);
    }
}

// ---- objects
const topicId = ref('');
const wordIndex = ref(0);
const revealed = ref(false);
const spin = ref(0);
const topicWords = computed(() => pack.value?.topics[topicId.value] || []);
const currentWord = computed(() => topicWords.value[wordIndex.value]);
function openObjects(id?: string) { topicId.value = id || pack.value?.manifest.topics[0]?.id || ''; wordIndex.value = 0; revealed.value = false; go('objects'); }
function stepWord(d: number) {
    const n = topicWords.value.length; if (!n) return;
    wordIndex.value = (wordIndex.value + d + n) % n; revealed.value = false;
}
watch(currentWord, w => { if (w && tool.value === 'objects') speak(say(w, target.value), target.value); });

// ---- flashcards
const queue = ref<string[]>([]);
const flipped = ref(false);
const byId = computed(() => new Map(allWords.value.map(w => [w.id, w])));
const levelWordIds = computed(() => levelTopics.value.flatMap(tp => (pack.value?.topics[tp.id] || []).map(w => w.id)));
const dueCount = computed(() => dueQueue(levelWordIds.value, progress.value?.cards || {}, Date.now(), 999)
    .filter(id => progress.value?.cards[id]).length);
const cardWord = computed(() => byId.value.get(queue.value[0] || ''));
function buildQueue() { queue.value = dueQueue(levelWordIds.value, progress.value?.cards || {}, Date.now(), 15); flipped.value = false; }
function answerCard(correct: boolean) {
    const id = queue.value[0]; if (!id) return;
    grade(id, correct);
    queue.value = correct ? queue.value.slice(1) : [...queue.value.slice(1), id];
    flipped.value = false;
}

// ---- grammar & dialogues
const lesson = ref<Lesson | null>(null);
const lessonBusy = ref(false);
const lessonError = ref('');
const lessonKey = ref('');
const exAnswers = ref<Record<number, string>>({});
async function loadLesson(kind: 'grammar' | 'dialogue', unit: string, topic = '') {
    if (!progress.value) return;
    go('grammar');
    lesson.value = null; lessonError.value = ''; exAnswers.value = {}; lessonBusy.value = true;
    lessonKey.value = `${kind}:${unit}`;
    try { lesson.value = await languagesService.lesson(kind, target.value, native.value, progress.value.level, unit, topic); }
    catch (e) { lessonError.value = errorText(e); }
    finally { lessonBusy.value = false; }
}
const openGrammar = (unit: string) => loadLesson('grammar', unit);
const openDialogue = (topic: string, title: string) => loadLesson('dialogue', topic, title);
function answerExercise(i: number, option: string) {
    exAnswers.value = { ...exAnswers.value, [i]: option };
    if (lesson.value && option === lesson.value.exercises[i]?.answer) award(4);
}
function finishLesson() {
    if (progress.value) { progress.value.done[`${progress.value.level}:${lessonKey.value}`] = Date.now(); award(20); }
    lesson.value = null;
}

// ---- listening
const listenQ = ref<Question | null>(null);
const listenPicked = ref('');
const listenScore = ref(0);
const listenTotal = ref(0);
let listenN = 0;
function nextListen() {
    const pool = levelTopics.value.flatMap(tp => pack.value?.topics[tp.id] || []);
    if (pool.length < 4) return;
    const w = pool[Math.floor(Math.random() * pool.length)];
    listenQ.value = makeQuestion(w, pool, 'pick-picture', target.value, native.value, `listen:${listenN++}:${Date.now()}`);
    listenPicked.value = '';
    speak(say(w, target.value), target.value);
}
function pickListen(id: string) {
    listenPicked.value = id; listenTotal.value++;
    const ok = id === listenQ.value?.answer; if (ok) listenScore.value++;
    if (listenQ.value) grade(listenQ.value.answer, ok);
}

// ---- speaking
const speakWord = ref<Word | null>(null);
const heard = ref('');
const speakResult = ref<'' | 'great' | 'close' | 'retry'>('');
const speakError = ref('');
const recording = ref(false);
function nextSpeak() {
    const pool = levelTopics.value.flatMap(tp => pack.value?.topics[tp.id] || []);
    speakWord.value = pool[Math.floor(Math.random() * pool.length)] || null;
    heard.value = ''; speakResult.value = ''; speakError.value = '';
}
function checkSpeech() {
    if (!speakWord.value || !heard.value.trim()) return;
    speakResult.value = verdict(similarity(heard.value, say(speakWord.value, target.value)));
    grade(speakWord.value.id, speakResult.value !== 'retry');
}
async function recordSpeech() {
    speakError.value = ''; heard.value = ''; speakResult.value = '';
    const Rec: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (Rec) {
        try {
            const r = new Rec();
            r.lang = langInfo(target.value)?.speech || target.value; r.maxAlternatives = 3; r.interimResults = false;
            recording.value = true;
            r.onresult = (ev: any) => {
                const alts = Array.from(ev.results[0] || []).map((a: any) => String(a.transcript || ''));
                const want = speakWord.value ? say(speakWord.value, target.value) : '';
                heard.value = alts.sort((a, b) => similarity(b, want) - similarity(a, want))[0] || '';
                checkSpeech();
            };
            r.onerror = () => { recording.value = false; recordWithServer(); };
            r.onend = () => { recording.value = false; };
            r.start();
            return;
        } catch { recording.value = false; }
    }
    recordWithServer();
}
async function recordWithServer() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        speakError.value = t('Voice input is not available in this browser. Type what you said instead.'); return;
    }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { speakError.value = t('Allow the microphone to practise speaking.'); return; }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
        stream.getTracks().forEach(tr => tr.stop());
        try {
            heard.value = await languagesService.transcribe(String(auth.user?.id || ''), new Blob(chunks, { type: 'audio/webm' }), target.value);
            checkSpeech();
        } catch (e) { speakError.value = errorText(e); }
        finally { recording.value = false; }
    };
    recording.value = true; rec.start();
    setTimeout(() => rec.state !== 'inactive' && rec.stop(), 3000);
}

// ---- conversation
interface ChatMsg { role: 'user' | 'assistant'; content: string; translation?: string; correction?: string; tip?: string }
const chat = ref<ChatMsg[]>([]);
const chatInput = ref('');
const chatBusy = ref(false);
const chatError = ref('');
const chatTopic = ref('daily-life');
const chatBox = ref<HTMLElement | null>(null);
async function turn() {
    if (!progress.value) return;
    chatBusy.value = true; chatError.value = '';
    try {
        const r = await languagesService.tutor(target.value, native.value, progress.value.level, chatTopic.value,
            chat.value.map(m => ({ role: m.role, content: m.content })));
        const last = [...chat.value].reverse().find(m => m.role === 'user');
        if (last && r.correction && r.correction !== last.content) last.correction = r.correction;
        if (last && r.tip) last.tip = r.tip;
        chat.value.push({ role: 'assistant', content: r.reply, translation: r.translation });
        award(3);
    } catch (e) { chatError.value = errorText(e); }
    finally { chatBusy.value = false; await nextTick(); chatBox.value?.scrollTo({ top: chatBox.value.scrollHeight }); }
}
function startChat() { if (!chat.value.length) turn(); }
function sendChat() {
    const text = chatInput.value.trim(); if (!text || chatBusy.value) return;
    chat.value.push({ role: 'user', content: text }); chatInput.value = ''; turn();
}

// ---- reading (news, never politics)
const news = ref<NewsHeadline[]>([]);
const newsBusy = ref(false);
const newsError = ref('');
const translations = reactive<Record<string, string>>({});
const translating = reactive<Record<string, boolean>>({});
const newsLang = computed(() => (['ar', 'en', 'zh'].includes(target.value) ? target.value : 'en'));
const readingNote = computed(() => newsLang.value === target.value
    ? t('Real headlines from SelfStudy News, filtered to sport, technology, travel, science and culture.')
    : t('News is published in English, Arabic and Chinese. Translate any article into the language you are learning.'));
const translateTo = (articleLang: string) => (articleLang === target.value ? native.value : target.value);
async function loadNews() {
    newsBusy.value = true; newsError.value = '';
    try {
        const rules = pack.value?.manifest.news || { allow: [], deny: [] };
        const list = await newsService.headlines(newsLang.value as any, 80);
        news.value = list.filter(h => newsAllowed(h.category, h.category_label, rules) && h.summary).slice(0, 12);
        if (!news.value.length) newsError.value = t('No suitable articles right now. Try again later.');
    } catch (e) { newsError.value = errorText(e); }
    finally { newsBusy.value = false; }
}
async function translateArticle(a: NewsHeadline) {
    if (translations[a.id]) { delete translations[a.id]; return; }
    translating[a.id] = true;
    try { translations[a.id] = await languagesService.translate(`${a.title}\n${a.summary}`, a.language as LangId, translateTo(a.language)); }
    catch (e) { translations[a.id] = errorText(e); }
    finally { translating[a.id] = false; }
}

// ---- quiz
const quiz = ref<Question[]>([]);
const quizIndex = ref(0);
const quizScore = ref(0);
const quizPicked = ref('');
const quizQ = computed(() => quiz.value[quizIndex.value]);
function newQuiz() {
    const pool = levelTopics.value.flatMap(tp => pack.value?.topics[tp.id] || []);
    quiz.value = makeQuiz(pool, target.value, native.value, `quiz:${Date.now()}`, 10);
    quizIndex.value = 0; quizScore.value = 0; quizPicked.value = '';
}
function pickQuiz(id: string) {
    quizPicked.value = id;
    const ok = id === quizQ.value?.answer; if (ok) quizScore.value++;
    if (quizQ.value) grade(quizQ.value.answer, ok);
    if (quizIndex.value === quiz.value.length - 1 && progress.value && quizScore.value >= Math.ceil(quiz.value.length * 0.7)) {
        progress.value.done[`quiz:${progress.value.level}`] = Date.now(); award(50);
    }
}

function enterTool(name: string) {
    if (!progress.value) return;
    if (name === 'flashcards') buildQueue();
    else if (name === 'listening' && !listenQ.value) nextListen();
    else if (name === 'speaking' && !speakWord.value) nextSpeak();
    else if (name === 'conversation') startChat();
    else if (name === 'reading' && !news.value.length) loadNews();
    else if (name === 'quiz') newQuiz();
    else if (name === 'objects' && !topicId.value) topicId.value = levelTopics.value[0]?.id || '';
}
watch(tool, enterTool);

onMounted(async () => {
    loadVoices();
    try { window.speechSynthesis?.addEventListener?.('voiceschanged', loadVoices); } catch { /* none */ }
    const current = readJson<{ target: string; native: string }>(CURRENT_KEY);
    await loadPack();
    if (current && pack.value?.manifest.languages.some(l => l.id === current.target)) openCourse(current.target, current.native);
    if (tool.value && !progress.value) router.replace('/languages');
    else enterTool(tool.value);
});
</script>

<style scoped>
.ll { --ll-gap: clamp(0.75rem, 2vw, 1.25rem); max-width: 72rem; margin: 0 auto; padding: var(--ll-gap); display: grid; gap: var(--ll-gap); min-width: 0; }
.ll * { min-width: 0; }
.ll-state { padding: 2rem; text-align: center; color: var(--sfs-text-muted, #94a3b8); }
.ll-state--error { color: var(--sfs-danger-text, #f87171); }
.ll-hero h1 { margin: 0 0 0.25rem; font-size: clamp(1.5rem, 4vw, 2.25rem); color: var(--sfs-text, #f1f5f9); }
.ll-hero p, .ll-muted { color: var(--sfs-text-muted, #94a3b8); }
.ll-muted { font-size: 0.9rem; }
.ll-h2 { margin: 0.5rem 0; font-size: 1.15rem; color: var(--sfs-text, #f1f5f9); }
.ll-setup, .ll-hub, .ll-panel { display: grid; gap: var(--ll-gap); }
.ll-setup__grid { display: grid; gap: var(--ll-gap); grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); }
.ll-field { display: grid; gap: 0.35rem; color: var(--sfs-text, #f1f5f9); font-weight: 600; }
.ll-field--inline { font-weight: 400; font-size: 0.9rem; }
.ll-field select, .ll-field input, .ll-bar select, .ll-chat__form input {
  width: 100%; padding: 0.65rem 0.75rem; border-radius: 0.6rem; font-size: 1rem;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); color: var(--sfs-text, #f1f5f9);
}
.ll-levels, .ll-tools { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr)); }
.ll-level, .ll-tool, .ll-step, .ll-item, .ll-tm {
  display: grid; gap: 0.25rem; text-align: start; padding: 0.9rem 1rem; border-radius: 0.9rem; cursor: pointer;
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08);
  color: var(--sfs-text, #f1f5f9); font: inherit; text-decoration: none; transition: transform 0.15s, border-color 0.15s;
}
.ll-level:hover, .ll-tool:hover, .ll-step:hover, .ll-item:hover, .ll-tm:hover { border-color: var(--sfs-accent, #667eea); transform: translateY(-2px); }
.ll-level.is-on { border-color: var(--sfs-accent, #667eea); box-shadow: 0 0 0 2px var(--sfs-accent, #667eea) inset; }
.ll-level strong { font-size: 1.4rem; color: var(--sfs-accent-text, #a5b4fc); }
.ll-level small, .ll-tool small, .ll-step small, .ll-tm small { color: var(--sfs-text-muted, #94a3b8); font-size: 0.85rem; }
.ll-tool span:first-child { font-size: 1.8rem; }
.ll-tm { grid-template-columns: auto 1fr; align-items: center; gap: 1rem; }
.ll-tm > span:first-child { font-size: 2rem; }
.ll-tm strong, .ll-tm small { display: block; }
.ll-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: max(2.75rem, 44px); padding: 0.55rem 1rem;
  border-radius: 0.65rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1);
  color: var(--sfs-text, #f1f5f9); font: inherit; font-weight: 600; cursor: pointer;
}
.ll-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.ll-btn--primary { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.ll-btn--ok { background: var(--sfs-success, #10b981); color: var(--sfs-on-success, #062); border-color: transparent; }
.ll-btn--ghost { background: transparent; }
.ll-big { font-size: 1.15rem; padding: 0.9rem 1.5rem; justify-self: center; }
.ll-warn { color: var(--sfs-warning-text, #fbbf24); }
.ll-bar { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; justify-content: space-between; padding: 0.75rem 1rem;
  border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12); }
.ll-bar__lang { display: flex; gap: 0.5rem; align-items: baseline; flex-wrap: wrap; }
.ll-badge { font-size: 1.25rem; font-weight: 700; color: var(--sfs-accent-text, #a5b4fc); }
.ll-bar__level select { min-width: 10rem; }
.ll-stats { display: flex; gap: 1rem; flex-wrap: wrap; color: var(--sfs-text, #f1f5f9); font-weight: 600; }
.ll-steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.6rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); }
.ll-step { grid-template-columns: auto 1fr; align-items: center; gap: 0.75rem; width: 100%; }
.ll-step__icon { font-size: 1.6rem; }
.ll-step strong, .ll-step small { display: block; }
.ll-panel__head { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; }
.ll-panel__head h2 { margin: 0; color: var(--sfs-text, #f1f5f9); }
.ll-chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.ll-chip { padding: 0.4rem 0.8rem; border-radius: 999px; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); color: var(--sfs-text, #f1f5f9); font: inherit; cursor: pointer; }
.ll-chip.is-on { background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); border-color: transparent; }
.ll-row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; justify-content: center; }

/* ---- the 3D object stage ---- */
.ll-stage-wrap { display: grid; gap: var(--ll-gap); grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); align-items: center; }
.ll-stage { position: relative; aspect-ratio: 1; max-width: 26rem; width: 100%; justify-self: center; perspective: 900px; cursor: pointer;
  border-radius: 1.5rem; overflow: hidden; background: radial-gradient(circle at 50% 35%, rgb(var(--sfs-tint-rgb, 255 255 255) / 0.18), rgb(var(--sfs-tint-rgb, 255 255 255) / 0.03) 70%); }
.ll-stage--small { max-width: 16rem; }
.ll-stage__light { position: absolute; inset: -20% 20% 40%; background: radial-gradient(ellipse at center, rgb(255 255 255 / 0.22), transparent 70%); pointer-events: none; }
.ll-stage__obj { position: absolute; inset: 12% 12% 20%; display: grid; place-items: center; transform-style: preserve-3d;
  transform: rotateY(calc(var(--spin, 0) * 360deg)); transition: transform 0.9s cubic-bezier(.2,.8,.2,1); }
.ll-stage__obj img { width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 18px 18px rgb(0 0 0 / 0.35)); }
.ll-stage__shadow { position: absolute; left: 30%; right: 30%; bottom: 10%; height: 6%; border-radius: 50%; background: rgb(0 0 0 / 0.35); filter: blur(6px); }
.ll-emoji { font-size: clamp(5rem, 22vw, 10rem); line-height: 1; filter: drop-shadow(0 14px 14px rgb(0 0 0 / 0.35)); }
.ll--motion .ll-stage__obj img, .ll--motion .ll-stage__obj .ll-emoji { animation: ll-float 4s ease-in-out infinite; }
.ll--motion .ll-stage__shadow { animation: ll-shadow 4s ease-in-out infinite; }
.ll--motion .ll-stage { animation: ll-enter 0.5s ease-out; }
@keyframes ll-float { 0%, 100% { transform: translateY(0) rotateZ(-2deg) rotateY(-12deg); } 50% { transform: translateY(-6%) rotateZ(2deg) rotateY(12deg); } }
@keyframes ll-shadow { 0%, 100% { transform: scaleX(1); opacity: 0.9; } 50% { transform: scaleX(0.75); opacity: 0.5; } }
@keyframes ll-enter { from { transform: scale(0.85) rotateY(-30deg); opacity: 0; } to { transform: none; opacity: 1; } }
.ll-word { display: grid; gap: 0.75rem; text-align: center; }
.ll-word__target { margin: 0; font-size: clamp(2rem, 6vw, 3.25rem); font-weight: 800; color: var(--sfs-text, #f1f5f9); unicode-bidi: plaintext; }
.ll-word__native { margin: 0; font-size: 1.4rem; color: var(--sfs-accent-text, #a5b4fc); unicode-bidi: plaintext; }

/* ---- flashcard ---- */
.ll-cards, .ll-quiz, .ll-speak, .ll-grammar, .ll-phrases, .ll-reading, .ll-objects { display: grid; gap: var(--ll-gap); }
.ll-flash { position: relative; justify-self: center; width: min(100%, 22rem); aspect-ratio: 3 / 4; perspective: 1000px; border: 0; background: none; cursor: pointer; padding: 0; }
.ll-flash__face { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: 1rem; padding: 1rem; border-radius: 1.25rem; backface-visibility: hidden;
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18); color: var(--sfs-text, #f1f5f9); transition: transform 0.5s; }
.ll-flash__face img { width: 70%; }
.ll-flash__back { transform: rotateY(180deg); font-size: 1.3rem; }
.ll-flash__back strong { font-size: 2.2rem; }
.ll-flash.is-flipped .ll-flash__face { transform: rotateY(180deg); }
.ll-flash.is-flipped .ll-flash__back { transform: rotateY(360deg); }
.ll-done { text-align: center; font-size: 1.2rem; color: var(--sfs-text, #f1f5f9); }

/* ---- lists, lessons ---- */
.ll-list { display: grid; gap: 0.5rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr)); }
.ll-item { grid-template-columns: auto 1fr; gap: 0.6rem; }
.ll-grammar h3, .ll-lesson h3, .ll-lesson h4 { color: var(--sfs-text, #f1f5f9); margin: 0.25rem 0; }
.ll-lesson { display: grid; gap: 1rem; padding: clamp(0.75rem, 2vw, 1.5rem); border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.07); }
.ll-explain { white-space: pre-line; line-height: 1.7; color: var(--sfs-text, #f1f5f9); margin: 0; }
.ll-examples, .ll-dialogue { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.ll-examples li, .ll-dialogue li { display: flex; gap: 0.6rem; align-items: flex-start; padding: 0.6rem 0.75rem; border-radius: 0.7rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); color: var(--sfs-text, #f1f5f9); }
.ll-examples span, .ll-say { display: grid; gap: 0.2rem; flex: 1; }
.ll-examples small, .ll-say small, .ll-msg small { color: var(--sfs-text-muted, #94a3b8); }
.ll-examples em { font-size: 0.85rem; color: var(--sfs-accent-text, #a5b4fc); }
.ll-who { font-weight: 800; color: var(--sfs-accent-text, #a5b4fc); }
.ll-who-b { flex-direction: row-reverse; text-align: end; }
.ll-icon { border: 0; background: none; cursor: pointer; font-size: 1.2rem; min-width: 44px; min-height: 44px; }
.ll-toggle { display: flex; gap: 0.5rem; align-items: center; color: var(--sfs-text-muted, #94a3b8); }
.ll-vocab { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.ll-q { display: grid; gap: 0.4rem; color: var(--sfs-text, #f1f5f9); }
.ll-q p { margin: 0; }
.ll-opts { display: grid; gap: 0.5rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); }
.ll-opt, .ll-pic { padding: 0.75rem; border-radius: 0.7rem; border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.18);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.07); color: var(--sfs-text, #f1f5f9); font: inherit; cursor: pointer; overflow-wrap: anywhere; }
.ll-opt.is-right, .ll-pic.is-right { border-color: var(--sfs-success, #10b981); box-shadow: 0 0 0 2px var(--sfs-success, #10b981) inset; }
.ll-opt.is-wrong, .ll-pic.is-wrong { border-color: var(--sfs-danger, #ef4444); box-shadow: 0 0 0 2px var(--sfs-danger, #ef4444) inset; }
.ll-pics { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(min(45%, 9rem), 1fr)); }
.ll-pic { display: grid; place-items: center; aspect-ratio: 1; gap: 0.25rem; }
.ll-pic img { width: 75%; }
.ll-pic .ll-emoji { font-size: clamp(3rem, 10vw, 5rem); }
.ll-qcard { display: grid; place-items: center; gap: 0.5rem; text-align: center; color: var(--sfs-text, #f1f5f9); }
.ll-qcard img { width: min(12rem, 50vw); }
.ll-result { text-align: center; font-weight: 700; }
.ll-result.is-great { color: var(--sfs-success-text, #34d399); }
.ll-result.is-close { color: var(--sfs-warning-text, #fbbf24); }
.ll-result.is-retry { color: var(--sfs-danger-text, #f87171); }

/* ---- chat ---- */
.ll-chat { display: grid; gap: 0.75rem; }
.ll-chat__log { display: grid; gap: 0.6rem; max-height: min(60dvh, 34rem); overflow-y: auto; padding: 0.75rem; border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05); align-content: start; }
.ll-msg { display: grid; gap: 0.25rem; max-width: min(85%, 38rem); padding: 0.6rem 0.85rem; border-radius: 0.9rem; color: var(--sfs-text, #f1f5f9); }
.ll-msg p { margin: 0; unicode-bidi: plaintext; }
.ll-msg--assistant { justify-self: start; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); }
.ll-msg--user { justify-self: end; background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.25); }
.ll-fix { color: var(--sfs-warning-text, #fbbf24) !important; }
.ll-chat__form { display: flex; gap: 0.5rem; }
.ll-chat__form input { flex: 1; }

/* ---- reading ---- */
.ll-article { display: grid; gap: 0.75rem; grid-template-columns: minmax(0, 9rem) minmax(0, 1fr); padding: 0.75rem; border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.07); color: var(--sfs-text, #f1f5f9); }
.ll-article img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 0.6rem; }
.ll-article h3 { margin: 0.25rem 0; font-size: 1.1rem; unicode-bidi: plaintext; }
.ll-article p { margin: 0 0 0.5rem; line-height: 1.6; unicode-bidi: plaintext; }
.ll-article .ll-row { justify-content: flex-start; }
.ll-trans { padding: 0.5rem 0.75rem; border-inline-start: 3px solid var(--sfs-accent, #667eea); color: var(--sfs-accent-text, #a5b4fc); }
@media (max-width: 560px) { .ll-article { grid-template-columns: minmax(0, 1fr); } .ll-bar { justify-content: flex-start; } }
.ll-foot { text-align: center; font-size: 0.8rem; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
@media (prefers-reduced-motion: reduce) { .ll-stage__obj, .ll-flash__face, .ll-level, .ll-tool { transition: none; } }
</style>
