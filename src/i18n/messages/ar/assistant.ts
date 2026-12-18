/**
 * Arabic — the site assistant, who is two people.
 *
 * ITS OWN AREA, for the reason the index gives: the right translation of a word
 * depends on the words around it. "Assistant" here is `مساعِد` — a person who
 * helps — and not `مُساعَدة` (the abstract noun) nor `الدعم` (which on this
 * platform is the human support widget in the corner of every page, app 9, and
 * conflating the two would have readers waiting for a person to reply).
 * "Listening" is `أستمع`, the deliberate act, not `أسمع`. Alphabetically sorted
 * between `Assignments` and `Attempts` there would be nothing to go on.
 *
 * REGISTER. Modern Standard Arabic, and FIRST PERSON throughout, because the
 * assistant speaks as themself: `أستطيع`, `لم أتمكّن`. The refusal is the one
 * place to be plain rather than elaborate — a student who has just been told no
 * needs to understand immediately what is being offered instead, and `الحلّ`
 * (working it out) is named as the thing that teaches, which is the argument.
 *
 * GENDER IS THE HARD PART HERE, and it is why several of these read oddly if
 * you compare them with the English. There are TWO assistants and they
 * alternate — نور on one visit, عمر on the next — so any sentence Arabic forces
 * a gender on is a sentence that is wrong half the time. `جاهزة للمساعدة` is
 * feminine and `جاهز` is masculine; `في الخدمة` is neither, and that is why it
 * is what the plate says. Same for `قيد التفكير` over `تفكّر`/`يفكّر`. First
 * person carries most of the rest for free, which is the other reason the
 * register is what it is.
 *
 * THE NAMES ARE TRANSLITERATED, NOT TRANSLATED. `نور` is not "light" and `عمر`
 * is not a lifespan. Working rule 41 refuses to translate a PERSON's name
 * because that is putting words in somebody's mouth; these are the platform's
 * own characters, and the newscast already puts آدم and ليلى on its plates.
 *
 * DIGITS. Latin, as everywhere else — see `formatNumber`.
 */

