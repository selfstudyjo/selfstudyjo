/**
 * Courses, homework, exams, quizzes, certificates, the leaderboard, runbooks,
 * the labs, and both proctor screens — Chinese (Simplified).
 *
 * Three distinctions this file keeps that English collapses:
 *
 *  - **Exam vs quiz.** 考试 for the invigilated exam with a proctor and a
 *    certificate, 小测 for the quiz inside a lesson. Using 测验 for both leaves
 *    a student unable to tell which one they can retake from the course page.
 *  - **Measure words.** 门 for a course, 道 for a question, 节 for a lesson,
 *    张 for a certificate, 位 for a person, 台 for a device. English has none
 *    of these and 个 for all of them is the clearest sign of a translation
 *    nobody read back.
 *  - **The commands in the labs are not translated.** `ls -la` is `ls -la` in
 *    every language, and a student who copies a translated command gets one
 *    that does not run. Only the prose around them is Chinese — the same
 *    decision `rtl.css` makes in CSS for `<pre>` and `<code>`.
 */

import type { Catalogue } from '../../index';

const learning: Catalogue = {
    /* ---------------------------------------------------------------- *
     * Courses
     * ---------------------------------------------------------------- */
    'Explore Courses': '浏览课程',
    'Expand your knowledge with our curated courses': '通过我们精选的课程拓展你的知识',
    'Loading courses...': '正在加载课程……',
    'Unable to load courses': '无法加载课程',
    'No courses found': '未找到课程',
    'Search courses...': '搜索课程……',
    'Showing {v0} of {v1} courses': '显示 {v0} / {v1} 门课程',
    'Page {v0} of {v1} • {v2} total courses': '第 {v0} / {v1} 页 • 共 {v2} 门课程',
    'for "{v0}"': '关于“{v0}”',
    'Sort by:': '排序方式：',
    'Newest First': '最新优先',
    'Oldest First': '最早优先',
    'Title (A-Z)': '标题（A–Z）',
    'Title (Z-A)': '标题（Z–A）',

    'Back to Courses': '返回课程',
    'Not available to you': '你无权使用',
    'This part of the course is not available to you': '你无权使用本课程的这一部分',
    'The course administrator has limited who can open the lessons of this course.': '课程管理员限制了可以打开本课程课节的人员。',
    'The course administrator has limited who can open the labs of this course.': '课程管理员限制了可以打开本课程实验的人员。',
    'The course administrator has limited who can take the exams of this course.': '课程管理员限制了可以参加本课程考试的人员。',
    'The course administrator has limited who can take the quizzes of this course.': '课程管理员限制了可以参加本课程测验的人员。',
    'The course administrator has limited who can open the runbooks of this course.': '课程管理员限制了可以打开本课程操作手册的人员。',
    'If you think you should have access, contact support@selfstudyjo.com.': '如果你认为应当有权访问，请联系 support@selfstudyjo.com。',
    'All courses': '全部课程',
    'Loading course details...': '正在加载课程详情……',
    'Unable to load course': '无法加载课程',
    'Lessons': '课时',
    'No lessons available for this course yet.': '此课程还没有课时。',
    'Reading Material': '阅读材料',
    'Source Code': '源代码',
    'Runbook': '操作手册',

    /* ---------------------------------------------------------------- *
     * One lesson's page.
     *
     * 课时正文 for the write-up, not 内容: 内容 alone over a page that also
     * carries a discussion and a homework list reads as "the contents of this
     * page" rather than "the text of this lesson".
     *
     * 讨论 for the lesson's comments rather than 评论 — the course page's list
     * is remarks about a course, a lesson's is a thread of questions about one
     * topic, and a student looking for where to ask scans for the first word.
     * ---------------------------------------------------------------- */
    'Loading lesson…': '正在加载课时……',
    'Unable to load this lesson': '无法加载此课时',
    'Back to the course': '返回课程',
    'Open Lesson': '打开课时',
    'Lesson content': '课时正文',
    'This lesson has no write-up yet.': '此课时还没有正文。',
    'The reading material above covers it in the meantime.':
        '目前可以先看上面的阅读材料。',
    'On this page': '本页内容',
    'Lessons in this course': '本课程的课时',
    'Discussion': '讨论',
    'Ask about this lesson… Use @ to mention someone':
        '就本课时提问……用 @ 提到某人',
    'No comments on this lesson yet. Be the first to ask.':
        '此课时还没有评论。来做第一个提问的人。',
    'Copied': '已复制',
    '{v0} min read': '阅读约 {v0} 分钟',
    '{v0} of {v1}': '第 {v0} / {v1}',
    'Take Quiz': '开始小测',
    'Homework ({v0})': '作业（{v0}）',
    'Comments': '评论',
    'Add a Comment': '添加评论',
    'Delete comment': '删除评论',
    'No comments yet. Be the first to share your thoughts!': '还没有评论。来做第一个分享想法的人！',
    'Please': '请',
    'login': '登录',
    'to comment': '后发表评论',

    /* ---------------------------------------------------------------- *
     * Homework
     * ---------------------------------------------------------------- */
    'Homework': '作业',
    'Loading homework...': '正在加载作业……',
    'Unable to load homework': '无法加载作业',
    'Lesson: {v0}': '课时：{v0}',
    'Assignment Content': '作业内容',
    'Homework Materials': '作业材料',
    'Submitted': '已提交',
    'Not Submitted': '未提交',
    'Submitted {v0}': '提交于 {v0}',
    'Submitted Work': '已提交的作业',
    'Submission Notes:': '提交备注：',
    'Submission URL': '提交链接',
    'Your Submission': '你的提交',
    'View Your Submission': '查看你的提交',
    'Edit Submission': '修改提交',
    'Description / Notes': '说明 / 备注',
    'Provide a link to your work (GitHub repository, Google Drive, CodePen, etc.)':
        '请提供作业链接（GitHub 仓库、Google Drive、CodePen 等）',
    'Open in new tab': '在新标签页中打开',
    'Preview not available. Please use the link above to view the content.':
        '无法预览，请使用上方链接查看内容。',
    'This Google Docs link cannot be embedded. Please use the link below to view the document:':
        '此 Google Docs 链接无法嵌入，请使用下方链接查看文档：',

    /* ---------------------------------------------------------------- *
     * Exams — the list
     * ---------------------------------------------------------------- */
    'View and schedule your exams': '查看并预约你的考试',
    'Loading exams...': '正在加载考试……',
    'Error Loading Exams': '加载考试出错',
    'No Exams Available': '暂无可参加的考试',
    'There are no exams available at the moment.': '目前没有可参加的考试。',
    'No Matching Exams': '没有匹配的考试',
    'No exams match your search "{v0}".': '没有考试匹配“{v0}”。',
    'Search exams by title or course...': '按标题或课程搜索考试……',
    'Start Exam': '开始考试',
    'Login to Schedule': '登录后预约',
    'Next Appointment:': '下次预约：',
    'Course: {v0}': '课程：{v0}',
    'Times Taken:': '参加次数：',
    'Your Latest Score:': '你最近的分数：',

    /* ---------------------------------------------------------------- *
     * Taking an exam
     * ---------------------------------------------------------------- */
    'Loading exam...': '正在加载考试……',
    'Question': '题目',
    'Question {v0}': '第 {v0} 题',
    'Time Remaining': '剩余时间',
    'Time Left:': '剩余时间：',
    'Time Spent:': '已用时间：',
    'Clear Answer': '清除答案',
    'Flagged': '已标记',
    'Flagged:': '已标记：',
    'Flagged Questions': '已标记的题目',
    'Answered': '已作答',
    'Answered:': '已作答：',
    'Unanswered:': '未作答：',
    'Total Questions:': '题目总数：',
    'Correct Answers:': '正确题数：',
    'Current': '当前',
    'Summary': '概览',
    'Review Answers': '检查答案',
    'Submit Exam': '提交考试',
    'Finish': '完成',
    'Exam Completed': '考试已完成',
    'Appointment Status:': '预约状态：',
    'Are you sure you want to submit?': '确定要提交吗？',
    'You cannot change your answers after submission.': '提交后将无法修改答案。',

    /* ---------------------------------------------------------------- *
     * Quizzes — 小测 throughout, see the header.
     * ---------------------------------------------------------------- */
    'Quiz Instructions': '小测说明',
    'Quiz: {v0}': '小测：{v0}',
    'Start Quiz': '开始小测',
    'Submit Quiz': '提交小测',
    'Retake Quiz': '重做小测',
    'Return to Course': '返回课程',
    'Unable to load quiz': '无法加载小测',
    'Your Score': '你的分数',
    'Score: {v0} points': '得分：{v0} 分',
    'Questions: {v0}': '题目：{v0} 道',
    'Total Questions: {v0}': '题目总数：{v0} 道',
    'Time Limit: {v0} minutes': '时间限制：{v0} 分钟',
    'Time: {v0}': '用时：{v0}',
    'Passing Score: 70%': '及格分数：70%',
    'Progress: {v0}/{v1}': '进度：{v0}/{v1}',
    'Flag questions to review later': '标记题目以便稍后检查',
    'Flagged ({v0})': '已标记（{v0}）',
    'No flagged questions': '没有标记的题目',
    'Correct Answer': '正确答案',
    'No answers available for this question.': '此题没有可用的选项。',

    /* ---------------------------------------------------------------- *
     * Results
     * ---------------------------------------------------------------- */
    'Back to Results': '返回成绩',
    'Review {v0}': '查看 {v0}',
    'Correct': '正确',
    'Your answer': '你的答案',
    'Date: {v0}': '日期：{v0}',
    'Exam Results': '考试成绩',
    'Loading exam results...': '正在加载考试成绩……',
    'Loading quiz results...': '正在加载小测成绩……',
    'No exam results yet.': '还没有考试成绩。',
    'No quiz results yet.': '还没有小测成绩。',
    'No data to display': '没有可显示的数据',
    'Line Chart': '折线图',
    'All': '全部',
    'Taken: {v0}': '参加时间：{v0}',

    /* ---------------------------------------------------------------- *
     * Certificates. The certificate face reads as a printed document.
     * ---------------------------------------------------------------- */
    'Certificate of {v0}': '{v0}证书',
    'Certified': '已认证',
    'This is to certify that': '兹证明',
    'has successfully {v0}': '已成功{v0}',
    'as part of the course': '作为课程的一部分',
    'Certificate ID': '证书编号',
    'Date of issue': '颁发日期',
    'Valid until': '有效期至',
    'Study hours': '学习时长',
    'Official Certification Authority': '官方认证机构',
    'Print': '打印',
    'Share achievement': '分享成就',
    'Share your achievement': '分享你的成就',
    'Copy link': '复制链接',
    'Copy post': '复制文案',
    'More apps': '更多应用',
    'Accessing certificate data ...': '正在读取证书数据……',
    'Signal interference': '信号受到干扰',
    'Re‑establish connection': '重新建立连接',
    'Return to command centre': '返回控制中心',

    'View all your course and exam certificates': '查看你的全部课程与考试证书',
    'Complete courses to earn certificates': '完成课程即可获得证书',
    'Pass exams to earn certificates': '通过考试即可获得证书',
    'Try adjusting your search': '试着调整搜索条件',
    'Completion Date:': '完成日期：',
    'Expiry Date:': '到期日期：',
    'Hours Completed:': '已完成学时：',
    'Taken Date:': '参加日期：',
    'ID: {v0}...': '编号：{v0}……',

    'Browse all course and exam certificates': '浏览全部课程与考试证书',
    'Search by user, course, exam...': '按用户、课程或考试搜索……',
    'Showing {v0} of {v1} certificates': '显示 {v0} / {v1} 张证书',
    'Try adjusting your search criteria': '试着调整搜索条件',
    'No exam certificates have been issued yet': '尚未颁发任何考试证书',
    'No course certificates have been issued yet': '尚未颁发任何课程证书',
    'All Status': '全部状态',
    'Sort by Date': '按日期排序',
    'Sort by User': '按用户排序',
    'Grid view': '网格视图',
    'List view': '列表视图',
    'View Certificate': '查看证书',
    'User': '用户',
    'User Avatar': '用户头像',
    'Exam': '考试',
    'Hours': '学时',
    'Hours:': '学时：',
    'Completed:': '完成于：',
    'Completion Date': '完成日期',
    'Expiry Date': '到期日期',
    'Taken Date': '参加日期',
    'Taken:': '参加时间：',

    /* ---------------------------------------------------------------- *
     * Runbooks
     * ---------------------------------------------------------------- */
    'Step-by-step guides and tutorials': '分步指南与教程',
    'Loading runbooks...': '正在加载操作手册……',
    'Failed to load runbooks': '加载操作手册失败',
    'No runbooks available at the moment': '目前没有可用的操作手册',
    'No runbooks found': '未找到操作手册',
    'Search runbooks...': '搜索操作手册……',
    'Try a different search term': '试试其他搜索词',
    'View Details →': '查看详情 →',
    'Back to Runbooks': '返回操作手册',
    'Loading runbook...': '正在加载操作手册……',
    'Failed to load runbook': '加载操作手册失败',
    'No steps available': '没有可用的步骤',
    'This runbook doesn\'t have any steps yet.': '此操作手册还没有任何步骤。',

    /* ---------------------------------------------------------------- *
     * The labs (app 11). Commands stay English — see the header.
     * ---------------------------------------------------------------- */
    'No Lab Access': '没有实验室权限',
    'Your plan doesn\'t include the virtual labs. Add the lab feature to your subscription to open the SQL, Linux and Python sandboxes.':
        '你的套餐不包含虚拟实验室。在订阅中添加实验室功能，即可使用 SQL、Linux 和 Python 沙箱。',
    'SQL Query Editor': 'SQL 查询编辑器',
    'SQL Error:': 'SQL 错误：',
    'Python Code Editor': 'Python 代码编辑器',
    'Python Error:': 'Python 错误：',
    'Database Tables': '数据库表',
    'End each query with a semicolon (;)': '每条查询请以分号（;）结束',
    'No results yet. Run a query to see results here.': '还没有结果。执行查询后结果会显示在这里。',
    '{v0} row(s) returned': '返回 {v0} 行',
    'Last query: {v0}...': '上次查询：{v0}……',
    'Output': '输出',
    'Run your Python code to see output here.': '运行 Python 代码后输出会显示在这里。',
    'Clear screen': '清屏',
    'Clear terminal': '清空终端',
    'Quick Commands (Click to insert)': '常用命令（点击插入）',
    'Quick Examples': '快速示例',
    'Quick Tips': '小提示',
    /* ---- The labs: the four strings that were still literals ---- */
    'Running...': '正在执行……',
    'Run Query': '执行查询',
    'Run Code': '运行代码',
    'Enter your SQL query here...': '在此输入 SQL 查询……',
    'List files': '列出文件',
    'List files with details': '列出文件及详细信息',
    'Current directory': '当前目录',
    'Print working directory': '显示当前工作目录',
    'Current user': '当前用户',
    'Display current user': '显示当前用户',
    'Date & time': '日期与时间',
    'Show current date and time': '显示当前日期和时间',
    'Create directory': '创建目录',
    'Create folder': '创建文件夹',
    'Create file': '创建文件',
    'Create empty file': '创建空文件',
    'Print text': '输出文本',
    'Hello World': 'Hello World',
    'For Loop': 'for 循环',
    'Function': '函数',
    'Format': '格式化',
    'File I/O': '文件读写',
    'Use': '使用',
    'Try:': '试试：',
    'to see table structure': '查看表结构',
    'to view all data': '查看全部数据',

    /* ---------------------------------------------------------------- *
     * The leaderboard (apps 20 + 24)
     *
     * A public page, so the explanatory prose is translated in full rather
     * than summarised — the point of those paragraphs is that the ranking
     * rules are not a mystery, and a shortened version would make them one.
     * ---------------------------------------------------------------- */
    'Self Study Leaderboard': 'Self Study 排行榜',
    'Open leaderboard': '打开排行榜',
    'Every exam passed, quiz cleared and certificate earned across the platform, ranked. No account needed — this page is public.':
        '平台上通过的每一场考试、完成的每一次小测、获得的每一张证书，都在这里排名。无需账户 —— 此页面公开可见。',
    'The board could not be loaded': '无法加载排行榜',
    'The board is empty': '排行榜为空',
    'Nothing has been earned across the platform yet. The first exam passed, quiz cleared or certificate issued will appear here.':
        '平台上还没有任何成绩。第一场通过的考试、完成的小测或颁发的证书都会出现在这里。',
    'Nothing ranked for this period': '此期间没有排名数据',
    'No exam, quiz or certificate was earned in the last {v0} days. Try a longer period.':
        '过去 {v0} 天内没有考试、小测或证书记录。请尝试更长的时间范围。',
    'Showing a partial board — {v0} did not answer. A replica is probably still waking up; try Refresh in a moment.':
        '当前排行榜不完整 —— {v0} 未响应。可能有副本仍在唤醒中，请稍后点击刷新。',
    'Built from {v0} of {v1} public collections across the exam, certificate and lab services. Figures are recomputed in the browser each time this page is opened.':
        '基于考试、证书与实验服务的 {v1} 个公开数据集中的 {v0} 个构建。每次打开此页面时，数据都会在浏览器中重新计算。',
    'Learner': '学习者',
    'Learners ranked by points. Rank is always the points rank, whatever the table is sorted by.':
        '学习者按积分排名。无论表格按哪一列排序，名次始终是积分名次。',
    'Find a learner': '查找学习者',
    'No learner matches “{v0}”.': '没有学习者符合“{v0}”。',
    'Clear the search': '清除搜索',
    'Filter the board': '筛选排行榜',
    'Full ranking': '完整排名',
    'The ranking': '排名',
    'The rules behind it': '排名规则',
    'How points work': '积分规则',
    'Points': '积分',
    'Points earned · {v0}': '获得积分 · {v0}',
    'Credentials': '证书凭证',
    'Progress': '进度',
    'Period': '时间范围',
    'Sort': '排序',
    'Sort the board by': '排行榜排序方式',
    'Show all time': '显示全部时间',
    'Show {v0} more': '显示另外 {v0} 条',
    'Showing {v0} of {v1}': '显示 {v0} / {v1}',
    'Rank {v0}': '第 {v0} 名',
    'NEW': '新',
    'Not ranked in the previous period': '上一时段未上榜',
    'vs previous {v0} days': '与前 {v0} 天相比',
    'Most recent': '最新',
    'Most studied': '学习最多',
    'Score distribution': '分数分布',
    'Achievements over time': '成就随时间变化',
    'Trends': '趋势',
    'Top three learners': '前三名学习者',
    'Platform totals': '平台总计',
    'Pass rate': '通过率',
    'Average score': '平均分',
    'Avg score': '平均分',
    'avg': '平均',
    'Exam passed': '通过考试',
    'Quiz passed': '完成小测',
    'Exam certificate': '考试证书',
    'Course certificate': '课程证书',
    'Distinction · best attempt {v0} or above': '优异 · 最佳成绩达到 {v0} 或以上',
    'no scored assessment': '没有计分的测评',
    '{v0} of {v1} assessments': '{v1} 项测评中的 {v0} 项',
    '{v0} of {v1} ranked': '{v1} 人中有 {v0} 人上榜',
    'across {v0} {v1}': '涵盖 {v0} {v1}',
    'One attempt each.': '每项只算一次。',
    'Counted over each learner\'s best attempt at each assessment, so a retake never appears twice.':
        '按每位学习者在每项测评中的最佳成绩计算，因此重考不会重复计入。',
    'Only your best attempt at any exam or quiz counts, so re-sitting something you have already passed does not move you up.':
        '任何考试或小测只计入你的最佳成绩，因此重考已通过的项目不会提升名次。',
    'An exam certificate is worth nothing.': '考试证书不计积分。',
    'It is issued automatically for a pass, and the pass already earned the points — scoring both would pay twice for one achievement. It is still counted as a credential.':
        '证书在通过考试时自动颁发，而通过本身已经计过积分 —— 两者都计等于一份成就付两次。它仍然会作为凭证计入。',
    'Failures stay on the record.': '未通过的记录会保留。',
    'They earn nothing and they count towards the pass rate, which is the only way that figure means anything.':
        '它们不计积分，但会计入通过率 —— 只有这样那个数字才有意义。',
    'Equal points share a rank.': '积分相同则名次相同。',
    'Two learners on the same total are both shown at the same number, and the next learner takes the rank after both of them.':
        '总分相同的两位学习者显示同一名次，下一位学习者的名次排在他们两人之后。',

    /* ---------------------------------------------------------------- *
     * Scheduling an exam (apps 20 + 21)
     * ---------------------------------------------------------------- */
    'Select an Exam': '选择考试',
    'Select Exam': '选择考试',
    'Choose the exam you want to schedule': '选择你要预约的考试',
    'Select a Proctor': '选择监考员',
    'Select Proctor': '选择监考员',
    'Choose an available proctor for your exam': '为你的考试选择一位有空的监考员',
    'Select Date': '选择日期',
    'Select Date & Time': '选择日期与时间',
    'Select New Date & Time': '选择新的日期与时间',
    'Choose an available time slot for your exam': '为你的考试选择一个可用时段',
    'Available Time Slots': '可用时段',
    'Please select a date to see available time slots': '请先选择日期以查看可用时段',
    'Next: Select Proctor': '下一步：选择监考员',
    'Next: Select Date & Time': '下一步：选择日期与时间',
    'Checking {v0}\'s availability…': '正在查询 {v0} 的可约时间……',
    'refreshing…': '正在刷新……',
    '{v0} has {v1} bookable {v2} in {v3}.': '{v0} 在 {v3} 有 {v1} 个可预约{v2}。',
    'No proctors are available right now.': '目前没有可用的监考员。',
    'Please try again later or contact an administrator.': '请稍后再试，或联系管理员。',
    'Date Not Available': '该日期不可用',
    'Every slot on this date has just been taken': '该日期的所有时段刚刚被约满',
    'Pick another date marked ✓ on the calendar': '请在日历上另选一个标记 ✓ 的日期',
    'Please select another date to schedule your exam.': '请另选一个日期来预约考试。',
    'You already have an appointment on this date.': '你在该日期已有预约。',
    'You already have an appointment on this date. Please select another date.':
        '你在该日期已有预约，请另选一个日期。',
    'Already scheduled for {v0}': '已预约 {v0}',
    'Currently scheduled': '当前已预约',
    'BOOKED': '已预约',
    'PASSED': '已通过',
    'RETRY': '可重考',
    'Exam already passed': '考试已通过',
    'Previous attempt failed - You can reschedule': '上次未通过 —— 你可以重新预约',
    'Confirm Booking': '确认预约',
    'Confirm Changes': '确认修改',
    'Continue to Reschedule': '继续改约',
    'Schedule Another': '再预约一场',
    'Processing...': '正在处理……',
    'Cancelling...': '正在取消……',
    'Go Back': '返回',
    'Back to {v0}': '返回{v0}',
    'View My Exams': '查看我的考试',
    'Yes, Cancel Appointment': '确认取消预约',
    'Are you sure you want to cancel this exam appointment?': '确定要取消这场考试预约吗？',
    'This action cannot be undone. The time slot will be made available for other students.':
        '此操作无法撤销。该时段将释放给其他学生。',
    'Appointment Details': '预约详情',
    'Current Appointment': '当前预约',
    'Current Appointment Details': '当前预约详情',
    'Current Schedule': '当前安排',
    'New Schedule': '新的安排',
    'Old Schedule': '原安排',
    'Review your current exam appointment': '查看你当前的考试预约',
    'Exam Details': '考试详情',
    'Proctor Details': '监考员详情',
    'Date & Time:': '日期与时间：',
    'Time:': '时间：',
    'Email:': '邮箱：',
    'Note:': '注意：',
    'Error': '出错',
    'Important Instructions': '重要说明',
    'Important Notes': '重要提示',
    'Arrive at least 10 minutes before your scheduled time': '请至少提前 10 分钟到场',
    'Make sure your webcam and microphone are working': '确认摄像头和麦克风工作正常',
    'Ensure you have a stable internet connection': '确保网络连接稳定',
    'Prepare your identification document': '准备好你的身份证件',
    'Clear your workspace of any prohibited materials': '清理桌面上所有违规物品',
    'The "Start Exam" button will appear 30 minutes before your appointment':
        '“开始考试”按钮会在预约时间前 30 分钟出现',
    'You can reschedule up to 2 days before the exam': '你可以在考试前 2 天之前改约',
    'You can reschedule up to 2 days before your current appointment':
        '你可以在当前预约时间前 2 天之前改约',
    'A new appointment will be created and the old appointment will be cancelled.':
        '将创建新的预约，原预约会被取消。',
    'You will create a new appointment with the selected date/time':
        '你将按所选日期和时间创建新的预约',
    'The old appointment will be cancelled automatically': '原预约会被自动取消',
    'The old time slot will become available for other students': '原时段将释放给其他学生',
    'Your old time slot will be made available to other students': '你原来的时段将释放给其他学生',

    /* ---------------------------------------------------------------- *
     * Exam approval — the two-room setup
     * ---------------------------------------------------------------- */
    'Review instructions and get ready for your exam': '阅读说明并做好考试准备',
    'Loading exam details...': '正在加载考试详情……',
    'No appointment chosen': '未选择预约',
    'This page shows one exam appointment, so it needs to know which one. Open it from your exams list and it will carry the details through.':
        '此页面只显示一场考试预约，因此需要知道是哪一场。请从考试列表中打开，详情会随之带入。',
    'Go to My Exams': '前往我的考试',
    'Exam starts in:': '距考试开始：',
    'Scheduled Time': '预约时间',
    'Starting Exam': '正在进入考试',
    'Proctor': '监考员',
    'Your exam proctor': '你的监考员',
    'Email on request': '邮箱按需提供',
    'Proctor Instructions': '监考说明',
    'Exam Instructions': '考试说明',
    'Please read the full exam instructions carefully before starting your exam.':
        '开始考试前，请仔细阅读完整的考试说明。',
    'Watch Full Video Instructions': '观看完整视频说明',
    'Watch the full video instructions before starting your exam.': '开始考试前请观看完整的视频说明。',
    'This video cannot be embedded. Please watch it in a new tab.': '此视频无法嵌入，请在新标签页中观看。',
    'You must read the full Exam Instructions and watch the complete Video Instructions before starting your exam. Failure to follow these instructions may result in exam disqualification.':
        '开始考试前，你必须阅读完整的考试说明并观看完整的视频说明。不遵守这些说明可能导致考试成绩被取消。',
    'Important:': '重要：',
    'Exam Rooms Setup': '考场设置',
    'Exam rooms will be assigned by your proctor.': '考场将由监考员分配。',
    'No Rooms Available': '暂无可用考场',
    'Join from two rooms:': '从两个房间加入：',
    'one room from your mobile (for proctor) and one room from your PC/laptop (for exam and screen sharing)':
        '一个用手机加入（供监考员查看），一个用电脑加入（用于答题和共享屏幕）',
    'Mobile Room': '手机房间',
    'PC/Laptop Room': '电脑房间',
    'Join Mobile Room': '用手机加入',
    'Join PC Room': '用电脑加入',
    'Join from your mobile device': '用你的手机加入',
    'Join from your PC or laptop': '用你的电脑加入',
    'This is where you\'ll take the exam': '你将在这里答题',
    'Keep this room open during exam': '考试期间请保持此房间开启',
    'Keep both rooms open throughout the entire exam': '整场考试期间请保持两个房间都开启',
    'For proctor to monitor your office environment': '供监考员查看你所在的环境',
    'For taking the exam and sharing your screen': '用于答题和共享屏幕',
    'Mobile camera setup:': '手机摄像头设置：',
    'Open the mobile room on your mobile device, enable camera, and point it to show your entire office/room so the proctor can monitor your environment':
        '在手机上打开手机房间，开启摄像头，并将其对准整个房间，以便监考员查看你所在的环境',
    'Point camera to show your office': '将摄像头对准你所在的房间',
    'Ensure your mobile camera shows your entire workspace': '确保手机摄像头能拍到你的整个工作区',
    'Screen sharing:': '屏幕共享：',
    'Enable screen sharing': '开启屏幕共享',
    'From the PC/laptop room, enable screen sharing so the proctor can see your exam screen':
        '在电脑房间中开启屏幕共享，以便监考员看到你的考试界面',
    'Do not disable screen sharing on your PC during the exam': '考试期间不要关闭电脑上的屏幕共享',
    'Enable camera and microphone': '开启摄像头和麦克风',
    'System Requirements': '系统要求',
    'Webcam enabled on both devices': '两台设备均已开启摄像头',
    'Microphone enabled on both devices': '两台设备均已开启麦克风',
    'Stable internet connection on both devices': '两台设备均有稳定的网络连接',
    'Modern browser (Chrome, Firefox, Edge) on both devices': '两台设备均使用现代浏览器（Chrome、Firefox、Edge）',
    'Follow all instructions provided by the proctor': '遵守监考员的所有指示',
    'The proctor will monitor both your mobile camera feed and PC screen':
        '监考员会同时查看你的手机画面和电脑屏幕',
    'The proctor may pause or terminate the exam if rules are violated':
        '如有违规，监考员可以暂停或终止考试',
    'The "Start Exam" button will be enabled when your proctor gives permission.':
        '监考员授权后，“开始考试”按钮才会启用。',
    'You can start the exam up to 30 minutes before your scheduled time.':
        '你最早可以在预约时间前 30 分钟开始考试。',
    'You can reschedule your exam up to 2 days before the scheduled time.':
        '你可以在考试时间前 2 天之前改约。',
    'Need to Reschedule?': '需要改约？',

    /* ---------------------------------------------------------------- *
     * The proctor's screens
     * ---------------------------------------------------------------- */
    'Exam appointments': '考试预约',
    'Welcome, {v0} ({v1})': '欢迎，{v0}（{v1}）',
    'Loading appointments...': '正在加载预约……',
    'No Appointments Yet': '还没有预约',
    'You don\'t have any exam appointments assigned to you.': '目前没有分配给你的考试预约。',
    'Nothing matches those filters': '没有符合筛选条件的内容',
    '{v0} appointment{v1} hidden by the filters above.': '上方筛选条件隐藏了 {v0} 条预约。',
    'Needs attention': '需要处理',
    'Today': '今天',
    'Upcoming': '即将进行',
    'Candidate': '考生',
    'Appointment': '预约',
    'Exam Title': '考试名称',
    'Booked': '已预约',
    'Cancelled': '已取消',
    'In Progress': '进行中',
    'Live': '进行中',
    'Live:': '进行中：',
    'Entered the room': '已进入考场',
    'No Reservation Yet': '尚未预约',
    'Filter by exam title': '按考试名称筛选',
    'Filter by username': '按用户名筛选',
    'From Date': '起始日期',
    'To Date': '截止日期',
    'Clear filters': '清除筛选',
    'Clear Filters': '清除筛选',
    'Showing:': '当前显示：',
    'Reference ids': '参考编号',

    'Exam Appointment Details': '考试预约详情',
    '← Back to Dashboard': '← 返回面板',
    'Loading appointment details...': '正在加载预约详情……',
    'Exam Control': '考试控制',
    'Let the candidate start': '允许考生开始',
    'Allow Student to Start Exam': '允许学生开始考试',
    'Revoke permission to start': '撤销开始权限',
    'They can start now. Revoking is allowed and takes effect immediately.':
        '考生现在可以开始。撤销权限是允许的，且立即生效。',
    'They cannot start until you allow it. Set a room link first.':
        '在你授权之前考生无法开始。请先设置考场链接。',
    'When checked, the student will be able to start the exam. Make sure rooms are set and you\'re ready to proctor.':
        '勾选后学生即可开始考试。请确认考场已设置好，并且你已做好监考准备。',
    '✅ Student has entered the exam': '✅ 学生已进入考试',
    'In the room': '已在考场',
    'Entered: {v0}': '进入时间：{v0}',
    'Student entered at: {v0}': '学生进入时间：{v0}',
    'Status Management': '状态管理',
    'Proctor Controls': '监考控制',
    'Appointment Information': '预约信息',
    'Appointment ID:': '预约 ID：',
    'Appointment Date:': '预约日期：',
    'Exam Time: {v0} minutes': '考试时长：{v0} 分钟',
    'Student Information': '学生信息',
    'Username: {v0}': '用户名：{v0}',
    'User ID: {v0}': '用户 ID：{v0}',
    'Proctor ID:': '监考员 ID：',
    'ID: {v0}': '编号：{v0}',
    'Current:': '当前：',
    'Not Set': '未设置',
    'Exam Rooms': '考场',
    'Add Rooms': '添加考场',
    'Edit Rooms': '编辑考场',
    'Save Rooms': '保存考场',
    'Save All Changes': '保存全部更改',
    'Saving...': '正在保存……',
    'Saving…': '正在保存……',
    'No rooms assigned yet': '尚未分配考场',
    'No room URL set': '未设置考场链接',
    'Room 1 URL:': '考场 1 链接：',
    'Room 2 URL:': '考场 2 链接：',
    'Room 1 is the main exam room': '考场 1 是主考场',
    'Room 2 is optional for backup or monitoring': '考场 2 为可选，用作备用或监控',
    'Optional: Backup room or monitoring room': '可选：备用考场或监控考场',
    'Enter the video conference URL (Zoom, Google Meet, etc.)': '请输入视频会议链接（Zoom、Google Meet 等）',
    'Tips for Room URLs:': '考场链接提示：',
    'Use a secure video conferencing service (Google Meet, Zoom, etc.)':
        '请使用安全的视频会议服务（Google Meet、Zoom 等）',
    'Make sure the student has access to the room': '确认学生能够进入该房间',
    'Test the links before saving': '保存前请先测试链接',
    'Test': '测试',
    'Test Link': '测试链接',
    'Recently': '最近',
    'Untitled Course': '未命名课程',
    'No description available': '暂无描述',
    'No description available.': '暂无描述。',
    'Unenroll from "{v0}"?': '要退出“{v0}”吗？',
    'Unknown Plan': '未知方案',
    'Untitled Homework': '未命名作业',
    /*
     * 课程路径 - 从测验、实验、操作手册或成绩返回课时。用 `课时` 而不是
     * `课程`：这一行的意义就在于"课时"和"课程"是两个不同的去处。
     */
    'Back to the lesson': '返回本课时',
    'The lesson': '课时',
    'Next lesson': '下一课时',
    'Keep going': '继续学习',
    'Related to this lesson': '与本课时相关',
    // Proctored or practice exams (2026-10-15).
    'Practice': '练习',
    'Practice exam': '练习考试',
    'Proctored exam': '监考考试',
    'No appointment and no proctor. Your score is recorded and earns leaderboard points like a quiz, but a practice exam never issues a certificate.': '无需预约，也没有监考老师。你的成绩会被记录，并像小测验一样计入排行榜积分，但练习考试从不颁发证书。',
    'Sat with your proctor at your booked time. Pass it and your certificate is issued automatically.': '在预约时间由监考老师监考完成。通过后将自动为你颁发证书。',
    'Practice result': '练习成绩',
    'Your score is recorded and counts on the leaderboard like a quiz. No certificate is issued for a practice exam — book a proctored exam to earn one.': '你的成绩已记录，并像小测验一样计入排行榜。练习考试不颁发证书——请预约监考考试来获得证书。',
    'Your certificate is being issued and will appear under My Certificates.': '你的证书正在颁发，稍后将显示在“我的证书”中。',
    'Book an appointment with an available proctor and sit the exam at that time. Pass it and your certificate is issued automatically.': '与空闲的监考老师预约，并在预约时间参加考试。通过后将自动为你颁发证书。',
    'Start right away with any active subscription - no appointment, no proctor. Your score is recorded and earns points like a quiz, but no certificate is issued.': '只要有任何有效订阅即可立即开始——无需预约，也没有监考老师。你的成绩会被记录并像小测验一样获得积分，但不颁发证书。',
    'Best practice score:': '最佳练习成绩：',
    '{v0}% ({v1} attempts)': '{v0}%（{v1} 次尝试）',
    'Practice now - no appointment, no certificate': '立即练习——无需预约，不颁发证书',
    'Practice now': '立即练习',
    // The exam paper window on a runbook (RunbookDocument.vue)
    'View the exam paper': '查看试卷',
    'Original PDF': '原始 PDF',
    'Open in a new tab': '在新标签页中打开',
    'Exam paper': '试卷',
    'Close this window to follow the solution steps one by one.': '关闭此窗口，逐步按照解答步骤操作。',
    'Animated explanation': '动画讲解',
    'Stop voice': '停止语音',
    'Listen and watch': '边听边看',
    'Watch': '观看',
    'Animated lesson summary': '课程动画摘要',
    'Animated walkthrough': '步骤动画讲解',
};

export default learning;
