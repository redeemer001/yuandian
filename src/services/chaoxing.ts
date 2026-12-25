import { isNativeAndroid, SchoolBrowser } from '../native/bridge'
import type { ChaoxingCourseProgress, ChaoxingData, ChaoxingTask } from '../types/app'
import { normalizeCourseKey } from '../utils/format'

export const CHAOXING_LOGIN_URL = 'https://passport2.chaoxing.com/login'
export const CHAOXING_WORK_URL = 'https://mooc1-api.chaoxing.com/work/stu-work'
export const CHAOXING_EXAM_PHONE_URL = 'https://mooc1-api.chaoxing.com/exam-ans/exam/phone/examcode'
export const CHAOXING_EXAM_TABLE_URL = 'https://mooc1.chaoxing.com/exam-ans/exam/test/examcode/examlist?edition=1&nohead=0&fid='
export const CHAOXING_COURSE_LIST_URL = 'https://mooc1-api.chaoxing.com/mycourse/backclazzdata?view=json&mcode='
export const CHAOXING_STAT_INDEX_URL = 'https://stat2-ans.chaoxing.com/study-data/index'

export const CHAOXING_LOGOUT_HOSTS = [
  'chaoxing.com',
  'mooc1-api.chaoxing.com',
  'mooc1.chaoxing.com',
  'mooc2-ans.chaoxing.com',
  'stat2-ans.chaoxing.com',
  'passport2.chaoxing.com',
].join(',')

const delay = (ms: number) => new Promise((r) => window.setTimeout(r, ms))

function buildTaskScript(kind: 'work' | 'exam' | 'exam-table'): string {
  return `(() => {
    const tx = (s) => (s || '').replace(/\\s+/g, ' ').trim();
    const url = location.href;
    const isLogin = /passport2\\.chaoxing\\.com|login/i.test(url) || !!document.querySelector('input[type="password"]');
    if (isLogin) return JSON.stringify({ login: true, items: [] });

    const parseDue = (s) => {
      const text = tx(s);
      if (!text) return null;
      const abs = /(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})(?:\\s+(\\d{1,2}):(\\d{2}))?/.exec(text);
      if (abs) {
        return new Date(Number(abs[1]), Number(abs[2]) - 1, Number(abs[3]), Number(abs[4] || 23), Number(abs[5] || 59)).getTime();
      }
      let ms = 0;
      const d = /(\\d+)\\s*天/.exec(text);
      const h = /(\\d+)\\s*小时/.exec(text);
      const m = /(\\d+)\\s*分钟/.exec(text);
      if (d) ms += Number(d[1]) * 86400000;
      if (h) ms += Number(h[1]) * 3600000;
      if (m) ms += Number(m[1]) * 60000;
      if (ms > 0) return Date.now() + ms;
      return null;
    };

    const items = [];
    const seen = new Set();

    if ('${kind}' === 'exam-table') {
      const rows = Array.from(document.querySelectorAll('table tr'));
      for (const tr of rows.slice(1)) {
        const tds = Array.from(tr.querySelectorAll('td')).map((c) => tx(c.innerText));
        if (tds.length < 2) continue;
        const a = tr.querySelector('a');
        const title = tds[0];
        const course = tds[1] || '';
        const status = tds.find((t) => /已完成|已提交|未完成|待考试|已过期/.test(t)) || '';
        const dueText = tds.find((t) => /剩余|截止|\\d{4}-\\d{2}-\\d{2}/.test(t)) || '';
        const key = title + '|' + course;
        if (!title || seen.has(key)) continue;
        seen.add(key);
        const dueAt = parseDue(dueText);
        items.push({
          id: 'exam_' + encodeURIComponent(key).slice(0, 48),
          kind: 'exam',
          title,
          course,
          status: status || '待确认',
          dueText,
          dueAt,
          url: a ? a.href : '',
          done: /已完成|已提交|已考完/.test(status),
          urgent: dueAt ? (dueAt - Date.now() <= 24 * 3600000 && dueAt > Date.now()) : false,
        });
      }
      return JSON.stringify({ login: false, items });
    }

    const nodes = Array.from(document.querySelectorAll('.bottomList li, .examList li, .workList li, ul li, .dataBody_item'));
    for (const el of nodes) {
      const full = tx(el.innerText);
      if (!full || full.length < 4) continue;
      if ('${kind}' === 'work' && !/作业|未交|待提交|已提交|已完成|剩余|过期/.test(full)) continue;
      if ('${kind}' === 'exam' && !/考试|测验|待考|已交|剩余|截止/.test(full)) continue;

      const titleEl = el.querySelector('.titTxt p, .overHidden2, .title, h3, .tit, a');
      const courseEl = el.querySelector('.titTxt span:last-child, .courseName, .subTitle, .gray');
      const statusEl = el.querySelector('.status, .fr, .state');
      const timeEl = el.querySelector('.time, .deadline, .residueTime, .right');
      const a = el.querySelector('a');

      const title = tx(titleEl ? titleEl.innerText : full.split(' ')[0]).slice(0, 80);
      const course = tx(courseEl ? courseEl.innerText : '').slice(0, 60);
      const status = tx(statusEl ? statusEl.innerText : (full.match(/未提交|待提交|已完成|已提交|已过期|待批阅|待考试|已交卷/) || [''])[0]);
      const dueText = tx(timeEl ? timeEl.innerText : (full.match(/剩余[^\\s]+|\\d{4}-\\d{2}-\\d{2}\\s*\\d{0,2}:?\\d{0,2}/) || [''])[0]);
      const key = '${kind}_' + title + '|' + course;
      if (!title || seen.has(key)) continue;
      seen.add(key);
      const dueAt = parseDue(dueText);
      const done = /已完成|已提交|待批阅|已交卷/.test(status);
      items.push({
        id: '${kind}_' + encodeURIComponent(title + '|' + course).slice(0, 48),
        kind: '${kind}',
        title,
        course: course === title ? '' : course,
        status: status || (done ? '已完成' : '待处理'),
        dueText,
        dueAt,
        url: a ? a.href : '',
        done,
        urgent: !done && !!dueAt && dueAt > Date.now() && dueAt - Date.now() <= 24 * 3600000,
      });
    }
    return JSON.stringify({ login: false, items: items.slice(0, 100) });
  })()`
}

