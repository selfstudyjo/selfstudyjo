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
      <header class="ll-hero ll-hero--setup">
        <div class="ll-hero__art" aria-hidden="true"><span>A</span><span>あ</span><span>ع</span><span>Ж</span></div>
        <div>
          <h1>{{ $t('Learn a language') }}</h1>
          <p>{{ $t('Pick the language you speak and the one you want to learn. Every lesson can be translated into your language at any time.') }}</p>
        </div>
      </header>
      <label class="ll-field ll-field--narrow">
        <span>{{ $t('I speak') }}</span>
        <select v-model="setupNative">
          <option v-for="l in pack.manifest.languages" :key="l.id" :value="l.id">{{ l.native_name }} · {{ l.name }}</option>
        </select>
      </label>
      <h2 class="ll-h2">{{ $t('I want to learn') }}</h2>
      <div class="ll-langs">
        <div v-for="l in pack.manifest.languages" :key="l.id" class="ll-lang" :class="{ 'is-on': setupTarget === l.id, 'is-off': l.id === setupNative }">
          <button class="ll-lang__pick" :disabled="l.id === setupNative" :aria-pressed="setupTarget === l.id" @click="setupTarget = l.id">
            <span class="ll-lang__glyph" :style="{ '--h': hueOf(l.id) }" aria-hidden="true">{{ glyphOf(l) }}</span>
            <strong :lang="l.id">{{ l.native_name }}</strong><small>{{ l.name }}</small>
            <small v-if="logRow(l.id)?.status === 'studying'" class="ll-lang__tag">{{ $t('Studying') }} · {{ logRow(l.id)?.percent }}%</small>
          </button>
          <button class="ll-lang__plan" :class="{ 'is-on': planned.includes(l.id) }" :aria-pressed="planned.includes(l.id)"
                  :title="$t('Plan to learn')" :aria-label="$t('Plan to learn')" @click="togglePlan(l.id)">★</button>
        </div>
      </div>
      <h2 class="ll-h2">{{ $t('Your level') }}</h2>
      <div class="ll-levels">
        <button v-for="lv in pack.levels" :key="lv.id" class="ll-level" :class="{ 'is-on': setupLevel === lv.id }"
                :aria-pressed="setupLevel === lv.id" @click="setupLevel = lv.id">
          <strong>{{ lv.id }}</strong><span>{{ lv.title }}</span><small>{{ lv.summary }}</small>
        </button>
      </div>
      <p v-if="setupTarget === setupNative" class="ll-warn">{{ $t('Choose two different languages.') }}</p>
      <button class="ll-btn ll-btn--primary ll-btn--big" :disabled="setupTarget === setupNative" @click="startCourse">🚀 {{ $t('Start learning') }}</button>
    </section>

    <!-- ======== the course ======== -->
    <template v-else>
      <header class="ll-bar">
        <div class="ll-bar__lang">
          <span class="ll-lang__glyph ll-lang__glyph--sm" :style="{ '--h': hueOf(target) }" aria-hidden="true">{{ targetInfo ? glyphOf(targetInfo) : '' }}</span>
          <span><strong :lang="target">{{ targetInfo?.native_name }}</strong>
            <small class="ll-muted">{{ $t('from') }} {{ nativeInfo?.native_name }}</small></span>
        </div>
        <div class="ll-xp" :title="$t('Experience points')">
          <span class="ll-xp__lvl">{{ $t('Rank {v0}', { v0: rank.n }) }}</span>
          <span class="ll-xp__bar"><span :style="{ inlineSize: rank.pct + '%' }" /></span>
          <small>{{ progress.xp }} XP</small>
        </div>
        <div class="ll-stats">
          <span :title="$t('Days in a row')"><Flame :size="16" /> {{ streakDays }}</span>
          <span :title="$t('Words mastered')"><Brain :size="16" /> {{ masteredCount }}</span>
          <span :title="$t('Milestones earned')"><Award :size="16" /> {{ earnedCount }}/{{ badges.length }}</span>
        </div>
        <button class="ll-btn ll-btn--ghost" @click="go('log')"><Languages :size="16" /> {{ $t('My languages') }}</button>
      </header>

      <!-- hub -->
      <section v-if="!tool" class="ll-hub">
        <nav class="ll-ltabs" :aria-label="$t('Level')">
          <button v-for="lv in pack.levels" :key="lv.id" class="ll-ltab" :class="{ 'is-on': progress.level === lv.id, 'is-done': levelDone(lv.id) }"
                  :aria-current="progress.level === lv.id ? 'step' : undefined" @click="setLevel(lv.id)">
            <span class="ll-ltab__ring" :style="{ '--v': levelPct(lv.id) }"><b>{{ lv.id }}</b></span>
            <small>{{ levelDone(lv.id) ? '✓ ' : '' }}{{ lv.title }}</small>
          </button>
        </nav>

        <div class="ll-grid2">
          <article class="ll-card ll-continue">
            <p class="ll-kicker">{{ level?.id }} · {{ level?.title }} · {{ levelPct(progress.level) }}%</p>
            <template v-if="nextStage">
              <h2>{{ $t('Next up') }}: {{ stageLabel(nextStage) }}</h2>
              <p class="ll-muted">{{ stageHint(nextStage) }}</p>
              <button class="ll-btn ll-btn--primary ll-btn--big" @click="openStage(nextStage)"><Play :size="16" /> {{ $t('Continue') }} <small>+{{ nextStage.xp }} XP</small></button>
            </template>
            <template v-else>
              <h2>🏆 {{ $t('Level {v0} complete!', { v0: progress.level }) }}</h2>
              <p class="ll-muted">{{ $t('Move to the next level, or keep practising with a live conversation.') }}</p>
              <button v-if="nextLevel" class="ll-btn ll-btn--primary" @click="setLevel(nextLevel)">{{ $t('Go to {v0}', { v0: nextLevel }) }} →</button>
            </template>
          </article>
          <article class="ll-card ll-live-cta">
            <div class="ll-live-cta__orb" aria-hidden="true"><Mic :size="28" /></div>
            <div>
              <h2>{{ $t('Talk with AI') }}</h2>
              <p class="ll-muted">{{ $t('A live voice conversation on any topic, with a report on your strengths and what to improve.') }}</p>
              <div class="ll-row">
                <button class="ll-btn ll-btn--primary" @click="openTalk('')">🎙️ {{ $t('Start a conversation') }}</button>
                <button class="ll-btn" @click="go('test')">🎖️ {{ $t('Speaking test') }}</button>
              </div>
            </div>
          </article>
        </div>

        <h2 class="ll-h2">{{ $t('Your path') }} · {{ level?.id }}</h2>
        <ol class="ll-path2">
          <li v-for="(s, i) in stages" :key="s.key" class="ll-node" :class="'is-' + stageState[i]" :style="{ '--i': i }">
            <button class="ll-node__btn" :aria-disabled="stageState[i] === 'locked'" @click="openStage(s, stageState[i])">
              <span class="ll-node__icon" :class="'k-' + s.kind">
                <Lock v-if="stageState[i] === 'locked'" :size="20" />
                <Check v-else-if="stageState[i] === 'done'" :size="22" />
                <span v-else-if="s.icon && (s.kind === 'words')">{{ s.icon }}</span>
                <component :is="kindIcon(s.kind)" v-else :size="22" />
              </span>
              <span class="ll-node__text">
                <small>{{ kindLabel(s.kind) }}</small>
                <strong>{{ stageLabel(s) }}</strong>
                <small v-if="s.kind === 'words'" class="ll-muted">{{ $t('{v0} of {v1} words learned', wordsLearned(s.ref)) }}</small>
                <small v-else-if="stageState[i] === 'current'" class="ll-node__now">{{ $t('You are here') }} · +{{ s.xp }} XP</small>
              </span>
            </button>
            <button v-if="s.kind === 'words' || s.kind === 'grammar' || s.kind === 'dialogue'" class="ll-node__film"
                    :disabled="episodeBusy" :aria-label="$t('Watch the episode') + ': ' + stageLabel(s)" @click="watchStage(s)">
              🎬 <span>{{ $t('Watch the episode') }}</span>
            </button>
          </li>
        </ol>
        <p v-if="episodeBusy" class="ll-state" role="status">🎬 {{ $t('Preparing your episode…') }}</p>

        <h2 class="ll-h2">{{ $t('Practice tools') }}</h2>
        <div class="ll-tools">
          <button class="ll-tool" style="--h: 210" @click="go('flashcards')"><span class="ll-tool__ic"><Layers :size="22" /></span><strong>{{ $t('Vocabulary review') }}</strong><small>{{ $t('{v0} words to review today', { v0: dueCount }) }}</small></button>
          <button class="ll-tool" style="--h: 150" @click="openObjects(levelTopics[0]?.id)"><span class="ll-tool__ic"><Shapes :size="22" /></span><strong>{{ $t('Object recognition') }}</strong><small>{{ $t('See a realistic object, hear its name and reveal the translation.') }}</small></button>
          <button class="ll-tool" style="--h: 260" @click="go('grammar')"><span class="ll-tool__ic"><BookOpen :size="22" /></span><strong>{{ $t('Grammar & dialogues') }}</strong><small>{{ $t('An AI teacher explains each point in your language.') }}</small></button>
          <button class="ll-tool" style="--h: 30" @click="go('phrases')"><span class="ll-tool__ic"><Quote :size="22" /></span><strong>{{ $t('Phrases') }}</strong><small>{{ $t('The sentences you need on day one.') }}</small></button>
          <button class="ll-tool" style="--h: 190" @click="go('listening')"><span class="ll-tool__ic"><Headphones :size="22" /></span><strong>{{ $t('Listening') }}</strong><small>{{ $t('Hear a word and pick the picture.') }}</small></button>
          <button class="ll-tool" style="--h: 340" @click="go('speaking')"><span class="ll-tool__ic"><AudioLines :size="22" /></span><strong>{{ $t('Pronunciation') }}</strong><small>{{ $t('Say the word and check your pronunciation.') }}</small></button>
          <button class="ll-tool" style="--h: 280" @click="go('conversation')"><span class="ll-tool__ic"><MessagesSquare :size="22" /></span><strong>{{ $t('Text chat') }}</strong><small>{{ $t('Chat with an AI partner at your level.') }}</small></button>
          <button class="ll-tool" style="--h: 100" @click="go('reading')"><span class="ll-tool__ic"><Newspaper :size="22" /></span><strong>{{ $t('Reading') }}</strong><small>{{ $t('Short news on sport, technology and travel. Never politics.') }}</small></button>
          <button v-if="levelHasWords" class="ll-tool" style="--h: 45" @click="go('quiz')"><span class="ll-tool__ic"><Trophy :size="22" /></span><strong>{{ $t('Level quiz') }}</strong><small>{{ $t('Mixed questions to finish a level.') }}</small></button>
        </div>

        <div class="ll-grid2">
          <article class="ll-card">
            <div class="ll-card__head"><h2>{{ $t('Milestones') }}</h2><small class="ll-muted">{{ earnedCount }}/{{ badges.length }}</small></div>
            <ul class="ll-badges">
              <li v-for="b in badges" :key="b.id" class="ll-badge2" :class="{ 'is-earned': b.earned }" :title="$t(b.note)">
                <span aria-hidden="true">{{ b.icon }}</span><strong>{{ $t(b.title) }}</strong><small>{{ $t(b.note) }}</small>
              </li>
            </ul>
          </article>
          <article class="ll-card">
            <div class="ll-card__head"><h2>{{ $t('Recent reports') }}</h2>
              <button v-if="sessions.length" class="ll-link" @click="go('reports')">{{ $t('All reports') }} →</button></div>
            <p v-if="!sessions.length" class="ll-muted">{{ $t('Finish a live conversation or a speaking test to see your first report here.') }}</p>
            <ul class="ll-reports">
              <li v-for="s in sessions.slice(0, 4)" :key="s.id">
                <button class="ll-report-row" @click="openReport(s.id)">
                  <span class="ll-report-row__score" :class="'b-' + band(s.report.score)">{{ s.report.score }}</span>
                  <span><strong>{{ s.mode === 'test' ? $t('Speaking test') : $t('Live conversation') }}</strong>
                    <small class="ll-muted">{{ s.topic }} · {{ s.level }} · {{ dateOf(s.at) }}</small></span>
                </button>
              </li>
            </ul>
          </article>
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

        <!-- LIVE CONVERSATION / SPEAKING TEST -->
        <LiveTalk v-if="tool === 'talk' || tool === 'test'" :key="tool + talkSeed" :mode="tool === 'test' ? 'test' : 'talk'"
                  :target="target" :native="native" :level="progress.level" :speech-tag="targetInfo?.speech || target"
                  :dir-target="dirOf(target)" :dir-native="dirOf(native)" :user-id="String(auth.user?.id || '')"
                  :topics="talkTopics" :initial-topic="talkTopic" @finish="onSession" @close="go('')" @turn="award(2)" />

        <!-- REPORTS -->
        <div v-else-if="tool === 'reports'" class="ll-reports-panel">
          <p v-if="!sessions.length" class="ll-muted">{{ $t('Finish a live conversation or a speaking test to see your first report here.') }}</p>
          <div v-if="testScores.length" class="ll-card">
            <h3>{{ $t('Speaking test scores') }}</h3>
            <div class="ll-spark" role="img" :aria-label="$t('Speaking test scores')">
              <span v-for="(v, i) in testScores" :key="i" :style="{ blockSize: Math.max(6, v) + '%' }" :title="String(v)"><b>{{ v }}</b></span>
            </div>
          </div>
          <details v-for="s in sessions" :key="s.id" class="ll-report-item" :open="s.id === openReportId">
            <summary>
              <span class="ll-report-row__score" :class="'b-' + band(s.report.score)">{{ s.report.score }}</span>
              <span><strong>{{ s.mode === 'test' ? $t('Speaking test') : $t('Live conversation') }}</strong>
                <small class="ll-muted">{{ s.topic }} · {{ s.level }} · {{ dateOf(s.at) }}</small></span>
            </summary>
            <TalkReport :report="s.report" :mode="s.mode" :topic="s.topic" :seconds="s.seconds" :transcript="s.transcript"
                        :target="target" :dir-target="dirOf(target)" :dir-native="dirOf(native)" />
          </details>
        </div>

        <!-- LANGUAGE LOG -->
        <div v-else-if="tool === 'log'" class="ll-log">
          <p class="ll-muted">{{ $t('Every language you study keeps its own path, progress and reports on this device.') }}</p>
          <ul class="ll-log__list">
            <li v-for="r in langLog" :key="r.target" class="ll-log__row" :class="{ 'is-current': r.target === target }">
              <span class="ll-lang__glyph ll-lang__glyph--sm" :style="{ '--h': hueOf(r.target) }" aria-hidden="true">{{ langInfo(r.target) ? glyphOf(langInfo(r.target)!) : '' }}</span>
              <span class="ll-log__name"><strong :lang="r.target">{{ langInfo(r.target)?.native_name }}</strong>
                <small class="ll-muted">{{ r.status === 'planned' ? $t('Planned') : $t('Level {v0} · {v1} XP · last studied {v2}', { v0: r.level, v1: r.xp, v2: r.lastDay || '-' }) }}</small></span>
              <span v-if="r.status === 'studying'" class="ll-log__meter"><span :style="{ inlineSize: r.percent + '%' }" /></span>
              <span v-if="r.status === 'studying'" class="ll-log__pct">{{ r.percent }}%</span>
              <button v-if="r.target !== target" class="ll-btn" @click="switchTo(r.target, r.native)">{{ r.status === 'planned' ? $t('Start') : $t('Open') }}</button>
              <span v-else class="ll-chip is-on">{{ $t('Current') }}</span>
            </li>
          </ul>
          <button class="ll-btn ll-btn--primary" @click="changeLanguages">＋ {{ $t('Learn another language') }}</button>
        </div>

        <!-- OBJECT RECOGNITION -->
        <div v-else-if="tool === 'objects'" class="ll-objects">
          <button class="ll-btn ll-btn--primary ll-film-cta" :disabled="episodeBusy" @click="watchTopic(topicId)">🎬 {{ $t('Watch the episode') }}</button>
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
            <div class="ll-row">
              <button class="ll-btn ll-btn--ghost" @click="lesson = null">← {{ $t('All lessons') }}</button>
              <button class="ll-btn ll-btn--primary" @click="watchLesson">🎬 {{ $t('Watch the episode') }}</button>
            </div>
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
    <Transition name="ll-pop">
      <div v-if="toast" class="ll-toast" role="status" aria-live="polite">
        <span class="ll-confetti" aria-hidden="true"><i v-for="n in 12" :key="n" :style="{ '--n': n }" /></span>
        <strong>{{ toast.text }}</strong><span v-if="toast.xp" class="ll-toast__xp">+{{ toast.xp }} XP</span>
      </div>
    </Transition>
    <p v-if="pack" class="ll-foot ll-muted">{{ $t('Content version') }} {{ pack.version }}<span v-if="offline"> · {{ $t('offline copy') }}</span> · {{ $t('Pictures: Microsoft Fluent Emoji (MIT)') }}</p>
  </div>
  <EpisodePlayer v-if="episode" :episode="episode" :target="target" :native="native"
                 :dir-target="dirOf(target)" :dir-native="dirOf(native)" :speech-tag="langInfo(target)?.speech"
                 @close="episode = null" @done="onEpisodeDone" />
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/store/auth';
import { localeId, t } from '@/i18n/runtime';
import { languagesService, errorText, type Lesson } from '@/services/languages.service';
import { newsService, type NewsHeadline } from '@/services/news.service';
import {
    Award, AudioLines, BookOpen, Brain, Check, Flame, Headphones, Languages, Layers, Lock, MessagesSquare, Mic,
    Newspaper, Play, Quote, Shapes, Trophy,
} from 'lucide-vue-next';
import LiveTalk from '@/components/languages/LiveTalk.vue';
import EpisodePlayer from '@/components/languages/EpisodePlayer.vue';
import { fromDialogue, fromGrammar, fromScript, fromWords, type Episode } from '@/utils/episode';
import TalkReport from '@/components/languages/TalkReport.vue';
import {
    isStageDone, languageLog, levelComplete, levelPercent, levelThemes, milestones, scoreBand, stagesFor, stageStates,
    KIND_LABEL, MAX_SESSIONS, PANEL_TITLE, TEST_PASS, type SessionRecord, type Stage, type StageKind, type StageState,
} from '@/utils/languagePath';
import type { LanguageInfo } from '@/utils/languageLearning';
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
    loadSessions();
    readAllProgress();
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
function wordsLearned(topic: string) {
    const ws = pack.value?.topics[topic] || [];
    return { v0: ws.filter(w => (progress.value?.cards[w.id]?.box || 0) >= 2).length, v1: ws.length };
}
function topicMastery(topic: string) {
    const ws = pack.value?.topics[topic] || [];
    const m = ws.filter(w => (progress.value?.cards[w.id]?.box || 0) >= 3).length;
    return t('{v0} of {v1} words mastered', { v0: m, v1: ws.length });
}
function award(xp: number) { if (progress.value) { progress.value = recordActivity(progress.value, xp, Date.now()); save(); } }
function grade(id: string, correct: boolean) {
    if (!progress.value) return;
    const before = doneSet();
    progress.value.cards[id] = review(progress.value.cards[id], correct, Date.now());
    award(correct ? 5 : 1);
    celebrateNew(before);
}

