import { isNativeAndroid, SchoolBrowser } from '../native/bridge'
import type { EamsExam, TimetableCourse, TimetableData } from '../types/app'

export const HAUST_HOME_URL = 'https://jwgl-haust-edu-cn-s.haust.edu.cn/eams/homeExt.action'
export const HAUST_COURSE_URL = 'https://jwgl-haust-edu-cn-s.haust.edu.cn/eams/courseTableForStd.action'
export const HAUST_EXAM_URL = 'https://jwgl-haust-edu-cn-s.haust.edu.cn/eams/stdExamTable.action'

export const HAUST_LOGOUT_HOSTS = [
  'haust.edu.cn',
  'jwgl-haust-edu-cn-s.haust.edu.cn',
  'cas.haust.edu.cn',
  'cas-haust-edu-cn-s.haust.edu.cn',
  'vpn.haust.edu.cn',
].join(',')

const LOGIN_RE = /loginExt|cas(?:-haust-edu-cn-s)?\.haust\.edu\.cn|(?:web)?vpn\.haust\.edu\.cn|auth\.htm|passport/i

const COURSE_JS = String.raw`(() => {
  const tx = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const numCn = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };

  const parsePeriods = (raw) => {
    const out = [];
    const s = String(raw || '').replace(/[节]/g, '');
    const parts = s.split(/[,，、\s]+/).filter(Boolean);
    for (const p of parts) {
      const m = p.match(/(\d+)\s*[-~～至到]\s*(\d+)/);
      if (m) {
        const a = Number(m[1]), b = Number(m[2]);
        for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.push(i);
      } else {
        const m2 = p.match(/\d+/);
        if (m2) out.push(Number(m2[0]));
      }
    }
    return [...new Set(out)].sort((a, b) => a - b);
  };

  const parseWeekday = (str) => {
    const m = /周([一二三四五六日天])|星期([一二三四五六日天])/.exec(str || '');
    if (!m) return 0;
    return numCn[m[1] || m[2]] || 0;
  };

  const parseSlots = (raw) => {
    const s = tx(raw);
    if (!s) return [];
    const out = [];
    const segRe = /(?:周|星期)[一二三四五六日天]\s*[^;；。\n]*/g;
    let match;
    while ((match = segRe.exec(s)) !== null) {
      const seg = match[0];
      const wd = parseWeekday(seg);
      if (!wd) continue;
      const pm = /(\d+(?:\s*[-~～至到]\s*\d+)?)\s*节/.exec(seg) || /第\s*(\d+(?:\s*[-~～至到]\s*\d+)?)\s*节/.exec(seg);
      const periods = pm ? parsePeriods(pm[1]) : [];
      const wm = /([\d,\-~～至到单双]+)\s*周/.exec(seg);
      const weeks = wm ? wm[1] : '';
      let room = seg
        .replace(/(?:周|星期)[一二三四五六日天]/, '')
        .replace(/(?:第\s*)?\d+(?:\s*[-~～至到]\s*\d+)?\s*节/, '')
        .replace(/[\d,\-~～至到单双]+\s*周/, '')
        .replace(/[()（）【】\[\]]/g, ' ')
        .trim();
      room = tx(room);
      if (periods.length) {
        out.push({
          weekday: wd,
          startPeriod: periods[0],
          endPeriod: periods[periods.length - 1],
          weeks,
          room,
        });
      }
    }
    return out;
  };

  const courses = [];
  const tables = Array.from(document.querySelectorAll('table'));
  for (const tb of tables) {
    const rows = Array.from(tb.querySelectorAll('tr'));
    if (rows.length < 2) continue;
    const headCells = Array.from(rows[0].querySelectorAll('th,td')).map((c) => tx(c.innerText));
    const nameIdx = headCells.findIndex((h) => /课程名称/.test(h));
    if (nameIdx < 0) continue;
    const codeIdx = headCells.findIndex((h) => /课程代码/.test(h));
    const teacherIdx = headCells.findIndex((h) => /教师/.test(h));
    const creditIdx = headCells.findIndex((h) => /学分/.test(h));
    const hourIdx = headCells.findIndex((h) => /学时/.test(h));
    const weekIdx = headCells.findIndex((h) => /起止周|周次/.test(h));
    const timeIdx = headCells.findIndex((h) => /上课时间|时间地点/.test(h));
    const roomIdx = headCells.findIndex((h) => /上课地点|教室/.test(h));
    const catIdx = headCells.findIndex((h) => /课程类别|性质/.test(h));
    const examIdx = headCells.findIndex((h) => /考核|考试/.test(h));

    for (let i = 1; i < rows.length; i++) {
      const cells = Array.from(rows[i].querySelectorAll('td')).map((c) => tx(c.innerText));
      if (!cells[nameIdx]) continue;
      const name = cells[nameIdx];
      const rawTime = timeIdx >= 0 ? cells[timeIdx] : '';
      const slots = parseSlots(rawTime);
      if (roomIdx >= 0 && cells[roomIdx]) {
        for (const sl of slots) {
          if (!sl.room) sl.room = cells[roomIdx];
        }
      }
      courses.push({
        id: 'c_' + courses.length + '_' + name.slice(0, 6),
        name,
        code: codeIdx >= 0 ? cells[codeIdx] : '',
        teacher: teacherIdx >= 0 ? cells[teacherIdx] : '',
        credits: creditIdx >= 0 ? cells[creditIdx] : '',
        hours: hourIdx >= 0 ? cells[hourIdx] : '',
        weeks: weekIdx >= 0 ? cells[weekIdx] : '',
        category: catIdx >= 0 ? cells[catIdx] : '',
        exam: examIdx >= 0 ? cells[examIdx] : '',
        slots,
      });
    }
    if (courses.length > 0) break;
  }

  return JSON.stringify({
    url: location.href,
    count: courses.length,
    courses,
  });
})()`

