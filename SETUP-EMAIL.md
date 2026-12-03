# LAVA Commercial Exam: Email Result Report Setup

When a VA submits the exam, a branded LAVA result report is emailed to:

- jonas@lavaautomation.com
- au@lavaautomation.com
- shandyl.s@lavaautomation.com
- leo@lavaautomation.com

The report shows the VA's score, PASSED/FAILED, take number, time used, and every
item they got wrong with their answer and the correct answer. The server re-checks
the score against the answer key, so the emailed result can't be faked from the browser.

## Option A (easiest): EmailJS, no DNS needed

1. Sign up at https://www.emailjs.com (free: 200 emails/month).
2. **Email Services -> Add New Service** -> choose **Gmail** (Google Workspace) or **Outlook 365**
   -> **Connect Account** with the LAVA mailbox that should send the results -> **Create Service**.
   Copy the **Service ID**.
3. **Email Templates -> Create New Template**:
   - **Subject:** `{{subject}}`
   - **Content:** click **Edit Content -> Code Editor**, delete everything, and paste the whole contents of
     `EMAILJS-TEMPLATE.html` (open it in Notepad / TextEdit, Ctrl+A, Ctrl+C). Keep the `{{{...}}}` placeholders as they are.
   - **To Email:** `jonas@lavaautomation.com, au@lavaautomation.com, shandyl.s@lavaautomation.com, leo@lavaautomation.com`
   - **From Name:** `LAVA Training`
   - **Save**, then copy the **Template ID** (template Settings tab).
4. **Account -> General**: copy the **Public Key**.
5. In `index.html`, find `EMAILJS_CONFIG` near the top of the script and paste the three values between the quotes.
   Commit to GitHub; Netlify redeploys automatically.
6. Take a test exam. All four inboxes receive the Examination Result Form.

## Option B: Resend (needs DNS records)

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