// ---- the staged path, milestones, reports and the language log
const SESSIONS_KEY = (tgt: string) => `sfs-lang-sessions:${tgt}`;
const PLAN_KEY = 'sfs-lang-plan';
const sessions = ref<SessionRecord[]>([]);
const planned = ref<string[]>(readJson<string[]>(PLAN_KEY) || []);
const savedAll = ref<Progress[]>([]);
const openReportId = ref('');
const talkTopic = ref('');
const talkSeed = ref(0);
const toast = ref<{ text: string; xp: number } | null>(null);
let toastTimer = 0;

const stages = computed<Stage[]>(() => (pack.value && progress.value ? stagesFor(pack.value, progress.value.level) : []));
const stageState = computed<StageState[]>(() => (pack.value && progress.value ? stageStates(stages.value, progress.value, pack.value) : []));
const nextStage = computed(() => stages.value[stageState.value.indexOf('current')] || null);
const nextLevel = computed(() => LEVEL_IDS[LEVEL_IDS.indexOf(progress.value?.level || 'A1') + 1] || '');
const levelHasWords = computed(() => !!level.value?.topics?.length);
const levelPct = (id: LevelId) => (pack.value && progress.value ? levelPercent(pack.value, progress.value, id) : 0);
const levelDone = (id: LevelId) => !!(pack.value && progress.value && levelComplete(pack.value, progress.value, id));
const badges = computed(() => (pack.value && progress.value ? milestones(pack.value, progress.value, sessions.value, Date.now()) : []));
const earnedCount = computed(() => badges.value.filter(b => b.earned).length);
const talkTopics = computed(() => {
    const all = pack.value?.manifest.topics || [];
    const themes = pack.value && level.value ? levelThemes(pack.value, level.value) : [];
    return [...all.filter(tp => themes.includes(tp.id)), ...all.filter(tp => !themes.includes(tp.id))];
});
const testScores = computed(() => sessions.value.filter(s => s.mode === 'test').map(s => s.report.score).reverse().slice(-12));
const langLog = computed(() => (pack.value ? languageLog(pack.value, savedAll.value, planned.value) : []));
const logRow = (id: string) => langLog.value.find(r => r.target === id);
/** XP ranks grow 25% each, so early ranks come quickly and later ones mean something. */
const rank = computed(() => {
    let need = 200, n = 1, xp = progress.value?.xp || 0;
    while (xp >= need) { xp -= need; n++; need = Math.round(need * 1.25); }
    return { n, pct: Math.round((100 * xp) / need) };
});
const band = scoreBand;
const dateOf = (ms: number) => new Date(ms).toLocaleDateString(localeId.value || undefined, { day: 'numeric', month: 'short' });
const kindLabel = (k: StageKind) => t(KIND_LABEL[k]);
const KIND_ICON: Record<StageKind, unknown> = { words: Shapes, grammar: BookOpen, dialogue: MessagesSquare, talk: Mic, quiz: Trophy, test: Award };
const kindIcon = (k: StageKind) => KIND_ICON[k];
function stageLabel(s: Stage) {
    if (s.kind === 'quiz') return t('Level {v0} quiz', { v0: s.level });
    if (s.kind === 'test') return t('Level {v0} speaking test', { v0: s.level });
    return s.title;
}
function stageHint(s: Stage) {
    return ({
        words: t('Learn the words with pictures and sound until most of them stick.'),
        grammar: t('An AI teacher explains this point in your language, then you practise.'),
        dialogue: t('Read and listen to a real conversation written for your level.'),
        talk: t('Talk with the AI by voice for a few minutes and get a report.'),
        quiz: t('Score 7 out of 10 to finish the level.'),
        test: t('Score {v0} or more in a spoken test with the AI examiner.', { v0: TEST_PASS }),
    } as Record<StageKind, string>)[s.kind];
}
function doneSet() { return new Set(pack.value && progress.value ? stages.value.filter(s => isStageDone(s, progress.value!, pack.value!)).map(s => s.key) : []); }
function celebrateNew(before: Set<string>) {
    const fresh = stages.value.find(s => !before.has(s.key) && doneSet().has(s.key));
    if (!fresh) return;
    if (fresh.kind === 'words') award(fresh.xp);
    celebrate(t('Stage complete: {v0}', { v0: stageLabel(fresh) }), fresh.xp);
}
function celebrate(text: string, xp = 0) {
    toast.value = { text, xp };
    clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { toast.value = null; }, 3200);
}
function markStage(key: string, xp: number) {
    if (!progress.value) return;
    const before = doneSet();
    if (!progress.value.done[key]) { progress.value.done[key] = Date.now(); award(xp); }
    save();
    celebrateNew(before);
}
function openStage(s: Stage, state: StageState = 'open') {
    if (state === 'locked') { celebrate(t('Finish the stage before this one to unlock it.')); return; }
    if (s.kind === 'words') openObjects(s.ref);
    else if (s.kind === 'grammar') openGrammar(s.ref);
    else if (s.kind === 'dialogue') openDialogue(s.ref, s.title);
    else if (s.kind === 'talk') openTalk(s.ref);
    else go(s.kind === 'quiz' ? 'quiz' : 'test');
}
function openTalk(topic: string) { talkTopic.value = topic; talkSeed.value++; go('talk'); }
function openReport(id: string) { openReportId.value = id; go('reports'); }
function loadSessions() {
    sessions.value = progress.value ? (readJson<SessionRecord[]>(SESSIONS_KEY(progress.value.target)) || []) : [];
}
function onSession(rec: SessionRecord) {
    if (!progress.value) return;
    sessions.value = [rec, ...sessions.value].slice(0, MAX_SESSIONS);
    try { localStorage.setItem(SESSIONS_KEY(progress.value.target), JSON.stringify(sessions.value)); } catch { /* full */ }
    const lv = progress.value.level;
    if (rec.mode === 'talk' && rec.report.turns >= 3) {
        const st = stages.value.find(s => s.kind === 'talk');
        if (st) markStage(st.key, st.xp); else award(20);
    }
    if (rec.mode === 'test') {
        award(Math.round(rec.report.score / 5));
        if (rec.report.score >= TEST_PASS) markStage(`${lv}:test:${lv}`, 60);
    }
}
function readAllProgress() {
    const out: Progress[] = [];
    try {
        for (const k of Object.keys(localStorage)) if (k.startsWith('sfs-lang-progress:')) { const p = readJson<Progress>(k); if (p?.target) out.push(p); }
    } catch { /* private mode */ }
    savedAll.value = out;
}
function togglePlan(id: string) {
    planned.value = planned.value.includes(id) ? planned.value.filter(x => x !== id) : [...planned.value, id];
    try { localStorage.setItem(PLAN_KEY, JSON.stringify(planned.value)); } catch { /* full */ }
}
function switchTo(tgt: string, nat: string) {
    openCourse(tgt, nat || progress.value?.native || setupNative.value);
    go('');
}
const GLYPH: Record<string, string> = { en: 'Aa', ar: 'ع', zh: '中', ru: 'Ж', tr: 'Ş', ja: 'あ', ko: '한', fr: 'É', de: 'ß', es: 'Ñ', pt: 'Ç', hi: 'अ', ms: 'Ms', th: 'ก', pl: 'Ł' };
const glyphOf = (l: LanguageInfo) => GLYPH[l.id] || l.native_name.slice(0, 2);
const hueOf = (id: string) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