const assistant: Record<string, string> = {
    // ── the two of them, by name ────────────────────────────────────────────
    //
    // TRANSLITERATED, not translated. `نور` is not "light" and `عمر` is not a
    // lifespan: they are names, and the newscast already puts آدم and ليلى on
    // its plates for the same reason. Working rule 41 refuses to translate a
    // PERSON's name because that is putting words in somebody's mouth; these
    // are the platform's own characters, and leaving them Latin would drop a
    // left-to-right run into the middle of every Arabic greeting.
    'Noor': 'نور',
    'Omar': 'عمر',

    // ── the button and the window ───────────────────────────────────────────
    'Assistant': 'المساعِد',
    // `{bot}` is whoever is on duty, already translated by the caller.
    'Ask {bot}, the site assistant': 'اسأل {bot}، مساعِد الموقع',
    'Ask me anything about Self Study Jo…': 'اسألني أي شيء عن Self Study Jo…',
    '{bot} is thinking': '{bot} قيد التفكير',
    'Talk to {bot}': 'تحدّث إلى {bot}',
    'Voice on': 'الصوت مُفعَّل',
    'Voice off': 'الصوت مُعطَّل',
    // `{v0}` is the destination's own name, and Arabic puts it after the verb.
    'Open {v0}': 'افتح {v0}',

    // ── the plate under the face ────────────────────────────────────────────
    // Also gender-neutral for the same reason - `جاهزة` is feminine.
    'here to help': 'في الخدمة',
    'thinking…': 'قيد التفكير…',
    'speaking': 'قيد التحدّث',
    'listening…': 'قيد الاستماع…',

    // ── what she opens with ─────────────────────────────────────────────────
    'Hi {name} — I am {bot}. Ask me about anything on Self Study Jo, or tell me where you want to go and I will take you there.':
        'مرحبًا {name} — أنا {bot}. اسألني عن أي شيء في Self Study Jo، أو أخبرني إلى أين تريد الذهاب وسآخذك إليه.',
    'Hi — I am {bot}, the Self Study Jo assistant. Ask me what the platform does or where to find something. Sign in and I can look up your own results too.':
        'مرحبًا — أنا {bot}، مساعِد Self Study Jo. اسألني عمّا تقدّمه المنصّة أو عن مكان أي شيء فيها. وبعد تسجيل الدخول أستطيع أيضًا الاطّلاع على نتائجك.',

    // ── the suggestion chips ────────────────────────────────────────────────
    'What is Self Study Jo?': 'ما هي Self Study Jo؟',
    'Show me my quiz results': 'اعرض لي نتائج الاختبارات القصيرة',
    'Take me to the labs': 'خذني إلى المختبرات',
    'When does my plan expire?': 'متى تنتهي صلاحية اشتراكي؟',
    'What can I learn here?': 'ماذا يمكنني أن أتعلّم هنا؟',
    'Take me to the courses': 'خذني إلى الدورات',
    'How do the labs work?': 'كيف تعمل المختبرات؟',

    // ── the one thing she will not do ───────────────────────────────────────
    'I can help you find your way around and look things up, but I do not answer exam, quiz, lab or homework questions — working them out is the part that teaches you something. I can open the lesson, the runbook or the lab brief that covers it. If you meant something else, ask me again in other words.':
        'أستطيع مساعدتك في التنقّل داخل المنصّة والبحث عن المعلومات، لكنّني لا أجيب عن أسئلة الامتحانات أو الاختبارات القصيرة أو المختبرات أو الواجبات — فحلّها بنفسك هو الجزء الذي تتعلّم منه. يمكنني أن أفتح لك الدرس أو دليل التنفيذ أو وصف المختبر الذي يغطّي الموضوع. وإن كنت تقصد شيئًا آخر، فأعِد سؤالي بصيغة مختلفة.',

    // ── when something goes wrong ───────────────────────────────────────────
    // Deliberately does NOT say "permission denied": `getUserMedia` has at
    // least six distinct failures and only one of them is a refusal.
    'I could not open your microphone. Check that one is connected, that this site is allowed to use it, and that another application is not holding it.':
        'لم أتمكّن من تشغيل الميكروفون. تأكّد من توصيله، ومن السماح لهذا الموقع باستخدامه، ومن عدم استخدام تطبيق آخر له في الوقت نفسه.',
    'I did not get an answer that time. Ask me again?':
        'لم تصلني إجابة هذه المرّة. هل تعيد سؤالي؟',
    'The assistant is out of capacity just now. Try again in a moment.':
        'المساعِد مشغول بالكامل في الوقت الحالي. حاول مرّة أخرى بعد قليل.',
    'I could not reach the assistant service. Check your connection and try again.':
        'تعذّر الوصول إلى خدمة المساعِد. تحقّق من اتصالك ثم حاول مرّة أخرى.',
    'End': 'إنهاء',
    'End live conversation': 'إنهاء المحادثة المباشرة',
    'I am listening. Ask me anything, or ask me to teach you a topic.': 'أنا أستمع. اسألني عن أي شيء، أو اطلب مني أن أعلّمك موضوعًا.',
    'Listening - just talk': 'أستمع - تحدّث فقط',
    'Mute': 'كتم',
    'Muted - {bot} is not listening': 'مكتوم - {bot} لا يستمع',
    'Official documentation': 'التوثيق الرسمي',
    'Play lesson': 'تشغيل الدرس',
    'Scene {v0}': 'المشهد {v0}',
    'Talk live with {bot}': 'تحدّث مباشرة مع {bot}',
    'Unmute': 'إلغاء الكتم',
    '{bot} is speaking…': '{bot} يتحدث…',
    'Our plans are listed on the Plans page with their prices and features. Pick one and pay by bank transfer or CliQ; an operator activates it after checking the payment.': 'خططنا معروضة في صفحة الخطط مع أسعارها وميزاتها. اختر واحدة وادفع بتحويل بنكي أو CliQ، وسيفعّلها أحد المشغلين بعد التحقق من الدفع.',
    'Choose a plan, send the amount to the account shown on the payment page, then submit the payment. Your subscription starts as soon as an operator verifies it, and you get a notification.': 'اختر خطة، وأرسل المبلغ إلى الحساب الظاهر في صفحة الدفع، ثم أرسل طلب الدفع. يبدأ اشتراكك فور تحقق المشغل منه، وستصلك إشعار بذلك.',
    'There is a free 7-day trial plan. Open Plans and choose the free trial to start right away.': 'هناك خطة تجريبية مجانية لمدة 7 أيام. افتح صفحة الخطط واختر التجربة المجانية لتبدأ فورًا.',
    'You get a certificate automatically when you pass an exam, and course certificates are issued when you finish a course. All of them are under My Certificates, ready to view and print.': 'تحصل على شهادة تلقائيًا عند نجاحك في امتحان، وتصدر شهادات الدورات عند إنهائك الدورة. تجدها كلها في شهاداتي جاهزة للعرض والطباعة.',
    'Open Exams, pick the exam and book a time with a proctor. On the day, the proctor lets you in and you sit the exam online; you need a passing score to earn the certificate.': 'افتح الامتحانات، واختر الامتحان واحجز موعدًا مع مراقب. في اليوم المحدد يسمح لك المراقب بالدخول وتؤدي الامتحان عبر الإنترنت، وتحتاج إلى درجة النجاح للحصول على الشهادة.',
    'Every quiz and exam you take is saved. Open My Results to see your scores, and the dashboard shows your progress.': 'يُحفظ كل اختبار وامتحان تؤديه. افتح نتائجي لترى درجاتك، وتعرض لوحة التحكم تقدمك.',
    'Labs are hands-on workspaces with real tools: a terminal, editors, portals and simulators. Each lab has a brief and tasks that are checked automatically. Open Labs to choose one.': 'المختبرات مساحات عمل تطبيقية بأدوات حقيقية: طرفية ومحررات وبوابات ومحاكيات. لكل مختبر شرح ومهام تُفحص تلقائيًا. افتح المختبرات لتختار واحدًا.',
    'Open Courses, choose a course and enroll. Each course has lessons with write-ups, quizzes, labs and runbooks, and your progress is saved.': 'افتح الدورات، واختر دورة وسجّل فيها. لكل دورة دروس مكتوبة واختبارات ومختبرات وأدلة تشغيل، ويُحفظ تقدمك.',
    'Runbooks are step-by-step guides with commands for real tasks. Open Runbooks to browse them; many lessons link to theirs.': 'أدلة التشغيل إرشادات خطوة بخطوة مع أوامر لمهام حقيقية. افتح أدلة التشغيل لتتصفحها، وكثير من الدروس يرتبط بأدلتها.',
    'Use the sign-in page to log in. If you forgot your password, use the reset link there; you will get a code by email to set a new one.': 'استخدم صفحة تسجيل الدخول للدخول. إذا نسيت كلمة المرور فاستخدم رابط إعادة التعيين هناك، وسيصلك رمز بالبريد الإلكتروني لتعيين كلمة جديدة.',
    'Change the language from the language picker at the bottom of the side menu. The whole platform, and I, switch to it at once.': 'غيّر اللغة من منتقي اللغة أسفل القائمة الجانبية. تتحول المنصة كلها، وأنا معها، إليها فورًا.',
    'Use the support chat button at the bottom of the page to write to our team. An operator answers you there.': 'استخدم زر دردشة الدعم أسفل الصفحة لمراسلة فريقنا. سيجيبك أحد المشغلين هناك.',
    'Open Languages to learn any of our 15 languages with a staged path, live conversation with the AI and a speaking test.': 'افتح اللغات لتتعلم أيًا من لغاتنا الخمس عشرة عبر مسار مرحلي ومحادثة مباشرة مع الذكاء الاصطناعي واختبار تحدث.',
    'Our desktop apps are on the Products page and in the Self-Study App Store, for Windows, macOS and Linux.': 'تطبيقاتنا المكتبية موجودة في صفحة المنتجات وفي متجر تطبيقات Self-Study لأنظمة Windows وmacOS وLinux.',
    'The Leaderboard ranks every learner by what they earned in exams, quizzes and labs. Open it to see your place.': 'ترتّب لوحة المتصدرين كل متعلم حسب ما حققه في الامتحانات والاختبارات والمختبرات. افتحها لترى ترتيبك.',
    'Hello! How can I help you learn today?': 'مرحبًا! كيف يمكنني مساعدتك في التعلم اليوم؟',
    'You are welcome! Anything else?': 'على الرحب والسعة! هل من شيء آخر؟',
    'Goodbye, and good luck with your studies!': 'مع السلامة، وبالتوفيق في دراستك!',
    'Here is {v0}.': 'إليك {v0}.',
    'Here is what our {v0} says:': 'هذا ما يقوله {v0} لدينا:',
    'Key points': 'النقاط الرئيسية',
    'Try it': 'جرّبه',
    'From your courses': 'من دوراتك',
    '🤖 Self-Study Assistant (automatic answer)': '🤖 مساعد Self-Study (إجابة تلقائية)',
    'Self-Study Assistant': 'مساعد Self-Study',
    'Stop and send the voice message': "إيقاف وإرسال الرسالة الصوتية",
    'Record a voice message': "تسجيل رسالة صوتية",
    'Voice message - transcribing…': "رسالة صوتية - جارٍ تحويلها إلى نص…",
    'Voice message - I could not hear any words in it.': "رسالة صوتية - لم أتمكن من سماع أي كلمات فيها.",
    "Show the demonstration": "اعرض العرض التوضيحي",
    "Show the lesson": "اعرض الدرس",
    "Noor is operating this": "نور تعمل على هذا",
    "Open it myself": "افتحه بنفسي",
    "To watch me work in the real playground, sign in with a plan that includes the labs.": "لمشاهدتي أعمل في بيئة التدريب الحقيقية، سجّل الدخول بخطة تتضمن المختبرات.",
    "The playground did not open in time. Try Replay in a moment.": "لم تفتح بيئة التدريب في الوقت المناسب. جرّب إعادة التشغيل بعد قليل.",
    "{v0} step(s) could not be shown on this screen.": "تعذّر عرض {v0} خطوة على هذه الشاشة.",
    "That network could not be built.": "تعذّر بناء هذه الشبكة.",
    "A router joins different networks and is each network's gateway.": "الموجّه يربط بين شبكات مختلفة وهو البوابة لكل شبكة.",
    "A switch connects the devices of one network.": "المبدّل يربط أجهزة الشبكة الواحدة.",
    "A multilayer switch both switches and routes.": "المبدّل متعدد الطبقات يقوم بالتبديل والتوجيه معاً.",
    "A computer needs an IP address, a subnet mask and a default gateway.": "يحتاج الحاسوب إلى عنوان IP وقناع شبكة فرعية وبوابة افتراضية.",
    "A server offers services such as web, DNS or DHCP.": "الخادم يقدّم خدمات مثل الويب أو DNS أو DHCP.",
    "A wireless access point lets laptops and phones join by Wi-Fi.": "نقطة الوصول اللاسلكية تتيح للحواسيب المحمولة والهواتف الاتصال عبر Wi-Fi.",
    "A firewall decides which traffic may pass.": "الجدار الناري يقرر أي حركة مرور يُسمح بمرورها.",
    "This cloud stands for the Internet.": "هذه السحابة تمثّل الإنترنت.",
    "Now the cables between them.": "والآن الكابلات بينها.",
    "Finally, a ping from {v0} to {v1} to prove the network works.": "وأخيراً، أمر ping من {v0} إلى {v1} لإثبات أن الشبكة تعمل.",
    "Gladly! What should I teach you? For example Python, SQL, networking, AWS, Docker or building a computer. Say \"show me\" and I will do it in the real playground.": "بكل سرور! ماذا تريد أن أعلّمك؟ مثلاً بايثون أو SQL أو الشبكات أو AWS أو Docker أو تجميع حاسوب. قل \"أرني\" وسأقوم بذلك في بيئة التدريب الحقيقية.",
    "Opening your {v0} playground…": "جارٍ فتح بيئة التدريب {v0} الخاصة بك…",
    "Opening the playground and preparing the demonstration…": "جارٍ فتح بيئة التدريب وتحضير العرض…",
    "I will show you in your {v0} playground, step by step.": "سأريك ذلك في بيئة التدريب {v0} الخاصة بك، خطوة بخطوة.",
    "I could not plan the next step just now. Press Replay to try again.": "لم أتمكن من تحديد الخطوة التالية الآن. اضغط إعادة التشغيل للمحاولة مجدداً.",
};

export default assistant;
