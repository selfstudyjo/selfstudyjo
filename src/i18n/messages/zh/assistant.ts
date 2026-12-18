/**
 * Simplified Chinese — the site assistant, who is two people.
 *
 * ITS OWN AREA, for the reason the index gives: the right word depends on the
 * words around it. "Assistant" here is `助手` — a helper who acts on your
 * behalf — and not `助理` (a job title) nor `客服` (which on this platform is
 * the human support widget in the corner of every page, app 9; conflating the
 * two would have readers waiting for a person to reply). "Listening" is `聆听`
 * rather than `听到`, because the point is that the assistant is attending, not
 * that sound reached them.
 *
 * SIMPLIFIED, and it has to be said rather than assumed: a model told only
 * "answer in Chinese" intermittently produces Traditional, which is why
 * `locales.ts` names the script for the AI side. The same discipline applies to
 * a human editing this file.
 *
 * THE NAMES ARE TRANSLITERATED, NOT TRANSLATED. There are two assistants and
 * they alternate — `努尔` on one visit, `奥马尔` on the next — and both are
 * rendered by SOUND. Working rule 41 refuses to translate a person's name, and
 * these are the platform's own characters; the newscast already does the same
 * for its two anchors.
 *
 * Chinese needs no gender agreement, so unlike the Arabic file none of these
 * sentences had to be rebuilt around a verbal noun to be true of both of them.
 *
 * NO SPACE BEFORE PUNCTUATION, and full-width marks throughout — `？` and `。`
 * rather than `?` and `.`. A Latin question mark after Han characters is the
 * commonest tell of a machine-translated interface.
 */