// ---- navigation
const tool = computed(() => String(route.params.tool || ''));
const TITLES: Record<string, string> = {
    objects: 'Object recognition', flashcards: 'Vocabulary review', grammar: 'Grammar & dialogues', phrases: 'Phrases',
    listening: 'Listening', reading: 'Reading', quiz: 'Level quiz', ...PANEL_TITLE,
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

// ---- episodes: every lesson as a short voiced film (utils/episode.ts)
const episode = ref<Episode | null>(null);
const episodeBusy = ref(false);
function topicWordsOf(topic: string) { return pack.value?.topics[topic] || []; }
function levelWordList() { return levelTopics.value.flatMap(tp => topicWordsOf(tp.id)); }
function topicTitle(topic: string) { return pack.value?.manifest.topics.find(x => x.id === topic)?.title || topic; }
function episodeFor(l: Lesson, topic: string, key: string): Episode {
    const words = topic ? topicWordsOf(topic) : levelWordList();
    if (l.kind === 'dialogue' && l.lines.length) return fromDialogue(l.title, topic, key, l.lines, words, target.value);
    if (l.examples.length) return fromGrammar(l.title, key, l.examples, words, target.value);
    return fromWords(l.title, topic, key, words, target.value, native.value);
}
/** The AI writes the script (online, or the local model on the desktop); with no AI the topic's own words play. */
async function watchTopic(topic: string, kind: 'dialogue' | 'grammar' = 'dialogue', unit = topic, title = topicTitle(topic)) {
    if (!progress.value || episodeBusy.value) return;
    episodeBusy.value = true;
    const key = `${target.value}:${kind}:${unit}`;
    try {
        // The episode's own JSON screenplay: world, cast, props, timed dialogue and every event.
        const sc = await languagesService.episode(kind, target.value, native.value, progress.value.level, unit, title);
        episode.value = fromScript(sc, kind === 'grammar' ? levelWordList() : topicWordsOf(topic));
    } catch {
      try {
        const l = await languagesService.lesson(kind, target.value, native.value, progress.value.level, unit, title);
        episode.value = episodeFor(l, kind === 'grammar' ? '' : topic, key);
        if (!episode.value.lines.length) throw new Error('empty');
      } catch {
        const t0 = topic || levelTopics.value[0]?.id || '';
        episode.value = fromWords(title, t0, key, topicWordsOf(t0), target.value, native.value);
      }
    } finally { episodeBusy.value = false; }
}
function watchStage(s: Stage) {
    if (s.kind === 'grammar') watchTopic('', 'grammar', s.ref, s.title);
    else watchTopic(s.ref, 'dialogue', s.ref, s.title);
}
function watchLesson() {
    if (!lesson.value) return;
    const [kind, unit] = lessonKey.value.split(':');
    if (kind === 'grammar') watchTopic('', 'grammar', unit || '', lesson.value.title);
    else watchTopic(unit || '', 'dialogue', unit || '', lesson.value.title);
}
function onEpisodeDone() { award(5); }
const openDialogue = (topic: string, title: string) => loadLesson('dialogue', topic, title);
function answerExercise(i: number, option: string) {
    exAnswers.value = { ...exAnswers.value, [i]: option };
    if (lesson.value && option === lesson.value.exercises[i]?.answer) award(4);
}
function finishLesson() {
    if (progress.value) markStage(`${progress.value.level}:${lessonKey.value}`, lessonKey.value.startsWith('grammar') ? 25 : 20);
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
        markStage(`quiz:${progress.value.level}`, 50);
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
    else if (name === 'log') readAllProgress();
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
/* ===== 2026-12 rework: setup cards, staged path, ranks, milestones, reports ===== */
.ll-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; }
.ll-btn--big { padding: 0.8rem 1.5rem; font-size: 1.05rem; justify-self: start; }
.ll-btn small { opacity: 0.85; font-weight: 600; }
.ll-row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
.ll-hero--setup { display: flex; gap: 1.25rem; align-items: center; flex-wrap: wrap; padding: clamp(1rem, 3vw, 1.75rem); border-radius: 1.3rem;
  background: linear-gradient(130deg, rgb(var(--sfs-accent-rgb, 102 126 234) / 0.28), rgb(var(--sfs-tint-rgb, 255 255 255) / 0.05) 70%);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.14); }