const EXAM_JS = String.raw`(() => {
  const tx = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const exams = [];
  const tables = Array.from(document.querySelectorAll('table'));
  for (const tb of tables) {
    const rows = Array.from(tb.querySelectorAll('tr'));
    if (rows.length < 2) continue;
    const head = Array.from(rows[0].querySelectorAll('th,td')).map((c) => tx(c.innerText));
    const nameIdx = head.findIndex((h) => /课程名称/.test(h));
    if (nameIdx < 0) continue;
    const batchIdx = head.findIndex((h) => /批次/.test(h));
    const dateIdx = head.findIndex((h) => /日期/.test(h));
    const timeIdx = head.findIndex((h) => /时间|安排/.test(h));
    const roomIdx = head.findIndex((h) => /地点|教室|考场/.test(h));
    const seatIdx = head.findIndex((h) => /座次|座位/.test(h));
    const statusIdx = head.findIndex((h) => /状态|情况/.test(h));

    for (let i = 1; i < rows.length; i++) {
      const cells = Array.from(rows[i].querySelectorAll('td')).map((c) => tx(c.innerText));
      if (!cells[nameIdx]) continue;
      exams.push({
        id: 'e_' + exams.length + '_' + cells[nameIdx].slice(0, 6),
        name: cells[nameIdx],
        batch: batchIdx >= 0 ? cells[batchIdx] : '',
        date: dateIdx >= 0 ? cells[dateIdx] : '',
        time: timeIdx >= 0 ? cells[timeIdx] : '',
        room: roomIdx >= 0 ? cells[roomIdx] : '',
        seat: seatIdx >= 0 ? cells[seatIdx] : '',
        status: statusIdx >= 0 ? cells[statusIdx] : '',
      });
    }
    if (exams.length > 0) break;
  }
  return JSON.stringify({ url: location.href, count: exams.length, exams });
})()`

function delay(ms: number) {
  return new Promise((r) => window.setTimeout(r, ms))
}

export async function openHaustLogin(): Promise<void> {
  if (!isNativeAndroid) {
    throw new Error('请在 Android 安装包内打开教务登录页。')
  }
  await SchoolBrowser.open({ url: HAUST_HOME_URL, title: '教务统一认证登录' })
}

export async function logoutHaust(): Promise<void> {
  if (!isNativeAndroid) return
  await SchoolBrowser.clearCookiesForHosts({ hosts: HAUST_LOGOUT_HOSTS })
}

export async function syncHaustTimetable(): Promise<TimetableData> {
  if (!isNativeAndroid) {
    throw new Error('当前为浏览器预览环境，请在手机 APK 中连接教务同步。')
  }

  const courseLoad = await SchoolBrowser.load({ url: HAUST_COURSE_URL, timeoutMs: 24000 })
  if (LOGIN_RE.test(courseLoad.url || '')) {
    throw new Error('NEED_LOGIN')
  }
  await delay(600)
  const courseEval = await SchoolBrowser.eval({ js: COURSE_JS })
  const coursePayload = JSON.parse(courseEval.value || '{}') as { url?: string; courses?: TimetableCourse[] }
  if (LOGIN_RE.test(coursePayload.url || '')) {
    throw new Error('NEED_LOGIN')
  }

  let exams: EamsExam[] = []
  try {
    const examLoad = await SchoolBrowser.load({ url: HAUST_EXAM_URL, timeoutMs: 20000 })
    if (!LOGIN_RE.test(examLoad.url || '')) {
      await delay(500)
      const examEval = await SchoolBrowser.eval({ js: EXAM_JS })
      const examPayload = JSON.parse(examEval.value || '{}') as { exams?: EamsExam[] }
      exams = Array.isArray(examPayload.exams) ? examPayload.exams : []
    }
  } catch {
    // exam page optional
  }

  const courses = Array.isArray(coursePayload.courses) ? coursePayload.courses : []
  if (courses.length === 0) {
    throw new Error('未在当前页面解析到课表，请确认已成功登录教务系统并进入过「我的课表」。')
  }

  return {
    courses,
    exams,
    updatedAt: Date.now(),
    isSample: false,
  }
}
