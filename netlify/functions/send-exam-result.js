/* Netlify Function: POST /.netlify/functions/send-exam-result
 *
 * Receives the VA's answers, re-scores them against the official answer key
 * (js/questions.js), builds the branded LAVA report (js/report-template.js)
 * and emails it to the training team through Resend (https://resend.com).
 *
 * Netlify environment variables (Site settings -> Environment variables):
 *   RESEND_API_KEY            required  API key from resend.com
 *   EMAIL_FROM                required  sender name + address on your verified Resend domain
 *                                       (format: Display Name <address@your-domain>)
 *   EXAM_RESULT_RECIPIENTS    optional  comma-separated list; overrides the default list below
 *   EMAIL_REPLY_TO            optional  reply-to address
 */
const QUESTIONS = require('../../js/questions.js');
const REPORT = require('../../js/report-template.js');

const DEFAULT_RECIPIENTS = [
  'jonas@lavaautomation.com',
  'au@lavaautomation.com',
  'shandyl.s@lavaautomation.com',
  'leo@lavaautomation.com'
];
const PASSING_SCORE = 90;
const MAX_TAKES = 3;

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  let data;
  try { data = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { ok: false, error: 'Invalid JSON' }); }

  const name = clean(data.name, 120);
  if (!name) return json(400, { ok: false, error: 'Missing candidate name' });

  const answers = {};
  if (data.answers && typeof data.answers === 'object') {
    Object.keys(data.answers).slice(0, 200).forEach((k) => { answers[String(k)] = clean(data.answers[k], 500); });
  }
  const order = Array.isArray(data.order) ? data.order.slice(0, 200).map(String) : [];

  const takeNumber = Math.min(MAX_TAKES, Math.max(1, parseInt(data.takeNumber, 10) || 1));
  const result = REPORT.scoreExam(QUESTIONS, order, answers, {
    name,
    agency: clean(data.agency, 120),
    trainer: clean(data.trainer, 120) || 'LAVA Training Department',
    takeNumber,
    maxTakes: MAX_TAKES,
    passingScore: PASSING_SCORE,
    certificateNumber: clean(data.certificateNumber, 40),
    submittedAt: clean(data.submittedAt, 80),
    durationUsed: clean(data.durationUsed, 10),
    autoSubmitted: !!data.autoSubmitted,
    referenceNo: clean(data.referenceNo, 40)
  });

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    return json(503, { ok: false, error: 'Email is not configured (RESEND_API_KEY / EMAIL_FROM missing)', percentage: result.percentage, passed: result.passed });
  }

  const recipients = (process.env.EXAM_RESULT_RECIPIENTS || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const to = recipients.length ? recipients : DEFAULT_RECIPIENTS;

  const siteUrl = (process.env.URL || process.env.DEPLOY_PRIME_URL || '').replace(/\/$/, '');
  const html = REPORT.buildEmailHtml(result, { logoUrl: siteUrl ? siteUrl + '/images/logo.png' : '' });
  const text = REPORT.buildEmailText(result);

  const payload = { from, to, subject: REPORT.buildSubject(result), html, text };
  if (process.env.EMAIL_REPLY_TO) payload.reply_to = process.env.EMAIL_REPLY_TO;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const detail = await res.text();
      console.error('Resend error', res.status, detail);
      return json(502, { ok: false, error: 'Email provider rejected the message', status: res.status });
    }
    return json(200, { ok: true, recipients: to.length, percentage: result.percentage, passed: result.passed });
  } catch (err) {
    console.error('Email send failed', err);
    return json(502, { ok: false, error: 'Email provider unreachable' });
  }
};
