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

  /* opts.logoUrl: absolute URL of images/logo.png. opts.maxBytes: optional size cap (drops items, adds a note). */
  function buildEmailHtml(r, opts) {
    opts = opts || {};
    var html = renderForm(r, opts, r.missed.length);
    if (opts.maxBytes) {
      var n = r.missed.length;
      while (n > 0 && byteLen(html) > opts.maxBytes) { n = Math.max(0, n - 3); html = renderForm(r, opts, n); }
    }
    return html;
  }
  function byteLen(s) { return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : unescape(encodeURIComponent(s)).length; }

  function renderForm(r, opts, showItems) {
    var sc = r.passed ? BRAND.pass : BRAND.fail;
    var word = r.passed ? 'PASSED' : 'FAILED';
    var left = Math.max(0, r.maxTakes - r.takeNumber);
    var remarks = r.passed
      ? 'Met the ' + r.passingScore + '% passing requirement. Eligible for certificate' + (r.certificateNumber ? ' No. ' + esc(r.certificateNumber) : '') + '.'
      : 'Below the ' + r.passingScore + '% passing requirement. ' + (left ? left + ' take(s) remaining; retake required.' : 'All takes used; refer to trainer.');
    var logo = opts.logoUrl ? '<td width="50" valign="middle"><div style="background:#fff;border-radius:8px;padding:5px;width:34px;"><img src="' + esc(opts.logoUrl) + '" width="34" alt="LAVA" style="display:block;border:0;width:34px;height:auto;"></div></td>' : '';

    var items = r.missed.slice(0, showItems).map(itemRows).join('');
    var more = r.missed.length - showItems;
    var review = r.missed.length
      ? '<tr><td colspan="2" style="' + CELL + 'background:#F3EEEC;font-size:11px;font-weight:700;color:#5A4E4E;">' + r.missed.length + ' item(s) answered incorrectly. Numbers follow the randomized order the VA saw.</td></tr>' +
        '<tr><td width="34" align="center" style="' + CELL + LBL + '">No.</td><td style="' + CELL + LBL + '">Question &amp; Answers</td></tr>' + items +
        (more > 0 ? '<tr><td colspan="2" style="' + CELL + 'font-size:12px;color:#5A4E4E;">+ ' + more + ' more item(s). Open <b>Admin Review</b> on the exam portal for the full list.</td></tr>' : '')
      : '<tr><td colspan="2" align="center" style="' + CELL + 'background:' + BRAND.passSoft + ';color:' + BRAND.pass + ';font-size:13px;font-weight:700;">Perfect score: no incorrect items.</td></tr>';

    return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(buildSubject(r)) + '</title>' +
      '<style>@media only screen and (max-width:480px){td.px{padding-left:12px!important;padding-right:12px!important}td.outer{padding:10px 4px!important}}</style></head>' +
      '<body style="margin:0;padding:0;background:#EDE7E5;">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EDE7E5;"><tr><td class="outer" align="center" style="padding:24px 10px;">' +
      '<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:640px;background:#fff;border:1px solid #D9CFCF;' + F + '">' +

      // Letterhead
      '<tr><td class="px" style="background:' + BRAND.dark + ';background-image:linear-gradient(135deg,#0E0E0E,' + BRAND.dark + ' 50%,#43080F);padding:18px 28px;">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' + logo +
        '<td valign="middle" style="' + F + '"><div style="font-size:20px;font-weight:900;color:#fff;letter-spacing:3px;">LAVA</div><div style="font-size:10px;font-weight:700;color:#FFC9A3;letter-spacing:1.4px;text-transform:uppercase;margin-top:4px;">Training Department</div></td>' +
        '<td align="right" valign="middle" style="' + F + 'font-size:10px;line-height:1.6;color:#F7DCDC;">Form LAVA-TRN-ER<br>' + (r.referenceNo ? 'Ref. ' + esc(r.referenceNo) : '') + '</td>' +
        '</tr></table></td></tr>' +
      '<tr><td style="height:4px;line-height:4px;font-size:0;background:' + BRAND.orange + ';background-image:linear-gradient(90deg,' + BRAND.orange + ',' + BRAND.red + ');">&nbsp;</td></tr>' +

      // Title
      '<tr><td class="px" align="center" style="padding:22px 28px 4px;' + F + '">' +
        '<div style="font-size:20px;font-weight:900;letter-spacing:2px;color:#1F1F1F;">EXAMINATION RESULT FORM</div>' +
        '<div style="font-size:13px;font-weight:700;color:' + BRAND.redDark + ';margin-top:6px;">' + esc(r.examTitle) + '</div>' +
        '<div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#7A6E6E;margin-top:6px;">Confidential &middot; For LAVA training staff only</div>' +
      '</td></tr>' +

      // A. Candidate
      section('A', 'Candidate Information') +
      block('<tr>' + field('Virtual Assistant', esc(r.name)) + field('Agency / Team', esc(r.agency || 'LAVA Training Batch')) + '</tr>' +
            '<tr>' + field('Trainer', esc(r.trainer)) + field('Take Number', esc(r.takeNumber + ' of ' + r.maxTakes)) + '</tr>' +
            '<tr>' + field('Date Submitted', esc(r.submittedAt || '-')) + field('Time Used', esc((r.durationUsed || '-') + ' of 30:00')) + '</tr>' +
            '<tr>' + field('Submission', r.autoSubmitted ? '<span style="color:' + BRAND.fail + ';">Auto-submitted (time ran out)</span>' : 'Submitted by VA') + field('Certificate No.', r.passed && r.certificateNumber ? esc(r.certificateNumber) : '<span style="color:#9A8F8F;font-weight:400;">Not issued</span>') + '</tr>') +

      // B. Result
      section('B', 'Examination Result') +
      block('<tr><td colspan="2" style="' + CELL + 'background:' + (r.passed ? BRAND.passSoft : BRAND.failSoft) + ';padding:14px;">' +
              '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
              '<td valign="middle" style="' + F + '"><div style="' + LBL + '">Final Result</div><div style="font-size:26px;font-weight:900;letter-spacing:3px;color:' + sc + ';margin-top:2px;">' + word + '</div></td>' +
              '<td align="right" valign="middle" style="' + F + '"><div style="' + LBL + '">Final Score</div><div style="font-size:34px;font-weight:900;color:' + sc + ';margin-top:2px;">' + r.percentage + '%</div></td>' +
              '</tr></table></td></tr>') +
      block('<tr>' + scoreCell('Correct', r.correct + '/' + r.total, BRAND.pass) + scoreCell('Incorrect', String(r.missed.length - r.unanswered), BRAND.fail) + scoreCell('Unanswered', String(r.unanswered), '#6B6B6B') + scoreCell('Passing Score', r.passingScore + '%', '#1F1F1F') + '</tr>') +
      block('<tr><td style="' + CELL + 'border-top:0;"><div style="' + LBL + '">Remarks</div><div style="font-size:13px;color:#1F1F1F;margin-top:3px;line-height:1.5;">' + remarks + '</div></td></tr>') +

      // C. Item review
      section('C', 'Item Review: Incorrect Answers') +
      block(review) +

      // D. Certification
      section('D', 'Certification') +
      block('<tr><td colspan="2" style="' + CELL + 'font-size:12px;line-height:1.55;color:#3A3030;">This form certifies that the examination above was taken through the LAVA Training Exam Portal and scored automatically against the official answer key.</td></tr>' +
            '<tr>' + field('Evaluated By', 'LAVA Exam Portal (system-scored)') + field('Reviewed By / Date', '<span style="display:block;height:18px;border-bottom:1px solid #9A8F8F;"></span>') + '</tr>') +

      // Footer
      '<tr><td class="px" style="padding:20px 28px 22px;' + F + 'font-size:10px;line-height:1.6;color:#7A6E6E;" align="center">Generated automatically on submission &middot; <b style="color:' + BRAND.red + ';letter-spacing:1.5px;">LAVA AUTOMATION</b></td></tr>' +
      '</table></td></tr></table></body></html>';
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
    buildEmailText: buildEmailText
  };
});