.ll-hero__art { display: grid; grid-template-columns: repeat(2, 2.6rem); gap: 0.4rem; direction: ltr; }
.ll-hero__art span { display: grid; place-items: center; block-size: 2.6rem; border-radius: 0.8rem; font-weight: 800; font-size: 1.25rem;
  color: #fff; background: linear-gradient(140deg, var(--sfs-accent, #667eea), var(--sfs-accent-2, #a855f7)); box-shadow: 0 0.4rem 1rem rgb(0 0 0 / 0.2); }
.ll-hero__art span:nth-child(2), .ll-hero__art span:nth-child(3) { background: linear-gradient(140deg, var(--sfs-accent-2, #a855f7), var(--sfs-accent-3, #ec4899)); }
.ll-field--narrow { max-inline-size: 24rem; }
.ll-langs { display: grid; gap: 0.7rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr)); }
.ll-lang { position: relative; }
.ll-lang__pick { inline-size: 100%; display: grid; justify-items: center; gap: 0.25rem; padding: 1rem 0.6rem; border-radius: 1rem; cursor: pointer;
  font: inherit; color: var(--sfs-text, #f1f5f9); text-align: center; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08);
  border: 2px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12); transition: transform 0.18s, border-color 0.18s, box-shadow 0.18s; }
.ll-lang__pick:hover:not(:disabled) { transform: translateY(-3px); border-color: var(--sfs-accent, #667eea); }
.ll-lang.is-on .ll-lang__pick { border-color: var(--sfs-accent, #667eea); box-shadow: 0 0 0 4px rgb(var(--sfs-accent-rgb, 102 126 234) / 0.25); }
.ll-lang.is-off .ll-lang__pick { opacity: 0.4; cursor: not-allowed; }
.ll-lang__pick small { color: var(--sfs-text-muted, #94a3b8); font-size: 0.8rem; }
.ll-lang__tag { color: var(--sfs-success-text, #34d399) !important; font-weight: 700; }
.ll-lang__glyph { --h: 220; display: grid; place-items: center; inline-size: 3rem; block-size: 3rem; border-radius: 0.9rem; font-weight: 800; font-size: 1.35rem;
  color: #fff; background: linear-gradient(145deg, hsl(var(--h) 70% 52%), hsl(calc(var(--h) + 50) 70% 42%)); box-shadow: 0 0.35rem 0.9rem rgb(0 0 0 / 0.25); direction: ltr; }
.ll-lang__glyph--sm { inline-size: 2.4rem; block-size: 2.4rem; font-size: 1.1rem; border-radius: 0.75rem; flex: 0 0 auto; }
.ll-lang__plan { position: absolute; inset-block-start: 0.35rem; inset-inline-end: 0.35rem; inline-size: 1.9rem; block-size: 1.9rem; border-radius: 50%;
  border: 0; cursor: pointer; font-size: 1rem; color: var(--sfs-text-muted, #94a3b8); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.1); }
.ll-lang__plan.is-on { color: #fff; background: var(--sfs-warning, #f59e0b); }

.ll-bar { display: grid; grid-template-columns: auto minmax(8rem, 1fr) auto auto; align-items: center; gap: 0.75rem 1.25rem; }
.ll-bar__lang { align-items: center; gap: 0.6rem; flex-wrap: nowrap; }
.ll-bar__lang > span:last-child { display: grid; }
.ll-xp { display: grid; grid-template-columns: auto 1fr auto; gap: 0.6rem; align-items: center; font-weight: 700; color: var(--sfs-text, #f1f5f9); }
.ll-xp__lvl { padding: 0.15rem 0.6rem; border-radius: 2rem; font-size: 0.82rem; background: var(--sfs-accent, #667eea); color: var(--sfs-on-accent, #fff); }
.ll-xp__bar { block-size: 0.6rem; border-radius: 1rem; background: rgb(var(--sfs-line-rgb, 255 255 255) / 0.15); overflow: hidden; }
.ll-xp__bar span { display: block; block-size: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--sfs-accent, #667eea), var(--sfs-accent-2, #a855f7)); transition: inline-size 0.8s cubic-bezier(.2,.8,.2,1); }
.ll-xp small { color: var(--sfs-text-muted, #94a3b8); }
.ll-stats span { display: inline-flex; align-items: center; gap: 0.3rem; }
@media (max-width: 820px) { .ll-bar { grid-template-columns: 1fr 1fr; } .ll-xp { grid-column: 1 / -1; order: 3; } }

.ll-ltabs { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(5.5rem, 1fr); gap: 0.5rem; overflow-x: auto; padding-block-end: 0.3rem; }
.ll-ltab { display: grid; justify-items: center; gap: 0.3rem; padding: 0.6rem 0.4rem; border-radius: 1rem; cursor: pointer; font: inherit; color: var(--sfs-text, #f1f5f9);
  border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06); }
.ll-ltab.is-on { border-color: var(--sfs-accent, #667eea); background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.18); }
.ll-ltab small { font-size: 0.75rem; color: var(--sfs-text-muted, #94a3b8); text-align: center; }
.ll-ltab__ring { --v: 0; position: relative; display: grid; place-items: center; inline-size: 2.9rem; block-size: 2.9rem; border-radius: 50%; direction: ltr; }
.ll-ltab__ring::before { content: ''; position: absolute; inset: 0; border-radius: 50%;
  background: conic-gradient(var(--sfs-accent, #667eea) calc(var(--v) * 1%), rgb(var(--sfs-line-rgb, 255 255 255) / 0.15) 0);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 0.3rem), #000 calc(100% - 0.28rem));
  mask: radial-gradient(farthest-side, transparent calc(100% - 0.3rem), #000 calc(100% - 0.28rem)); }
.ll-ltab.is-done .ll-ltab__ring::before { background: var(--sfs-success, #10b981); }

.ll-grid2 { display: grid; gap: var(--ll-gap); grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr)); }
.ll-card { display: grid; gap: 0.6rem; align-content: start; padding: clamp(0.9rem, 2.5vw, 1.3rem); border-radius: 1.2rem; color: var(--sfs-text, #f1f5f9);
  background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.08); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.13); }
.ll-card h2, .ll-card h3 { margin: 0; font-size: 1.15rem; }
.ll-card__head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
.ll-kicker { margin: 0; font-size: 0.8rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--sfs-accent-text, #a5b4fc); }
.ll-continue { background: linear-gradient(140deg, rgb(var(--sfs-accent-rgb, 102 126 234) / 0.26), rgb(var(--sfs-tint-rgb, 255 255 255) / 0.06)); }
.ll-live-cta { grid-template-columns: auto 1fr; align-items: center; gap: 1rem; }
.ll-live-cta__orb { display: grid; place-items: center; inline-size: 4rem; block-size: 4rem; border-radius: 50%; color: #fff;
  background: radial-gradient(circle at 35% 30%, #ffffff55, transparent 45%), linear-gradient(150deg, var(--sfs-accent-2, #a855f7), var(--sfs-accent-3, #ec4899));
  box-shadow: 0 0 1.8rem rgb(var(--sfs-accent-rgb, 102 126 234) / 0.45); }
.ll-link { border: 0; background: none; cursor: pointer; font: inherit; font-weight: 600; color: var(--sfs-accent-text, #a5b4fc); }

.ll-path2 { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.7rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); counter-reset: st; }
.ll-node { position: relative; }
.ll-node__btn { inline-size: 100%; display: grid; grid-template-columns: auto 1fr; gap: 0.8rem; align-items: center; text-align: start; padding: 0.8rem 0.9rem;
  border-radius: 1rem; cursor: pointer; font: inherit; color: var(--sfs-text, #f1f5f9); background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.07);
  border: 2px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.1); transition: transform 0.18s, border-color 0.18s, box-shadow 0.18s; }
.ll-node__btn:hover { transform: translateY(-2px); border-color: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.6); }
.ll-node__text { display: grid; gap: 0.1rem; }
.ll-node__text small:first-child { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--sfs-text-muted, #94a3b8); }
.ll-node__now { color: var(--sfs-accent-text, #a5b4fc); font-weight: 700; font-size: 0.8rem; }
.ll-node__icon { display: grid; place-items: center; inline-size: 3rem; block-size: 3rem; border-radius: 50%; font-size: 1.5rem; color: #fff;
  background: linear-gradient(145deg, hsl(var(--kh, 230) 70% 55%), hsl(calc(var(--kh, 230) + 40) 70% 42%)); box-shadow: 0 0.3rem 0.8rem rgb(0 0 0 / 0.22); }
.k-words { --kh: 150; } .k-grammar { --kh: 255; } .k-dialogue { --kh: 195; } .k-talk { --kh: 320; } .k-quiz { --kh: 38; } .k-test { --kh: 5; }
.ll-node.is-done .ll-node__icon { background: var(--sfs-success, #10b981); }
.ll-node__film { margin-block-start: 0.35rem; margin-inline-start: 3.4rem; display: inline-flex; align-items: center; gap: 0.35rem;
  padding: 0.3rem 0.75rem; border-radius: 999px; cursor: pointer; font: inherit; font-size: 0.85rem; color: inherit;
  border: 1px solid rgb(var(--sfs-accent-rgb, 102 126 234) / 0.45); background: rgb(var(--sfs-accent-rgb, 102 126 234) / 0.12); }
.ll-node__film:disabled { opacity: 0.5; cursor: default; }
.ll-film-cta { margin-block-end: 0.6rem; }
.ll-node.is-done .ll-node__btn { border-color: rgb(var(--sfs-success-rgb, 16 185 129) / 0.4); }
.ll-node.is-current .ll-node__btn { border-color: var(--sfs-accent, #667eea); box-shadow: 0 0 0 4px rgb(var(--sfs-accent-rgb, 102 126 234) / 0.2); }
.ll-node.is-locked .ll-node__btn { opacity: 0.55; }
.ll-node.is-locked .ll-node__icon { background: rgb(var(--sfs-line-rgb, 255 255 255) / 0.18); box-shadow: none; }

.ll-tool { grid-template-columns: auto 1fr; grid-template-rows: auto auto; column-gap: 0.75rem; row-gap: 0.2rem; align-content: center; align-items: start; }
.ll-tool small { grid-column: 2; }
.ll-tool__ic { grid-row: 1 / span 2; display: grid; place-items: center; inline-size: 2.8rem; block-size: 2.8rem; border-radius: 0.85rem; font-size: 1rem !important;
  color: #fff; background: linear-gradient(145deg, hsl(var(--h, 220) 70% 54%), hsl(calc(var(--h, 220) + 40) 70% 42%)); }

.ll-badges { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr)); }
.ll-badge2 { display: grid; justify-items: center; text-align: center; gap: 0.15rem; padding: 0.7rem 0.4rem; border-radius: 0.9rem;
  background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.18); border: 1px dashed rgb(var(--sfs-line-rgb, 255 255 255) / 0.2); }
.ll-badge2 span { font-size: 1.7rem; filter: grayscale(1); opacity: 0.45; transition: filter 0.3s, opacity 0.3s, transform 0.3s; }
.ll-badge2 strong { font-size: 0.85rem; }
.ll-badge2 small { font-size: 0.72rem; color: var(--sfs-text-muted, #94a3b8); }
.ll-badge2.is-earned { border-style: solid; border-color: rgb(var(--sfs-warning-rgb, 245 158 11) / 0.55);
  background: linear-gradient(160deg, rgb(var(--sfs-warning-rgb, 245 158 11) / 0.18), transparent); }
.ll-badge2.is-earned span { filter: none; opacity: 1; }

.ll-reports { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.4rem; }
.ll-report-row, .ll-report-item summary { inline-size: 100%; display: flex; gap: 0.75rem; align-items: center; text-align: start; padding: 0.5rem 0.6rem;
  border-radius: 0.8rem; border: 0; cursor: pointer; font: inherit; color: var(--sfs-text, #f1f5f9); background: rgb(var(--sfs-sink-rgb, 0 0 0) / 0.15); }
.ll-report-row > span:last-child, .ll-report-item summary > span:last-child { display: grid; }
.ll-report-row__score { display: grid; place-items: center; inline-size: 2.6rem; block-size: 2.6rem; border-radius: 50%; font-weight: 800; color: #fff; flex: 0 0 auto; background: var(--sfs-accent, #667eea); }
.b-excellent, .b-good { background: var(--sfs-success, #10b981); } .b-fair { background: var(--sfs-warning, #f59e0b); } .b-weak { background: var(--sfs-danger, #ef4444); }
.ll-reports-panel { display: grid; gap: 0.8rem; }
.ll-report-item { display: grid; gap: 0.6rem; }
.ll-report-item summary { list-style: none; }
.ll-report-item[open] summary { margin-block-end: 0.6rem; }
.ll-spark { display: flex; align-items: flex-end; gap: 0.35rem; block-size: 7rem; padding-block-start: 1.2rem; direction: ltr; }
.ll-spark span { position: relative; flex: 1 1 0; max-inline-size: 2.4rem; border-radius: 0.4rem 0.4rem 0 0; background: var(--sfs-accent, #667eea); }
.ll-spark b { position: absolute; inset-block-start: -1.2rem; inset-inline: 0; text-align: center; font-size: 0.75rem; color: var(--sfs-text, #f1f5f9); }

.ll-log { display: grid; gap: 0.8rem; }
.ll-log__list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.ll-log__row { display: grid; grid-template-columns: auto minmax(8rem, 1fr) minmax(5rem, 10rem) auto auto; gap: 0.75rem; align-items: center; padding: 0.7rem 0.9rem;
  border-radius: 1rem; background: rgb(var(--sfs-tint-rgb, 255 255 255) / 0.07); border: 1px solid rgb(var(--sfs-line-rgb, 255 255 255) / 0.12); color: var(--sfs-text, #f1f5f9); }
.ll-log__row.is-current { border-color: var(--sfs-accent, #667eea); }
.ll-log__name { display: grid; }
.ll-log__meter { block-size: 0.5rem; border-radius: 1rem; background: rgb(var(--sfs-line-rgb, 255 255 255) / 0.15); overflow: hidden; }
.ll-log__meter span { display: block; block-size: 100%; background: var(--sfs-success, #10b981); }
.ll-log__pct { font-weight: 700; }
@media (max-width: 640px) { .ll-log__row { grid-template-columns: auto 1fr auto; } .ll-log__meter, .ll-log__pct { display: none; } }

.ll-toast { position: fixed; z-index: 60; inset-block-end: 1.5rem; inset-inline-start: 50%; transform: translateX(-50%); display: flex; gap: 0.6rem; align-items: center;
  padding: 0.8rem 1.2rem; border-radius: 1rem; max-inline-size: min(90vw, 30rem); color: var(--sfs-on-accent, #fff);
  background: linear-gradient(135deg, var(--sfs-accent, #667eea), var(--sfs-accent-2, #a855f7)); box-shadow: 0 1rem 2.5rem rgb(0 0 0 / 0.35); }
.ll-toast__xp { padding: 0.15rem 0.55rem; border-radius: 2rem; font-weight: 800; background: rgb(255 255 255 / 0.25); }
.ll-confetti { position: absolute; inset: 0; pointer-events: none; overflow: visible; }
.ll-confetti i { position: absolute; inset-block-start: 50%; inset-inline-start: 50%; inline-size: 0.45rem; block-size: 0.7rem; border-radius: 0.1rem;
  background: hsl(calc(var(--n) * 30) 85% 60%); opacity: 0; }
.ll-pop-enter-from, .ll-pop-leave-to { opacity: 0; transform: translate(-50%, 1rem) scale(0.95); }
.ll-pop-enter-active, .ll-pop-leave-active { transition: opacity 0.25s, transform 0.25s; }
@media (prefers-reduced-motion: no-preference) {
  .ll-node { animation: ll-rise 0.45s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i) * 35ms); }
  .ll-node.is-current .ll-node__icon { animation: ll-pulse 2s ease-in-out infinite; }
  .ll-confetti i { animation: ll-burst 1.1s ease-out both; animation-delay: calc(var(--n) * 15ms); }
  .ll-badge2.is-earned:hover span { transform: scale(1.15) rotate(-6deg); }
  .ll-live-cta__orb { animation: ll-float 4s ease-in-out infinite; }
}
@keyframes ll-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes ll-pulse { 0%, 100% { box-shadow: 0 0 0 0 rgb(var(--sfs-accent-rgb, 102 126 234) / 0.55); } 50% { box-shadow: 0 0 0 0.6rem rgb(var(--sfs-accent-rgb, 102 126 234) / 0); } }
@keyframes ll-burst {
  0% { opacity: 1; transform: translate(-50%, -50%) rotate(0); }
  100% { opacity: 0; transform: translate(calc(-50% + (var(--n) - 6.5) * 1.6rem), calc(-50% - 2.6rem - var(--n) * 0.25rem)) rotate(calc(var(--n) * 70deg)); }
}
@keyframes ll-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
</style>
