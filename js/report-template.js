/* LAVA Exam Result Report - scoring + branded email template.
 * Used by:
 *   - netlify/functions/send-exam-result.js (builds and emails the report)
 *   - index.html (Admin Review -> "Preview Email Report")
 * Email HTML uses tables + inline styles so it renders in Gmail / Outlook / Apple Mail.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LAVA_REPORT = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var BRAND = {
    red: '#E53935',
    redDark: '#7B1D1D',
    orange: '#FF7A00',
    ink: '#1F1F1F',
    muted: '#6B6B6B',
    line: '#ECE4E4',
    soft: '#FBF6F4',
    dark: '#1A0507',
    pass: '#15803D',
    passSoft: '#E8F7EE',
    fail: '#B91C1C',
    failSoft: '#FDECEC'
  };

  var EXAM_TITLE = 'Insurance Commercial Lines Final Exam';

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* Score a take. `order` is the list of question ids in the order the VA saw them,
     `answers` maps question id -> chosen option text. */
  function scoreExam(questions, order, answers, meta) {
    meta = meta || {};
    var byId = {};
    questions.forEach(function (q) { byId[String(q.id)] = q; });
    var ids = (Array.isArray(order) && order.length ? order : questions.map(function (q) { return q.id; }))
      .map(String).filter(function (id, i, arr) { return byId[id] && arr.indexOf(id) === i; });
    var items = ids.map(function (id, idx) {
      var q = byId[id];
      var userAnswer = answers && answers[id] != null ? String(answers[id]) : '';
      return {
        id: q.id,
        displayNumber: idx + 1,
        question: q.question,
        userAnswer: userAnswer,
        answer: q.answer,
        correct: userAnswer === q.answer
      };
    });
    var correct = items.filter(function (i) { return i.correct; }).length;
    var total = items.length;
    var passingScore = meta.passingScore || 90;
    var percentage = total ? Math.round((correct / total) * 100) : 0;
    return {
      examTitle: meta.examTitle || EXAM_TITLE,
      name: meta.name || '',
      agency: meta.agency || '',
      trainer: meta.trainer || 'LAVA Training Department',
      takeNumber: meta.takeNumber || 1,
      maxTakes: meta.maxTakes || 3,
      passingScore: passingScore,
      percentage: percentage,
      passed: percentage >= passingScore,
      correct: correct,
      total: total,
      unanswered: items.filter(function (i) { return !i.userAnswer; }).length,
      missed: items.filter(function (i) { return !i.correct; }),
      items: items,
      certificateNumber: meta.certificateNumber || '',
      submittedAt: meta.submittedAt || '',
      durationUsed: meta.durationUsed || '',
      autoSubmitted: !!meta.autoSubmitted,
      referenceNo: meta.referenceNo || ''
    };
  }

  function buildSubject(r) {
    return 'Exam Result Form: ' + (r.passed ? 'PASSED' : 'FAILED') + ' - ' + r.name + ' - ' + r.percentage + '% (Take ' + r.takeNumber + ' of ' + r.maxTakes + ')';
  }

  /* ---------- Official result form (compact inline styles: stays well under EmailJS's 50 KB limit) ---------- */
  var F = 'font-family:Arial,Helvetica,sans-serif;';
  var CELL = 'border:1px solid #D9CFCF;padding:8px 10px;vertical-align:top;';
  var LBL = 'font-size:9px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:#7A6E6E;';
  var VAL = 'font-size:14px;font-weight:700;color:#1F1F1F;margin-top:3px;';

  function field(label, value, extra) {
    return '<td width="50%" style="' + CELL + (extra || '') + '"><div style="' + LBL + '">' + esc(label) + '</div><div style="' + VAL + '">' + value + '</div></td>';
  }
  function section(letter, title) {
    return '<tr><td class="px" style="padding:18px 28px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
      '<td style="background:' + BRAND.redDark + ';color:#fff;padding:7px 10px;' + F + 'font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;">Section ' + letter + ' &nbsp;|&nbsp; ' + esc(title) + '</td>' +
      '</tr></table></td></tr>';
  }
  function block(inner) {
    return '<tr><td class="px" style="padding:0 28px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;' + F + '">' + inner + '</table></td></tr>';
  }
  function scoreCell(label, value, color) {
    return '<td width="25%" align="center" style="' + CELL + 'padding:10px 4px;"><div style="font-size:20px;font-weight:800;color:' + color + ';">' + value + '</div><div style="' + LBL + 'margin-top:3px;">' + esc(label) + '</div></td>';
  }
  function itemRows(m, i) {
    return '<tr' + (i % 2 ? '' : ' bgcolor="#FBF6F4"') + '><td align="center" style="' + CELL + 'font-size:13px;font-weight:800;color:#E53935;">' + m.displayNumber + '</td>' +
      '<td style="' + CELL + 'font-size:13px;line-height:1.45;"><b>' + esc(m.question) + '</b>' +
      '<div style="color:#B91C1C;font-size:12px;margin-top:5px;">&#10007; <b>VA answer:</b> ' + (m.userAnswer ? esc(m.userAnswer) : '<i>No answer</i>') + '</div>' +
      '<div style="color:#15803D;font-size:12px;margin-top:3px;">&#10003; <b>Correct answer:</b> ' + esc(m.answer) + '</div></td></tr>';
  }

  /* ---------- The form is ONE shell filled with values ----------
     buildEmailHtml()     -> shell filled with real values (Resend email, Admin preview)
     buildFormValues()    -> the values alone (sent to EmailJS as template variables)
     buildEmailJsTemplate()-> shell with {{{placeholders}}} (pasted once into the EmailJS Code Editor) */
  var FORM_KEYS = ['logo_url', 'reference', 'exam_title', 'candidate_name', 'agency', 'trainer', 'take', 'submitted_at', 'time_used',
    'submission', 'certificate', 'result', 'result_color', 'result_bg', 'score', 'correct', 'incorrect', 'unanswered', 'passing', 'remarks', 'items_html'];

  function itemsHtml(r, showItems) {
    var more = r.missed.length - showItems;
    if (!r.missed.length) return '<tr><td colspan="2" align="center" style="' + CELL + 'background:' + BRAND.passSoft + ';color:' + BRAND.pass + ';font-size:13px;font-weight:700;">Perfect score: no incorrect items.</td></tr>';
    return '<tr><td colspan="2" style="' + CELL + 'background:#F3EEEC;font-size:11px;font-weight:700;color:#5A4E4E;">' + r.missed.length + ' item(s) answered incorrectly. Numbers follow the randomized order the VA saw.</td></tr>' +
      '<tr><td width="34" align="center" style="' + CELL + LBL + '">No.</td><td style="' + CELL + LBL + '">Question &amp; Answers</td></tr>' +
      r.missed.slice(0, showItems).map(itemRows).join('') +
      (more > 0 ? '<tr><td colspan="2" style="' + CELL + 'font-size:12px;color:#5A4E4E;">+ ' + more + ' more item(s). Open <b>Admin Review</b> on the exam portal for the full list.</td></tr>' : '');
  }

  function valuesFor(r, opts, showItems) {
    var left = Math.max(0, r.maxTakes - r.takeNumber);
    return {
      logo_url: esc(opts.logoUrl || ''),
      reference: esc(r.referenceNo ? 'Ref. ' + r.referenceNo : ''),
      exam_title: esc(r.examTitle),
      candidate_name: esc(r.name),
      agency: esc(r.agency || 'LAVA Training Batch'),
      trainer: esc(r.trainer),
      take: esc(r.takeNumber + ' of ' + r.maxTakes),
      submitted_at: esc(r.submittedAt || '-'),
      time_used: esc((r.durationUsed || '-') + ' of 30:00'),
      submission: r.autoSubmitted ? '<span style="color:' + BRAND.fail + ';">Auto-submitted (time ran out)</span>' : 'Submitted by VA',
      certificate: r.passed && r.certificateNumber ? esc(r.certificateNumber) : '<span style="color:#9A8F8F;font-weight:400;">Not issued</span>',
      result: r.passed ? 'PASSED' : 'FAILED',
      result_color: r.passed ? BRAND.pass : BRAND.fail,
      result_bg: r.passed ? BRAND.passSoft : BRAND.failSoft,
      score: r.percentage + '%',
      correct: r.correct + '/' + r.total,
      incorrect: String(r.missed.length - r.unanswered),
      unanswered: String(r.unanswered),
      passing: r.passingScore + '%',
      remarks: r.passed
        ? 'Met the ' + r.passingScore + '% passing requirement. Eligible for certificate' + (r.certificateNumber ? ' No. ' + esc(r.certificateNumber) : '') + '.'
        : 'Below the ' + r.passingScore + '% passing requirement. ' + (left ? left + ' take(s) remaining; retake required.' : 'All takes used; refer to trainer.'),
      items_html: itemsHtml(r, showItems)
    };
  }

  function byteLen(s) { return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : unescape(encodeURIComponent(s)).length; }

  /* opts.logoUrl: absolute URL of images/logo.png. opts.maxBytes: optional cap on the item list size. */
  function buildFormValues(r, opts) {
    opts = opts || {};
    var n = r.missed.length, v = valuesFor(r, opts, n);
    while (opts.maxBytes && n > 0 && byteLen(v.items_html) > opts.maxBytes) { n = Math.max(0, n - 3); v = valuesFor(r, opts, n); }
    return v;
  }
  function buildEmailHtml(r, opts) {
    return renderShell(buildFormValues(r, opts), buildSubject(r));
  }
  function buildEmailJsTemplate() {
    var v = {};
    FORM_KEYS.forEach(function (k) { v[k] = '{{{' + k + '}}}'; });
    return renderShell(v, 'LAVA Examination Result Form');
  }

  function vField(label, value) {
    return '<td width="50%" style="' + CELL + '"><div style="' + LBL + '">' + label + '</div><div style="' + VAL + '">' + value + '</div></td>';
  }
  function vScore(label, value, color) {
    return '<td width="25%" align="center" style="' + CELL + 'padding:10px 4px;"><div style="font-size:20px;font-weight:800;color:' + color + ';">' + value + '</div><div style="' + LBL + 'margin-top:3px;">' + label + '</div></td>';
  }

  function renderShell(v, title) {
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>' + esc(title) + '</title>\n' +
      '<style>@media only screen and (max-width:480px){td.px{padding-left:12px!important;padding-right:12px!important}td.outer{padding:10px 4px!important}}</style>\n</head>\n' +
      '<body style="margin:0;padding:0;background:#EDE7E5;">\n' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EDE7E5;"><tr><td class="outer" align="center" style="padding:24px 10px;">\n' +
      '<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:640px;background:#fff;border:1px solid #D9CFCF;' + F + '">\n' +

      '<!-- LETTERHEAD -->\n' +
      '<tr><td class="px" style="background:' + BRAND.dark + ';background-image:linear-gradient(135deg,#0E0E0E,' + BRAND.dark + ' 50%,#43080F);padding:18px 28px;">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
        '<td width="50" valign="middle"><div style="background:#fff;border-radius:8px;padding:5px;width:34px;"><img src="' + v.logo_url + '" width="34" alt="LAVA" style="display:block;border:0;width:34px;height:auto;"></div></td>' +
        '<td valign="middle" style="' + F + '"><div style="font-size:20px;font-weight:900;color:#fff;letter-spacing:3px;">LAVA</div><div style="font-size:10px;font-weight:700;color:#FFC9A3;letter-spacing:1.4px;text-transform:uppercase;margin-top:4px;">Training Department</div></td>' +
        '<td align="right" valign="middle" style="' + F + 'font-size:10px;line-height:1.6;color:#F7DCDC;">Form LAVA-TRN-ER<br>' + v.reference + '</td>' +
        '</tr></table></td></tr>\n' +
      '<tr><td style="height:4px;line-height:4px;font-size:0;background:' + BRAND.orange + ';background-image:linear-gradient(90deg,' + BRAND.orange + ',' + BRAND.red + ');">&nbsp;</td></tr>\n' +

      '<!-- TITLE -->\n' +
      '<tr><td class="px" align="center" style="padding:22px 28px 4px;' + F + '">' +
        '<div style="font-size:20px;font-weight:900;letter-spacing:2px;color:#1F1F1F;">EXAMINATION RESULT FORM</div>' +
        '<div style="font-size:13px;font-weight:700;color:' + BRAND.redDark + ';margin-top:6px;">' + v.exam_title + '</div>' +
        '<div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#7A6E6E;margin-top:6px;">Confidential &middot; For LAVA training staff only</div>' +
      '</td></tr>\n' +

      '<!-- SECTION A -->\n' + section('A', 'Candidate Information') +
      block('<tr>' + vField('Virtual Assistant', v.candidate_name) + vField('Agency / Team', v.agency) + '</tr>' +
            '<tr>' + vField('Trainer', v.trainer) + vField('Take Number', v.take) + '</tr>' +
            '<tr>' + vField('Date Submitted', v.submitted_at) + vField('Time Used', v.time_used) + '</tr>' +
            '<tr>' + vField('Submission', v.submission) + vField('Certificate No.', v.certificate) + '</tr>') + '\n' +

      '<!-- SECTION B -->\n' + section('B', 'Examination Result') +
      block('<tr><td colspan="2" style="' + CELL + 'background:' + v.result_bg + ';padding:14px;">' +
              '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
              '<td valign="middle" style="' + F + '"><div style="' + LBL + '">Final Result</div><div style="font-size:26px;font-weight:900;letter-spacing:3px;color:' + v.result_color + ';margin-top:2px;">' + v.result + '</div></td>' +
              '<td align="right" valign="middle" style="' + F + '"><div style="' + LBL + '">Final Score</div><div style="font-size:34px;font-weight:900;color:' + v.result_color + ';margin-top:2px;">' + v.score + '</div></td>' +
              '</tr></table></td></tr>') +
      block('<tr>' + vScore('Correct', v.correct, BRAND.pass) + vScore('Incorrect', v.incorrect, BRAND.fail) + vScore('Unanswered', v.unanswered, '#6B6B6B') + vScore('Passing Score', v.passing, '#1F1F1F') + '</tr>') +
      block('<tr><td style="' + CELL + 'border-top:0;"><div style="' + LBL + '">Remarks</div><div style="font-size:13px;color:#1F1F1F;margin-top:3px;line-height:1.5;">' + v.remarks + '</div></td></tr>') + '\n' +

      '<!-- SECTION C -->\n' + section('C', 'Item Review: Incorrect Answers') +
      block(v.items_html) + '\n' +

      '<!-- SECTION D -->\n' + section('D', 'Certification') +
      block('<tr><td colspan="2" style="' + CELL + 'font-size:12px;line-height:1.55;color:#3A3030;">This form certifies that the examination above was taken through the LAVA Training Exam Portal and scored automatically against the official answer key.</td></tr>' +
            '<tr>' + vField('Evaluated By', 'LAVA Exam Portal (system-scored)') + vField('Reviewed By / Date', '<span style="display:block;height:18px;border-bottom:1px solid #9A8F8F;"></span>') + '</tr>') + '\n' +

      '<!-- FOOTER -->\n' +
      '<tr><td class="px" style="padding:20px 28px 22px;' + F + 'font-size:10px;line-height:1.6;color:#7A6E6E;" align="center">Generated automatically on submission &middot; <b style="color:' + BRAND.red + ';letter-spacing:1.5px;">LAVA AUTOMATION</b></td></tr>\n' +
      '</table>\n</td></tr></table>\n</body>\n</html>\n';
  }

  function buildEmailText(r) {
    var lines = [
      'LAVA TRAINING DEPARTMENT - EXAMINATION RESULT FORM',
      r.examTitle,
      '',
      'Result: ' + (r.passed ? 'PASSED' : 'FAILED') + ' (' + r.percentage + '%, passing ' + r.passingScore + '%)',
      'Virtual Assistant: ' + r.name,
      'Agency / Team: ' + (r.agency || 'LAVA Training Batch'),
      'Trainer: ' + r.trainer,
      'Take: ' + r.takeNumber + ' of ' + r.maxTakes,
      'Correct: ' + r.correct + '/' + r.total + '   Unanswered: ' + r.unanswered,
      'Submitted: ' + (r.submittedAt || '-') + '   Time used: ' + (r.durationUsed || '-') + (r.autoSubmitted ? '   (auto-submitted, time ran out)' : ''),
      r.passed && r.certificateNumber ? 'Certificate No.: ' + r.certificateNumber : '',
      ''
    ];
    if (r.missed.length) {
      lines.push('ITEMS ANSWERED INCORRECTLY (' + r.missed.length + ')');
      r.missed.forEach(function (m) {
        lines.push('');
        lines.push('Q' + m.displayNumber + '. ' + m.question);
        lines.push('   VA answer:      ' + (m.userAnswer || 'No answer'));
        lines.push('   Correct answer: ' + m.answer);
      });
    } else {
      lines.push('Perfect score: no incorrect items.');
    }
    return lines.filter(function (l, i) { return l !== '' || lines[i - 1] !== ''; }).join('\n');
  }

  return {
    BRAND: BRAND,
    scoreExam: scoreExam,
    buildSubject: buildSubject,
    buildEmailHtml: buildEmailHtml,
    buildFormValues: buildFormValues,
    buildEmailJsTemplate: buildEmailJsTemplate,
    buildEmailText: buildEmailText
  };
});