const COURSE_LIST_SCRIPT = String.raw`(() => {
  try {
    const raw = (document.body && document.body.innerText) || '';
    const json = JSON.parse(raw);
    const list = json.channelList || [];
    const courses = [];
    for (const ch of list) {
      const c = ch && ch.content && ch.content.course && ch.content.course.data && ch.content.course.data[0];
      if (!c) continue;
      const courseId = String(c.id || '');
      const classId = String(ch.content.id || ch.key || '');
      const cpi = String(ch.cpi || '');
      const name = String(c.name || '').trim();
      const teacher = String(c.teacherfactor || '').trim();
      if (!courseId || !name) continue;
      courses.push({
        id: courseId + '_' + classId,
        courseId,
        classId,
        cpi,
        name,
        teacher,
        entryUrl: 'https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/stu?courseid=' + encodeURIComponent(courseId) + '&clazzid=' + encodeURIComponent(classId) + '&cpi=' + encodeURIComponent(cpi) + '&ut=s',
      });
    }
    return JSON.stringify({ login: false, courses });
  } catch (e) {
    const isLogin = /passport2\.chaoxing\.com|login/i.test(location.href);
    return JSON.stringify({ login: isLogin, courses: [] });
  }
})()`

// Android WebView-safe async polling script (no top-level await!)
function buildProgressStartScript(course: { courseId: string; classId: string; cpi: string }): string {
  return `(() => {
    window.__ydProgResp = '';
    (async () => {
      try {
        const htmlRes = await fetch('/study-data/index?courseid=${encodeURIComponent(course.courseId)}&clazzid=${encodeURIComponent(course.classId)}&cpi=${encodeURIComponent(course.cpi)}', { credentials: 'include' });
        const html = await htmlRes.text();
        const mPercent = /(\\d{1,3}(?:\\.\\d+)?)\\s*%/.exec(html);
        const mFrac = /(\\d+)\\s*\\/\\s*(\\d+)/.exec(html);
        const pct = mPercent ? Math.min(100, Math.round(Number(mPercent[1]))) : (mFrac && Number(mFrac[2]) > 0 ? Math.min(100, Math.round(Number(mFrac[1]) * 100 / Number(mFrac[2]))) : null);
        window.__ydProgResp = JSON.stringify({
          ok: true,
          percent: pct,
          completed: mFrac ? Number(mFrac[1]) : null,
          total: mFrac ? Number(mFrac[2]) : null
        });
      } catch (err) {
        window.__ydProgResp = JSON.stringify({ ok: false });
      }
    })();
    return 'STARTED';
  })()`
}

export async function openChaoxingLogin(): Promise<void> {
  if (!isNativeAndroid) {
    throw new Error('请在 Android 安装包内打开学习通登录页。')
  }
  await SchoolBrowser.open({ url: CHAOXING_LOGIN_URL, title: '学习通登录' })
}