const assistant: Record<string, string> = {
    // ── the two of them, by name ────────────────────────────────────────────
    //
    // TRANSLITERATED by sound, not rendered by meaning: they are names. The
    // newscast already does this for its own two anchors, and leaving them
    // Latin would drop an alphabetic run into the middle of every greeting.
    'Noor': '努尔',
    'Omar': '奥马尔',

    // ── the button and the window ───────────────────────────────────────────
    'Assistant': '助手',
    // `{bot}` is whoever is on duty, already translated by the caller.
    'Ask {bot}, the site assistant': '向站点助手{bot}提问',
    'Ask me anything about Self Study Jo…': '关于 Self Study Jo 的任何问题都可以问我…',
    '{bot} is thinking': '{bot}正在思考',
    'Talk to {bot}': '与{bot}对话',
    'Voice on': '语音已开启',
    'Voice off': '语音已关闭',
    // `{v0}` is the destination's own name.
    'Open {v0}': '打开{v0}',

    // ── the plate under the face ────────────────────────────────────────────
    'here to help': '随时为你服务',
    'thinking…': '思考中…',
    'speaking': '讲话中',
    'listening…': '聆听中…',

    // ── what she opens with ─────────────────────────────────────────────────
    'Hi {name} — I am {bot}. Ask me about anything on Self Study Jo, or tell me where you want to go and I will take you there.':
        '你好，{name}——我是{bot}。关于 Self Study Jo 的任何问题都可以问我，或者告诉我你想去哪个页面，我带你过去。',
    'Hi — I am {bot}, the Self Study Jo assistant. Ask me what the platform does or where to find something. Sign in and I can look up your own results too.':
        '你好——我是 Self Study Jo 的助手{bot}。你可以问我这个平台能做什么，或者某项内容在哪里。登录之后，我还能帮你查看自己的成绩。',

    // ── the suggestion chips ────────────────────────────────────────────────
    'What is Self Study Jo?': 'Self Study Jo 是什么？',
    'Show me my quiz results': '看看我的小测成绩',
    'Take me to the labs': '带我去实验室',
    'When does my plan expire?': '我的订阅什么时候到期？',
    'What can I learn here?': '我在这里能学到什么？',
    'Take me to the courses': '带我去课程页面',
    'How do the labs work?': '实验室是怎么运作的？',

    // ── the one thing she will not do ───────────────────────────────────────
    'I can help you find your way around and look things up, but I do not answer exam, quiz, lab or homework questions — working them out is the part that teaches you something. I can open the lesson, the runbook or the lab brief that covers it. If you meant something else, ask me again in other words.':
        '我可以帮你在平台里找路、查资料，但我不会回答考试、小测、实验或作业题——自己动手推演出来，才是真正学到东西的那一步。我可以帮你打开对应的课时、操作手册或实验说明。如果你想问的是别的事情，请换个说法再问我一次。',

    // ── when something goes wrong ───────────────────────────────────────────
    // Deliberately does NOT say "permission denied": `getUserMedia` has at
    // least six distinct failures and only one of them is a refusal.
    'I could not open your microphone. Check that one is connected, that this site is allowed to use it, and that another application is not holding it.':
        '无法打开你的麦克风。请确认麦克风已连接、本站已获得使用权限，并且没有其他应用正在占用它。',
    'I did not get an answer that time. Ask me again?':
        '这次没有拿到回答。要再问我一遍吗？',
    'The assistant is out of capacity just now. Try again in a moment.':
        '助手当前负载已满，请稍后再试。',
    'I could not reach the assistant service. Check your connection and try again.':
        '无法连接到助手服务。请检查网络连接后重试。',
    'End': '结束',
    'End live conversation': '结束实时对话',
    'I am listening. Ask me anything, or ask me to teach you a topic.': '我在听。问我任何问题，或者让我教你一个主题。',
    'Listening - just talk': '正在聆听 - 直接说话即可',
    'Mute': '静音',
    'Muted - {bot} is not listening': '已静音 - {bot} 不在聆听',
    'Official documentation': '官方文档',
    'Play lesson': '播放课程',
    'Scene {v0}': '第 {v0} 幕',
    'Talk live with {bot}': '与 {bot} 实时对话',
    'Unmute': '取消静音',
    '{bot} is speaking…': '{bot} 正在说话…',
    'Our plans are listed on the Plans page with their prices and features. Pick one and pay by bank transfer or CliQ; an operator activates it after checking the payment.': '我们的套餐及其价格和功能都列在“套餐”页面。选择一个并通过银行转账或 CliQ 付款，工作人员核实付款后即会激活。',
    'Choose a plan, send the amount to the account shown on the payment page, then submit the payment. Your subscription starts as soon as an operator verifies it, and you get a notification.': '选择一个套餐，将金额汇到付款页面显示的账户，然后提交付款。工作人员核实后订阅立即生效，你会收到通知。',
    'There is a free 7-day trial plan. Open Plans and choose the free trial to start right away.': '我们提供 7 天免费试用套餐。打开“套餐”并选择免费试用即可立即开始。',
    'You get a certificate automatically when you pass an exam, and course certificates are issued when you finish a course. All of them are under My Certificates, ready to view and print.': '通过考试后你会自动获得证书，完成课程后会颁发课程证书。所有证书都在“我的证书”中，可查看和打印。',
    'Open Exams, pick the exam and book a time with a proctor. On the day, the proctor lets you in and you sit the exam online; you need a passing score to earn the certificate.': '打开“考试”，选择考试并与监考员预约时间。考试当天监考员会让你进入并在线考试；达到及格分数才能获得证书。',
    'Every quiz and exam you take is saved. Open My Results to see your scores, and the dashboard shows your progress.': '你参加的每次测验和考试都会被保存。打开“我的成绩”查看分数，仪表板会显示你的进度。',
    'Labs are hands-on workspaces with real tools: a terminal, editors, portals and simulators. Each lab has a brief and tasks that are checked automatically. Open Labs to choose one.': '实验是带真实工具的动手工作区：终端、编辑器、门户和模拟器。每个实验都有说明和自动检查的任务。打开“实验”选择一个。',
    'Open Courses, choose a course and enroll. Each course has lessons with write-ups, quizzes, labs and runbooks, and your progress is saved.': '打开“课程”，选择一门课程并报名。每门课程都有讲义、测验、实验和操作手册，你的进度会被保存。',
    'Runbooks are step-by-step guides with commands for real tasks. Open Runbooks to browse them; many lessons link to theirs.': '操作手册是带命令的真实任务分步指南。打开“操作手册”浏览；许多课程都链接到对应的手册。',
    'Use the sign-in page to log in. If you forgot your password, use the reset link there; you will get a code by email to set a new one.': '使用登录页面登录。如果忘记密码，请使用那里的重置链接；你会通过电子邮件收到设置新密码的验证码。',
    'Change the language from the language picker at the bottom of the side menu. The whole platform, and I, switch to it at once.': '在侧边菜单底部的语言选择器中更改语言。整个平台和我都会立即切换。',
    'Use the support chat button at the bottom of the page to write to our team. An operator answers you there.': '使用页面底部的支持聊天按钮联系我们的团队，工作人员会在那里回复你。',
    'Open Languages to learn any of our 15 languages with a staged path, live conversation with the AI and a speaking test.': '打开“语言”，通过分阶段路径、与 AI 实时对话和口语测试学习我们的 15 种语言。',
    'Our desktop apps are on the Products page and in the Self-Study App Store, for Windows, macOS and Linux.': '我们的桌面应用在“产品”页面和 Self-Study 应用商店中，支持 Windows、macOS 和 Linux。',
    'The Leaderboard ranks every learner by what they earned in exams, quizzes and labs. Open it to see your place.': '排行榜按每位学习者在考试、测验和实验中获得的成绩排名。打开它查看你的位置。',
    'Hello! How can I help you learn today?': '你好！今天我能帮你学习什么？',
    'You are welcome! Anything else?': '不客气！还有别的吗？',
    'Goodbye, and good luck with your studies!': '再见，祝你学习顺利！',
    'Here is {v0}.': '这是{v0}。',
    'Here is what our {v0} says:': '我们的{v0}是这样说的：',
    'Key points': '要点',
    'Try it': '试一试',
    'From your courses': '来自你的课程',
    '🤖 Self-Study Assistant (automatic answer)': '🤖 Self-Study 助手（自动回答）',
    'Self-Study Assistant': 'Self-Study 助手',
    'Stop and send the voice message': "停止并发送语音消息",
    'Record a voice message': "录制语音消息",
    'Voice message - transcribing…': "语音消息 - 正在转写…",
    'Voice message - I could not hear any words in it.': "语音消息 - 我没有听到任何内容。",
    "Show the demonstration": "显示演示",
    "Show the lesson": "显示课程",
    "Noor is operating this": "Noor 正在操作",
    "Open it myself": "我自己打开",
    "To watch me work in the real playground, sign in with a plan that includes the labs.": "要观看我在真实练习环境中操作，请使用包含实验室的套餐登录。",
    "The playground did not open in time. Try Replay in a moment.": "练习环境未能及时打开。请稍后点击重播。",
    "{v0} step(s) could not be shown on this screen.": "有 {v0} 个步骤无法在此屏幕上显示。",
    "That network could not be built.": "无法构建该网络。",
    "A router joins different networks and is each network's gateway.": "路由器连接不同的网络，是每个网络的网关。",
    "A switch connects the devices of one network.": "交换机连接同一网络中的设备。",
    "A multilayer switch both switches and routes.": "三层交换机既能交换也能路由。",
    "A computer needs an IP address, a subnet mask and a default gateway.": "计算机需要 IP 地址、子网掩码和默认网关。",
    "A server offers services such as web, DNS or DHCP.": "服务器提供 Web、DNS 或 DHCP 等服务。",
    "A wireless access point lets laptops and phones join by Wi-Fi.": "无线接入点让笔记本电脑和手机通过 Wi-Fi 接入。",
    "A firewall decides which traffic may pass.": "防火墙决定哪些流量可以通过。",
    "This cloud stands for the Internet.": "这朵云代表互联网。",
    "Now the cables between them.": "现在连接它们之间的线缆。",
    "Finally, a ping from {v0} to {v1} to prove the network works.": "最后，从 {v0} ping 到 {v1}，证明网络可以正常工作。",
    "Gladly! What should I teach you? For example Python, SQL, networking, AWS, Docker or building a computer. Say \"show me\" and I will do it in the real playground.": "乐意之至！你想让我教你什么？例如 Python、SQL、网络、AWS、Docker 或组装电脑。说“演示给我看”，我会在真实的练习环境中操作。",
    "Opening your {v0} playground…": "正在打开你的 {v0} 练习环境…",
    "Opening the playground and preparing the demonstration…": "正在打开练习环境并准备演示…",
    "I will show you in your {v0} playground, step by step.": "我会在你的 {v0} 练习环境中一步一步演示给你看。",
    "I could not plan the next step just now. Press Replay to try again.": "我暂时无法规划下一步。请点击重播再试一次。",
};

export default assistant;
