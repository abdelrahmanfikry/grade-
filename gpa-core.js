/* gpa-core.js — حساب المعدل في مكان واحد (كان مكرر في الصفحة والإضافات، وكل نسخة بتغلط بطريقتها).
   دوال صافية من غير DOM، ما عدا readRows. الاختبارات: node --test tests/ */
(function (root, make) { var api = make(); if (typeof module === 'object' && module.exports) module.exports = api; else root.GpaCore = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DEFAULT = { 'A+': 4, A: 3.75, 'B+': 3.5, B: 3, 'C+': 2.75, C: 2.5, 'D+': 2.25, D: 2, F: 0 };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function num(v) { if (v === '' || v == null) return null; var n = Number(v); return isFinite(n) ? n : null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /** تقريب عادي لخانتين: 2.675 ← 2.68 (toFixed لوحدها بتدي 2.67) */
  function fixed(n) { return n == null || !isFinite(n) ? '0.00' : (Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-7) / 100).toFixed(2); }
  /** الأرقام المطلوبة بتتقرب لفوق: 3.501 لو اتعرضت 3.50 مش هتوصّل للهدف */
  function up(n) { return (Math.ceil(n * 100 - 1e-6) / 100).toFixed(2); }
  function max(scale) { var m = 4; for (var k in scale) if (has(scale, k) && Number(scale[k]) > m) m = Number(scale[k]); return m; }
  function isRaw(c) { return num(c.rawScore) != null && num(c.rawTotal) != null; }

  /** نقاط مادة {grade, rawScore, rawTotal}؛ null لو ناقصة أو غلط */
  function points(c, scale) {
    scale = scale || DEFAULT;
    if (isRaw(c)) { var s = num(c.rawScore), t = num(c.rawTotal); return t > 0 && s >= 0 && s <= t ? s / t * max(scale) : null; }
    var g = typeof c.grade === 'string' ? c.grade.trim() : c.grade;
    if (typeof g === 'string' && has(scale, g)) return Number(scale[g]);
    var n = num(g); return n != null && n >= 0 && n <= max(scale) + 1e-9 ? n : null;
  }
  /** معدل قايمة مواد مرجّح بالساعات. النتايج اللي اتعدّلت في النسخ القديمة ضاعت ساعاتها: لو مفيش ساعات خالص بنساوي بين المواد */
  function gpa(list, scale) {
    var o = { n: 0, hours: 0, qp: 0, skipped: 0 }, noHours = list.length > 0 && list.every(function (c) { return num(c.credits) == null; });
    list.forEach(function (c) {
      var p = points(c, scale), h = noHours ? 1 : num(c.credits);
      if (p == null || !(h > 0)) { o.skipped++; return; }
      o.n++; o.hours += h; o.qp += p * h;
    });
    o.gpa = o.hours ? o.qp / o.hours : null;
    return o;
  }
  /** التراكمي الجديد = (معدل سابق × ساعاته + نقاط الترم) ÷ كل الساعات */
  function cumulative(prevGpa, prevHours, qp, hours) { var t = prevHours + hours; return t > 0 ? (prevGpa * prevHours + qp) / t : null; }
  function need(prevGpa, prevHours, target, hours) { return hours > 0 ? (target * (prevHours + hours) - prevGpa * prevHours) / hours : null; }
  /** إعادة مادة كانت محسوبة في المعدل السابق: القديمة تخرج والجديدة تدخل */
  function retake(prevGpa, prevHours, oldPts, newPts, hours) { return hours > 0 && prevHours >= hours ? prevGpa + (newPts - oldPts) * hours / prevHours : null; }

  function modeOf(c, scale) { if (isRaw(c)) return 'raw'; if (typeof c.grade === 'string' && has(scale || DEFAULT, c.grade.trim())) return 'grade'; return num(c.grade) != null ? 'number' : 'grade'; }
  /** تغيير طريقة الإدخال من غير ما الدرجة تضيع */
  function convert(c, mode, scale) {
    scale = scale || DEFAULT;
    var p = points(c, scale), out = { name: c.name || '', credits: c.credits == null ? 3 : c.credits, grade: '', rawScore: '', rawTotal: '' };
    if (mode === 'raw') { if (isRaw(c)) { out.rawScore = c.rawScore; out.rawTotal = c.rawTotal; } else if (p != null) { out.rawScore = Math.round(p / max(scale) * 10000) / 100; out.rawTotal = 100; } }
    else if (mode === 'number') out.grade = p == null ? '' : Math.round(p * 100) / 100;
    else if (p != null) out.grade = typeof c.grade === 'string' && has(scale, c.grade) ? c.grade : Object.keys(scale).reduce(function (b, k) { return b == null || Math.abs(scale[k] - p) < Math.abs(scale[b] - p) ? k : b; }, null);
    return out;
  }
  /** صف مادة واحد لكل النسخ */
  function rowHTML(c, mode, scale) {
    c = c || {}; scale = scale || DEFAULT;
    var keys = Object.keys(DEFAULT).filter(function (k) { return has(scale, k); }).concat(Object.keys(scale).filter(function (k) { return !has(DEFAULT, k); }));
    var g = mode === 'raw'
      ? '<span class="gp-raw"><input type="number" class="course-raw-score" inputmode="decimal" placeholder="Score" aria-label="Score" min="0" step="0.01" value="' + esc(c.rawScore) + '"><span>/</span><input type="number" class="course-raw-total" inputmode="decimal" placeholder="Total" aria-label="Total" min="1" step="0.01" value="' + esc(c.rawTotal) + '"></span>'
      : mode === 'number'
        ? '<input type="number" class="course-grade" inputmode="decimal" placeholder="e.g. 3.75" aria-label="Grade points" min="0" max="' + max(scale) + '" step="0.01" value="' + esc(c.grade) + '">'
        : '<select class="course-grade" aria-label="Grade"><option value="">Grade</option>' + keys.map(function (k) { return '<option value="' + esc(k) + '"' + (k === c.grade ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('') + (c.grade && !has(scale, c.grade) ? '<option selected value="' + esc(c.grade) + '">' + esc(c.grade) + '</option>' : '') + '</select>';
    return '<input type="text" class="course-name" placeholder="Course name" aria-label="Course name" value="' + esc(c.name) + '">' + g +
      '<label class="gp-hrs"><input type="number" class="course-credits" inputmode="decimal" aria-label="Credit hours" min="0.5" max="12" step="0.5" value="' + esc(c.credits == null ? 3 : c.credits) + '"><span>hours</span></label>' +
      (mode === 'raw' ? '<span class="raw-to-gpa"></span>' : '') +
      '<button type="button" class="btn btn-danger remove-course delete-course-btn" aria-label="Remove course">×</button>';
  }
  function rowData(row) {
    var v = function (s) { var e = row.querySelector(s); return e ? e.value : ''; };
    return { name: v('.course-name'), grade: v('.course-grade'), credits: v('.course-credits'), rawScore: v('.course-raw-score'), rawTotal: v('.course-raw-total') };
  }
  /** قراءة صفوف الصفحة: اللي لسه من غير درجة مستني (مش غلط ومش محسوب)، والغلط بيتعلّم عليه */
  function readRows(rows, scale) {
    var good = [], bad = 0, waiting = 0, waitHours = 0;
    Array.prototype.forEach.call(rows, function (row) {
      var c = rowData(row), p = points(c, scale), cr = row.querySelector('.course-credits'), hoursOk = num(c.credits) > 0;
      var blank = c.grade === '' && c.rawScore === '';
      cr.classList.toggle('gp-bad', !hoursOk);
      Array.prototype.forEach.call(row.querySelectorAll('.course-grade,.course-raw-score,.course-raw-total'), function (e) { e.classList.toggle('gp-bad', p == null && !blank); });
      var sp = row.querySelector('.raw-to-gpa'); if (sp) sp.textContent = p == null ? '' : '= ' + fixed(p);
      if (!hoursOk || (p == null && !blank)) bad++; else if (blank) { waiting++; waitHours += num(c.credits); } else good.push(c);
    });
    var o = gpa(good, scale); o.bad = bad; o.waiting = waiting; o.waitHours = waitHours; o.list = good; return o;
  }
  /** شكل الحفظ القديم زي ما هو: {name, grade, credits} ومعاهم rawScore/rawTotal للدرجات الخام */
  function toSaved(list, scale) {
    return list.map(function (c) {
      var o = { name: c.name || 'Unnamed Course', grade: isRaw(c) ? points(c, scale) : num(c.grade) != null ? num(c.grade) : c.grade };
      if (num(c.credits) != null) o.credits = num(c.credits);
      if (isRaw(c)) { o.rawScore = num(c.rawScore); o.rawTotal = num(c.rawTotal); }
      return o;
    });
  }
  /** رابط ينقل المواد للنسخة الأحدث (نفس صيغة #share بتاعتها) */
  function shareCode(d) {
    var scale = d.scale || DEFAULT, m = max(scale), D = { 'A+': 95, A: 90, 'B+': 85, B: 80, 'C+': 75, C: 70, 'D+': 65, D: 60, F: 0 };
    var json = JSON.stringify({ n: d.student || '', pr: d.prior || undefined, rm: 'linear',
      sc: { id: m === 4 ? 'egypt4' : 'custom', max: m, grades: Object.keys(scale).map(function (k) { return { key: k, points: scale[k], minPercent: has(D, k) ? D[k] : null }; }) },
      sem: [{ n: d.term || 'Semester 1', g: null, c: d.rows.map(function (c, i) { var md = isRaw(c) ? 'raw' : modeOf(c, scale) === 'number' ? 'numeric' : 'letter'; return [c.name || '', md, md === 'raw' ? '' : String(c.grade == null ? '' : c.grade), num(c.credits) == null ? '' : num(c.credits), md === 'raw' ? num(c.rawScore) : '', md === 'raw' ? num(c.rawTotal) : 100, '', 'm' + i, null]; }) }] });
    var bin = ''; new TextEncoder().encode(json).forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  return { DEFAULT: DEFAULT, esc: esc, num: num, fixed: fixed, up: up, max: max, isRaw: isRaw, points: points, gpa: gpa, cumulative: cumulative, need: need, retake: retake, modeOf: modeOf, convert: convert, rowHTML: rowHTML, rowData: rowData, readRows: readRows, toSaved: toSaved, shareCode: shareCode };
});