export async function logoutChaoxing(): Promise<void> {
  if (!isNativeAndroid) return
  await SchoolBrowser.clearCookiesForHosts({ hosts: CHAOXING_LOGOUT_HOSTS })
}

export async function launchChaoxingApp(): Promise<boolean> {
  if (!isNativeAndroid) return false
  try {
    const res = await SchoolBrowser.launchApp({ packageName: 'com.chaoxing.mobile' })
    return res.launched
  } catch {
    return false
  }
}

export async function syncChaoxing(): Promise<ChaoxingData> {
  if (!isNativeAndroid) {
    throw new Error('当前为浏览器预览环境，请在手机 APK 中连接学习通同步。')
  }

  // 1) 作业 (work)
  await SchoolBrowser.load({ url: CHAOXING_WORK_URL, timeoutMs: 22000 })
  await delay(500)
  const workRes = await SchoolBrowser.eval({ js: buildTaskScript('work') })
  const workParsed = JSON.parse(workRes.value || '{}') as { login?: boolean; items?: ChaoxingTask[] }
  if (workParsed.login) {
    throw new Error('NEED_LOGIN')
  }
  const works = Array.isArray(workParsed.items) ? workParsed.items : []

  // 2) 考试 (exam: dual source phone + table fallback)
  let exams: ChaoxingTask[] = []
  try {
    await SchoolBrowser.load({ url: CHAOXING_EXAM_PHONE_URL, timeoutMs: 20000 })
    await delay(450)
    const examPhoneRes = await SchoolBrowser.eval({ js: buildTaskScript('exam') })
    const examPhone = JSON.parse(examPhoneRes.value || '{}') as { login?: boolean; items?: ChaoxingTask[] }
    if (!examPhone.login && Array.isArray(examPhone.items) && examPhone.items.length > 0) {
      exams = examPhone.items
    } else {
      await SchoolBrowser.load({ url: CHAOXING_EXAM_TABLE_URL, timeoutMs: 20000 })
      await delay(450)
      const examTableRes = await SchoolBrowser.eval({ js: buildTaskScript('exam-table') })
      const examTable = JSON.parse(examTableRes.value || '{}') as { items?: ChaoxingTask[] }
      exams = Array.isArray(examTable.items) ? examTable.items : []
    }
  } catch {
    exams = []
  }

  // 3) 课程进度 (backclazzdata + stat2-ans polling, rate-limited 500ms)
  const courses: ChaoxingCourseProgress[] = []
  try {
    await SchoolBrowser.load({ url: CHAOXING_COURSE_LIST_URL, timeoutMs: 20000 })
    await delay(400)
    const listRes = await SchoolBrowser.eval({ js: COURSE_LIST_SCRIPT })
    const parsedList = JSON.parse(listRes.value || '{}') as {
      login?: boolean
      courses?: Array<{ id: string; courseId: string; classId: string; cpi: string; name: string; teacher: string; entryUrl: string }>
    }
    if (!parsedList.login && Array.isArray(parsedList.courses) && parsedList.courses.length > 0) {
      await SchoolBrowser.load({ url: CHAOXING_STAT_INDEX_URL, timeoutMs: 18000 })
      await delay(300)
      for (const c of parsedList.courses.slice(0, 14)) {
        let percent: number | null = null
        let completed: number | null = null
        let total: number | null = null
        try {
          await SchoolBrowser.eval({ js: buildProgressStartScript(c) })
          for (let t = 0; t < 16; t++) {
            await delay(260)
            const poll = await SchoolBrowser.eval({ js: 'window.__ydProgResp || ""' })
            if (poll.value) {
              const p = JSON.parse(poll.value) as { ok?: boolean; percent?: number | null; completed?: number | null; total?: number | null }
              if (p.ok) {
                percent = p.percent ?? null
                completed = p.completed ?? null
                total = p.total ?? null
              }
              break
            }
          }
        } catch {
          // continue next course
        }
        courses.push({
          id: c.id,
          key: normalizeCourseKey(c.name),
          name: c.name,
          teacher: c.teacher,
          courseId: c.courseId,
          classId: c.classId,
          cpi: c.cpi,
          entryUrl: c.entryUrl,
          percent,
          completed,
          total,
          updatedAt: Date.now(),
        })
        await delay(500)
      }
    }
  } catch {
    // course progress optional fallback
  }

  return {
    works,
    exams,
    courses,
    updatedAt: Date.now(),
    isSample: false,
  }
}
