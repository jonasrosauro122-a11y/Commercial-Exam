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
    return (r.passed ? 'PASSED' : 'FAILED') + ' - ' + r.name + ' - ' + r.percentage + '% | LAVA Commercial Lines Exam (Take ' + r.takeNumber + ')';
  }

  function detailRow(label, value) {
    return '<tr>' +
      '<td style="padding:9px 0;border-bottom:1px solid ' + BRAND.line + ';font:600 12px/1.4 Arial,Helvetica,sans-serif;color:' + BRAND.muted + ';text-transform:uppercase;letter-spacing:.6px;width:42%;">' + esc(label) + '</td>' +
      '<td style="padding:9px 0;border-bottom:1px solid ' + BRAND.line + ';font:700 14px/1.4 Arial,Helvetica,sans-serif;color:' + BRAND.ink + ';">' + value + '</td>' +
      '</tr>';
  }

  function statCell(label, value, color) {
    return '<td align="center" style="padding:14px 6px;background:#FFFFFF;border:1px solid ' + BRAND.line + ';border-radius:10px;">' +
      '<div class="stat" style="font:800 24px/1.1 Arial,Helvetica,sans-serif;color:' + (color || BRAND.ink) + ';">' + value + '</div>' +
      '<div class="statl" style="margin-top:6px;font:700 10px/1.3 Arial,Helvetica,sans-serif;color:' + BRAND.muted + ';text-transform:uppercase;letter-spacing:.8px;">' + esc(label) + '</div>' +
      '</td>';
  }

  function missedItem(m) {
    var given = m.userAnswer ? esc(m.userAnswer) : '<em>No answer (unanswered)</em>';
    return '<tr><td style="padding:0 0 12px 0;">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ' + BRAND.line + ';border-left:4px solid ' + BRAND.red + ';border-radius:8px;background:#FFFFFF;">' +
      '<tr><td style="padding:14px 16px;">' +
      '<div style="font:800 11px/1 Arial,Helvetica,sans-serif;color:' + BRAND.red + ';text-transform:uppercase;letter-spacing:1px;">Question ' + m.displayNumber + '</div>' +
      '<div style="margin-top:8px;font:600 14px/1.5 Arial,Helvetica,sans-serif;color:' + BRAND.ink + ';">' + esc(m.question) + '</div>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px;">' +
      '<tr><td style="padding:8px 10px;background:' + BRAND.failSoft + ';border-radius:6px;font:13px/1.45 Arial,Helvetica,sans-serif;color:' + BRAND.fail + ';">' +
      '<strong>&#10007;&nbsp; VA answer:</strong> ' + given + '</td></tr>' +
      '<tr><td style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>' +
      '<tr><td style="padding:8px 10px;background:' + BRAND.passSoft + ';border-radius:6px;font:13px/1.45 Arial,Helvetica,sans-serif;color:' + BRAND.pass + ';">' +
      '<strong>&#10003;&nbsp; Correct answer:</strong> ' + esc(m.answer) + '</td></tr>' +
      '</table>' +
      '</td></tr></table>' +
      '</td></tr>';
  }

  /* opts.logoUrl: absolute URL of images/logo.png (emails can't load relative paths). */
  function buildEmailHtml(r, opts) {
    opts = opts || {};
    var statusColor = r.passed ? BRAND.pass : BRAND.fail;
    var statusSoft = r.passed ? BRAND.passSoft : BRAND.failSoft;
    var statusWord = r.passed ? 'PASSED' : 'FAILED';
    var verdict = r.passed
      ? 'Met the ' + r.passingScore + '% passing requirement. Certificate issued.'
      : 'Below the ' + r.passingScore + '% passing requirement. ' +
        (r.takeNumber >= r.maxTakes ? 'No takes remaining.' : (r.maxTakes - r.takeNumber) + ' take(s) remaining.');

    var logo = opts.logoUrl
      ? '<img src="' + esc(opts.logoUrl) + '" width="40" height="51" alt="LAVA" style="display:block;border:0;outline:none;width:40px;height:auto;">'
      : '';

    var missedBlock = r.missed.length
      ? '<tr><td class="px" style="padding:8px 32px 4px;">' +
          '<div style="font:800 16px/1.3 Arial,Helvetica,sans-serif;color:' + BRAND.ink + ';">Items Answered Incorrectly (' + r.missed.length + ')</div>' +
          '<div style="margin-top:4px;font:13px/1.5 Arial,Helvetica,sans-serif;color:' + BRAND.muted + ';">Numbering follows the randomized order the VA saw during this take.</div>' +
        '</td></tr>' +
        '<tr><td class="px" style="padding:12px 32px 12px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
          r.missed.map(missedItem).join('') +
        '</table></td></tr>'
      : '<tr><td class="px" style="padding:8px 32px 20px;"><div style="padding:16px;border-radius:8px;background:' + BRAND.passSoft + ';font:700 14px/1.5 Arial,Helvetica,sans-serif;color:' + BRAND.pass + ';text-align:center;">Perfect score: no incorrect items.</div></td></tr>';

    return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(buildSubject(r)) + '</title>' +
      '<style>@media only screen and (max-width:480px){td.px{padding-left:16px!important;padding-right:16px!important}td.outer{padding:12px 6px!important}div.stat{font-size:19px!important}div.statl{letter-spacing:0!important;font-size:9px!important}}</style></head>' +
      '<body style="margin:0;padding:0;background:#F3EEEC;">' +
      '<div style="display:none;max-height:0;overflow:hidden;">' + esc(r.name + ' ' + statusWord + ' with ' + r.percentage + '% (' + r.correct + '/' + r.total + ').') + '</div>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F3EEEC;"><tr><td class="outer" align="center" style="padding:24px 12px;">' +
      '<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:640px;background:#FFFFFF;border-radius:14px;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.08);">' +

      /* Header */
      '<tr><td style="background:' + BRAND.dark + ';background-image:linear-gradient(135deg,#0E0E0E 0%,' + BRAND.dark + ' 45%,#43080F 100%);padding:22px 32px;">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
          (logo ? '<td width="52" valign="middle" style="padding-right:14px;"><div style="background:#FFFFFF;border-radius:10px;padding:6px;width:40px;">' + logo + '</div></td>' : '') +
          '<td valign="middle">' +
            '<div style="font:900 22px/1 Arial,Helvetica,sans-serif;color:#FFFFFF;letter-spacing:3px;">LAVA</div>' +
            '<div style="margin-top:6px;font:700 11px/1.2 Arial,Helvetica,sans-serif;color:#FFC9A3;letter-spacing:1.6px;text-transform:uppercase;">Training Department &middot; Exam Result Report</div>' +
          '</td>' +
          '<td align="right" valign="middle" style="font:700 11px/1.5 Arial,Helvetica,sans-serif;color:#F7DCDC;">' + (r.referenceNo ? 'Ref. ' + esc(r.referenceNo) : '') + '</td>' +
        '</tr></table>' +
      '</td></tr>' +
      '<tr><td style="height:4px;line-height:4px;font-size:0;background:' + BRAND.orange + ';background-image:linear-gradient(90deg,' + BRAND.orange + ',' + BRAND.red + ');">&nbsp;</td></tr>' +

      /* Title + status */
      '<tr><td class="px" style="padding:28px 32px 6px;">' +
        '<div style="font:700 12px/1 Arial,Helvetica,sans-serif;color:' + BRAND.redDark + ';text-transform:uppercase;letter-spacing:2px;">Official Examination Result</div>' +
        '<div style="margin-top:10px;font:800 24px/1.25 Arial,Helvetica,sans-serif;color:' + BRAND.ink + ';">' + esc(r.examTitle) + '</div>' +
      '</td></tr>' +
      '<tr><td class="px" style="padding:18px 32px 8px;">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + statusSoft + ';border:1px solid ' + statusColor + ';border-radius:12px;"><tr>' +
          '<td style="padding:20px 22px;" valign="middle">' +
            '<div style="display:inline-block;padding:6px 14px;border-radius:999px;background:' + statusColor + ';font:900 13px/1 Arial,Helvetica,sans-serif;color:#FFFFFF;letter-spacing:2px;">' + statusWord + '</div>' +
            '<div style="margin-top:10px;font:800 18px/1.3 Arial,Helvetica,sans-serif;color:' + BRAND.ink + ';">' + esc(r.name) + '</div>' +
            '<div style="margin-top:4px;font:13px/1.5 Arial,Helvetica,sans-serif;color:' + BRAND.muted + ';">' + esc(verdict) + '</div>' +
          '</td>' +
          '<td align="right" valign="middle" style="padding:20px 22px;white-space:nowrap;">' +
            '<div style="font:900 44px/1 Arial,Helvetica,sans-serif;color:' + statusColor + ';">' + r.percentage + '%</div>' +
            '<div style="margin-top:6px;font:700 11px/1 Arial,Helvetica,sans-serif;color:' + BRAND.muted + ';text-transform:uppercase;letter-spacing:1px;">Final Score</div>' +
          '</td>' +
        '</tr></table>' +
      '</td></tr>' +

      /* Stats */
      '<tr><td class="px" style="padding:12px 32px 6px;">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="6" border="0" style="background:' + BRAND.soft + ';border-radius:12px;"><tr>' +
          statCell('Correct', r.correct + '/' + r.total, BRAND.pass) +
          statCell('Incorrect', String(r.missed.length - r.unanswered), BRAND.fail) +
          statCell('Unanswered', String(r.unanswered), BRAND.muted) +
          statCell('Passing', r.passingScore + '%', BRAND.ink) +
        '</tr></table>' +
      '</td></tr>' +

      /* Details */
      '<tr><td class="px" style="padding:18px 32px 10px;">' +
        '<div style="font:800 16px/1.3 Arial,Helvetica,sans-serif;color:' + BRAND.ink + ';margin-bottom:6px;">Candidate &amp; Exam Details</div>' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
          detailRow('Virtual Assistant', esc(r.name)) +
          detailRow('Agency / Team', esc(r.agency || 'LAVA Training Batch')) +
          detailRow('Trainer', esc(r.trainer)) +
          detailRow('Take Number', esc(r.takeNumber + ' of ' + r.maxTakes)) +
          detailRow('Result', '<span style="color:' + statusColor + ';">' + statusWord + '</span>') +
          (r.passed && r.certificateNumber ? detailRow('Certificate No.', esc(r.certificateNumber)) : '') +
          detailRow('Submitted', esc(r.submittedAt || '-')) +
          detailRow('Time Used', esc((r.durationUsed || '-') + ' of 30:00')) +
          detailRow('Submission', r.autoSubmitted ? '<span style="color:' + BRAND.fail + ';">Auto-submitted (time ran out)</span>' : 'Submitted by VA') +
        '</table>' +
      '</td></tr>' +

      missedBlock +

      /* Footer */
      '<tr><td class="px" style="padding:18px 32px 26px;border-top:1px solid ' + BRAND.line + ';background:' + BRAND.soft + ';">' +
        '<div style="font:12px/1.6 Arial,Helvetica,sans-serif;color:' + BRAND.muted + ';">This report was generated automatically by the LAVA Training Exam Portal when the exam was submitted. The score was re-checked against the official answer key. Confidential: for LAVA training staff only.</div>' +
        '<div style="margin-top:10px;font:800 12px/1 Arial,Helvetica,sans-serif;color:' + BRAND.red + ';letter-spacing:2px;">LAVA AUTOMATION</div>' +
      '</td></tr>' +

      '</table></td></tr></table></body></html>';
  }

  function buildEmailText(r) {
    var lines = [
      'LAVA TRAINING DEPARTMENT - EXAM RESULT REPORT',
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
