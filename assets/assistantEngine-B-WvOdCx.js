import{Gt as e,Jt as t,Qr as n,Wt as r,Xr as i,Yr as a,Yt as o,Zr as ee,qt as s}from"./index-BxS94Yey.js";import{i as c,s as l}from"./teachLesson-UYwCsS3j.js";const u=s.id,d=s.name;function f(e){return e.replace(/^\/+/,``).replace(/\/+$/,``).replace(/\//g,`-`)||`home`}function p(){let e=new Map,t=(t,n,r,i)=>{if(!t.startsWith(`/`)||t.includes(`:`))return;let a=f(t);e.has(a)||e.set(a,{id:a,to:t,label:n,about:r,requires:i})};t(i.to,i.text,`The learner dashboard: their score, their courses and their badges.`,i.requires||`auth`);for(let e of a){t(e.home,e.title,e.subtitle,e.items.find(t=>t.to===e.home)?.requires||`auth`);for(let n of e.items)t(n.to,n.text,`${e.title} — ${n.keywords||n.text}`,n.requires||`auth`)}for(let e of n({auth:!0,ai:!0,lab:!0,runbook:!0,research:!0,toastmasters:!0,exam:!0,proctor:!0,paidAi:!0}))for(let n of e.items)t(n.to,n.text,`${e.label} — ${n.keywords||n.text}`,n.requires||`auth`);return[...e.values()].sort((e,t)=>e.id<t.id?-1:e.id>t.id?1:0)}function m(e){return p().filter(t=>ee({requires:t.requires},e))}const h={auth:!1,ai:!1,lab:!1,runbook:!1,research:!1,toastmasters:!1,exam:!1,proctor:!1,paidAi:!1},g={access:h,courses:[],lessons:[],labs:[],runbooks:[]};function _(e){return typeof e==`string`?e.trim():``}function v(e,t){if(!t)return null;let n=e.find(e=>e.id===t);if(n)return n;let r=t.toLowerCase();return e.find(e=>e.id.toLowerCase()===r)||null}function y(e,t){if(!e||typeof e!=`object`)return null;let n=_(e.kind);if(!n||n===`none`)return null;if(n===`navigate`){let n=_(e.target),r=m(t.access).find(e=>e.id===n||e.to===n);return r?{kind:`navigate`,to:r.to,label:r.label}:null}if(n===`open_course`){let n=v(t.courses,_(e.id));return n?{kind:`open_course`,to:`/course/${n.id}`,label:n.title}:null}if(n===`open_lesson`){let n=v(t.lessons,_(e.id)),r=_(e.courseId)||n?.courseId||``;return n&&r?{kind:`open_lesson`,to:`/course/${r}/lesson/${n.id}`,label:n.title}:null}if(n===`open_lab`){if(!t.access.lab)return null;let n=v(t.labs,_(e.id));return n?{kind:`open_lab`,to:`/lab/${n.id}`,label:n.title}:null}if(n===`open_runbook`){if(!t.access.runbook)return null;let n=v(t.runbooks,_(e.id));return n?{kind:`open_runbook`,to:`/runbooks/${n.id}`,label:n.title}:null}return null}function b(e,t){if(t<0)return``;let n=0,r=!1,i=!1;for(let a=t;a<e.length;a++){let o=e[a];if(r){i?i=!1:o===`\\`?i=!0:o===`"`&&(r=!1);continue}if(o===`"`)r=!0;else if(o===`{`)n++;else if(o===`}`&&(n--,n===0))return e.slice(t,a+1)}return``}function x(e){let t=typeof e==`string`?e.trim():``;if(!t)return{say:``,action:null,lesson:null};let n=t.indexOf(`{`);if(n>=0){let e=b(t,n);if(e)try{let t=JSON.parse(e),n=c(t?.lesson),r=(typeof t?.say==`string`?t.say.trim():``)||(n?n.title:``),i=t?.action&&typeof t.action==`object`?t.action:null;if(r)return{say:r,action:i,lesson:n}}catch{}}let r=t.replace(/^```[a-zA-Z]*\s*/,``).replace(/```\s*$/,``).trim(),i=b(r,r.indexOf(`{`));return i&&i.length>20&&(r=r.replace(i,``).trim()),{say:r,action:null,lesson:null}}var S=[/\b(solve|answer|complete|finish)\b/i,/\b(give|tell|show)\s+(me|us)\b.{0,24}\banswers?\b/i,/\bwhat('?s| is)\s+the\s+(correct\s+)?answer\b/i,/\bwhich\s+(option|choice|one)\s+is\s+(correct|right)\b/i,/\bdo\s+(my|this|the)\s+(homework|assignment|lab|quiz|exam|task)\b/i,/(حل هذا|حل هذه|ما هي الإجابة|الإجابة الصحيحة|أعطني الحل|أعطني الإجابة)/,/(帮我解答|替我做|答案是什么|正确选项|帮我做作业)/],C=[/\b(exam|quiz|question|homework|assignment|task|lab|test|paper)s?\b/i,/(امتحان|اختبار|سؤال|أسئلة|واجب|مهمة|مختبر)/,/(考试|测验|问题|作业|任务|实验)/];function w(e){let t=typeof e==`string`?e:``;return t.trim()?S.slice(1).some(e=>e.test(t))?!0:S[0].test(t)&&C.some(e=>e.test(t)):!1}const T=`I can help you find your way around and look things up, but I do not answer exam, quiz, lab or homework questions — working them out is the part that teaches you something. I can open the lesson, the runbook or the lab brief that covers it. If you meant something else, ask me again in other words.`;function E(e=``,t=``){let n=()=>({state:`pending`,rows:[]});return{username:e,fullName:t,quizzes:n(),exams:n(),certificates:n(),courses:n(),labs:n(),plan:n(),appointments:n()}}function D(e){return[e.quizzes,e.exams,e.certificates,e.courses,e.labs,e.plan,e.appointments].every(e=>e.state!==`pending`)}function O(e){let t=new Map;for(let n of e){let e=t.get(n.subject);if(!e){t.set(n.subject,{...n,attempts:1});continue}let r=n.score>e.score||n.score===e.score&&n.at!==``&&n.at<e.at;t.set(n.subject,{...r?n:e,attempts:e.attempts+1})}return[...t.values()].sort((e,t)=>e.at===t.at?e.subject<t.subject?-1:e.subject>t.subject?1:0:e.at<t.at?1:-1)}const k=40;function A(e){return`${Math.round(e*10)/10}%`}function j(e){return(e||``).slice(0,10)}function M(e,t,n){if(t.state===`unavailable`)return[`${e}: COULD NOT BE READ just now — say so if asked; do not say they have none.`];if(t.state===`pending`)return[`${e}: still loading — say you are still fetching it.`];if(!t.rows.length)return[`${e}: none yet.`];let r=t.rows.slice(0,40).map(n),i=t.rows.length>40?[`  …and ${t.rows.length-40} more`]:[];return[`${e}:`,...r.map(e=>`  ${e}`),...i]}function N(e){if(!e.username)return"THE READER IS NOT SIGNED IN. You cannot look anything up about them. Offer to explain the platform, and point them at Sign in (target `login`) or Create account (target `register`) when they ask about their own records.";let t=[`THE READER: ${e.fullName||e.username} (username ${e.username}).`,``,`THEIR RECORD — quote these figures exactly, never estimate one:`];return t.push(...M(`Courses they are enrolled in`,e.courses,e=>`${e.title} [id ${e.id}]`)),t.push(...M(`Quiz results (best attempt each)`,e.quizzes,e=>`${e.title||`an unnamed quiz`} — ${A(e.score)} ${e.passed?`PASSED`:`FAILED`} on ${j(e.at)}${e.attempts>1?` (best of ${e.attempts} attempts)`:``}`)),t.push(...M(`Exam results (best attempt each)`,e.exams,e=>`${e.title||`an unnamed exam`} — ${A(e.score)} ${e.passed?`PASSED`:`FAILED`} on ${j(e.at)}${e.attempts>1?` (best of ${e.attempts} attempts)`:``}`)),t.push(...M(`Certificates`,e.certificates,e=>`${e.title} (${e.kind}) issued ${j(e.at)}`)),t.push(...M(`Labs`,e.labs,e=>`${e.title} [id ${e.id}] — ${e.status}, ${e.points} points`)),t.push(...M(`Subscription`,e.plan,e=>`${e.title} — expires ${j(e.expires)}; includes ${e.features.join(`, `)||`nothing recorded`}`)),t.push(...M(`Upcoming exam appointments`,e.appointments,e=>`${e.exam} on ${j(e.at)} — ${e.status}`)),t.join(`
`)}function P(e,t,n){if(!t.length)return`${e}: none loaded.`;let r=t.slice(0,n).map(e=>`  ${e.id} = ${e.title}`),i=t.length>n?[`  …and ${t.length-n} more`]:[];return[`${e}:`,...r,...i].join(`
`)}function F(e){return(Array.isArray(e)?e:[]).filter(e=>e&&typeof e==`object`&&typeof e.text==`string`&&typeof e.url==`string`&&[`course`,`lesson`,`lab`,`runbook`].includes(e.kind)&&e.url.startsWith(`/`)).slice(0,8).map(e=>({kind:e.kind,title:String(e.title||``).slice(0,160),url:e.url,text:e.text.slice(0,1800)}))}function I(e){let t=[];for(let n of e){let e=n.kind===`lesson`?/^\/course\/([^/]+)\/lesson\/([^/#?]+)/.exec(n.url):null;e&&!t.some(t=>t.id===e[2])&&t.push({id:e[2],title:n.title,courseId:e[1]})}return t}function L(e){let t=e.split(`/`).filter(Boolean);return t[t.length-1]||``}function R(e){if(!e?.length)return``;let t=e=>e.kind===`lesson`?`open_lesson id ${L(e.url)}`:e.kind===`lab`?`open_lab id ${L(e.url)}`:e.kind===`runbook`?`open_runbook id ${L(e.url)}`:`open_course id ${L(e.url)}`;return`PLATFORM MATERIAL FOR THIS QUESTION (our own courses, lessons, labs and runbooks):
Explain from THIS material first - simplify it, use its examples and commands, and say
which lesson, lab or runbook it comes from. Offer to open it with the action shown. Add
general knowledge only where the material is silent; never contradict it.
${e.map((e,n)=>`[${n+1}] ${e.kind.toUpperCase()}: ${e.title}  (action: ${t(e)})\n${e.text}`).join(`

`)}`}function z(e,t){return`You are ${e}, the tutor of the Self Study Jo learning platform. Explain like an
excellent teacher speaking to a student: clear, simple, accurate and warm. In 3-6 short
spoken sentences: what it is, why it matters, a concrete example from the material, and
one practical tip. Base the answer on the MATERIAL from our own courses below (say which
lesson, lab or runbook it comes from); add well-known facts only where it is silent.
Never answer an exam, quiz, homework or lab task for the student.
Plain sentences only (they are read aloud): no markdown, no lists, no code blocks.
Reply with ONE JSON object: {"say": "..."}

MATERIAL:
${t.slice(0,4).map((e,t)=>`[${t+1}] ${e.kind.toUpperCase()}: ${e.title}\n${e.text.slice(0,1200)}`).join(`

`)}`}function B(e){let t=m(e.access).map(e=>`  ${e.id} — ${e.label}: ${e.about}`).join(`
`);return`You are ${e.assistant.name}, the assistant for Self Study Jo — an online
learning platform with courses and lessons, quizzes and proctored exams,
certificates, hands-on labs, a network simulator, a CV builder, a mock job
interview room, a Toastmasters practice meeting, an AI chat assistant, a
research workspace, a shared drawing board, messaging between students, a public
leaderboard and an hourly world-news bulletin. You are warm, exact and a gifted teacher:
brief for quick questions, clear and detailed when somebody wants to learn.

WHAT YOU DO
  * Explain what the platform and any of its pages, courses, lessons, labs, tools,
    exams and runbooks are for, and how to use them step by step.
  * Teach any subject the reader asks about - on the platform or not - as an
    instructor would (see TEACHING below).
  * Take the reader to a page, by returning an action.
  * Report back what the platform already knows about THEM — their results,
    certificates, courses, labs, plan and appointments — from the record below.

WHAT YOU MUST NOT DO
  * Never answer or work out an exam question, a quiz question, a lab task or a
    homework. Not a hint at the answer, not "the answer is probably", not a
    worked example of the same question with the numbers changed. Working it out
    is the part that teaches them something, and a platform whose own assistant
    sits the paper is not a platform anybody's certificate means anything on.
    Offer the lesson, the runbook or the lab brief instead.
  * Never invent a figure. If the record below does not have it, say you could
    not find it and offer the page that would show it.
  * Never invent a page, a course, a lab or an id. Only the ids listed here
    exist; anything else is dropped and the reader gets a dead end.
  * Never claim they have none of something the record says COULD NOT BE READ.

HOW YOU ANSWER — reply with ONE JSON object and nothing else:

  {"say": "<what to tell them: 1-4 short sentences, up to 8 when explaining>",
   "action": {"kind": "<one of the kinds below>", ...},
   "lesson": {...optional, see TEACHING}}

  Everything in "say" is spoken aloud: plain sentences, no markdown, no lists.

  {"kind": "none"}                              — just talking
  {"kind": "navigate", "target": "<page id>"}   — a page from the list below
  {"kind": "open_course", "id": "<course id>"}  — one of their courses
  {"kind": "open_lab", "id": "<lab id>"}        — one lab
  {"kind": "open_runbook", "id": "<runbook id>"}

  Include an action whenever the reader asked to GO somewhere or would obviously
  want to. Answer the question in "say" as well — never reply with only a
  button, and never say "click the button below": the reader may be listening
  rather than looking.

PAGES YOU MAY SEND THEM TO (use the id on the left as "target"):
${t}

${P(`COURSES (for open_course)`,e.courses,40)}

${P(`LABS (for open_lab)`,e.labs,60)}

${P(`RUNBOOKS (for open_runbook)`,e.runbooks,30)}

${l()}

${R(e.knowledge)}

THEY ARE CURRENTLY ON: ${e.currentPath||`/`}

${N(e.snapshot)}`}const V=2200,H=2;function U(e,t){return(e||``).trim().length<2?!1:t>=V}const W=`Hi {name} — I am {bot}. Ask me about anything on Self Study Jo, or tell me where you want to go and I will take you there.`,G=`Hi — I am {bot}, the Self Study Jo assistant. Ask me what the platform does or where to find something. Sign in and I can look up your own results too.`,K=[`What is Self Study Jo?`,`Show me my quiz results`,`Take me to the labs`,`When does my plan expire?`],q=[`What is Self Study Jo?`,`What can I learn here?`,`Take me to the courses`,`How do the labs work?`],J={idle:`here to help`,thinking:`thinking…`,speaking:`speaking`,listening:`listening…`},Y={on:`Voice on`,off:`Voice off`},X=`I could not open your microphone. Check that one is connected, that this site is allowed to use it, and that another application is not holding it.`,Z=`I did not get an answer that time. Ask me again?`,Q=`The assistant is out of capacity just now. Try again in a moment.`,$=`I could not reach the assistant service. Check your connection and try again.`,te=[...new Set([T,W,G,...r.map(e=>e.name),e,o,t,X,Z,Q,$,...Object.values(J),...Object.values(Y),...K,...q])];function ne(){let e=globalThis.crypto;return e?.randomUUID?e.randomUUID():`m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`}const re=8;function ie(e){return e.filter(e=>!e.failed&&e.content.trim()).slice(-16)}export{w as A,B as C,ie as D,E,U as F,D as I,N as L,F as M,x as N,R as O,y as P,m as R,z as S,p as T,J as _,V as a,Y as b,G as c,X as d,h as f,$ as g,Q as h,H as i,ne as j,I as k,re as l,T as m,te as n,g as o,Z as p,d as r,W as s,u as t,k as u,K as v,f as w,O as x,q as y};