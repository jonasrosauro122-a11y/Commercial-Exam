# LAVA Commercial Exam: Email Result Report Setup

When a VA submits the exam, a branded LAVA result report is emailed to:

- jonas@lavaautomation.com
- au@lavaautomation.com
- shandyl.s@lavaautomation.com
- leo@lavaautomation.com

The report shows the VA's score, PASSED/FAILED, take number, time used, and every
item they got wrong with their answer and the correct answer. The server re-checks
the score against the answer key, so the emailed result can't be faked from the browser.

## One-time setup (about 10 minutes)

The email is sent through **Resend** (free tier: 3,000 emails/month).

1. Create an account at https://resend.com.
2. **Domains → Add Domain → `lavaautomation.com`**. Add the DNS records it shows
   (wherever lavaautomation.com's DNS is managed), then wait for "Verified".
3. **API Keys → Create API Key** (permission: Sending access). Copy the key.
4. In **Netlify → Site configuration → Environment variables**, add:

   | Key | Value |
   |---|---|
   | `RESEND_API_KEY` | the key from step 3 |
   | `EMAIL_FROM` | `LAVA Training <exams@` + your domain + `>` (do **not** tick "Contains secret values" for this one) |

   Optional:
   | `EXAM_RESULT_RECIPIENTS` | comma-separated list, if you want to change who receives it later (no code edit needed) |
   | `EMAIL_REPLY_TO` | e.g. `leo@lavaautomation.com` |

5. Redeploy the site (Deploys → Trigger deploy). Netlify picks up `netlify.toml`
   and the function in `netlify/functions/` automatically.

**Test it:** take the exam with a test name. You should get the email within a minute.
Netlify → Functions → `send-exam-result` → Logs shows any errors.

## Backup copy

Every submission is also saved in **Netlify → Forms → commercial-exam-results**,
including a text version of the full report. If you'd like an email from there too,
set it up under Forms → Form notifications.

## Swapping the result pictures

The Pass and Try Again pictures are `images/passed.svg` and `images/try-again.svg`.
To use your own photos, drop them in `images/` and change this line near the top of
the script in `index.html`:

```js
const RESULT_IMAGES = { pass: 'images/passed.svg', fail: 'images/try-again.svg' };
```

## Previewing the report

After a submission, open **Admin Review** (admin password), then **Preview Email Report**
to see exactly what was emailed. It can also be printed or saved as a PDF from there.
