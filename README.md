# PRACTICAL ASSESSMENT DASHBOARD — ADTEC JTM Kampus Shah Alam

Practical Validation & Practical Assessment dashboard for AMT students, by batch and by student, with student photos, a 3D turbofan progress model and batch analysis.

| Part | Where | Role |
|---|---|---|
| Website | GitHub Pages (this repo, public) | Dashboard + student update form |
| Data | Google Sheet **PA Tracker – Database** in the owner's Drive | Batches, students, X/A/L status, log (PRIVATE) |
| Photos | Drive folder **022 GAMBAR STUDENT AMT** | Read by Apps Script and shown in the dashboard |
| Connector | Google Apps Script (`apps-script/Code.gs`) | JSON API between the website and the Sheet/Drive |

No student data is stored in GitHub. GitHub only holds the website code.

## Step 1 — Apps Script
1. Sign in to Google (the account that owns the Drive folders) → https://script.google.com → **New project** → name it `PA Tracker API`.
2. Paste all of `apps-script/Code.gs` → Save.
3. Choose **setup** → Run → Review permissions → Advanced → Go to project (unsafe) → Allow.
   The *Execution log* shows the database link and the **instructor PIN**.
4. Run **importAllFromTrackingFolder** (imports the `Sem N - x/yyyy Practical Assessment Tracking` files).
5. Run **linkFromChecklists**: matric numbers are taken from `AMT_xxxxx_checklist.docx` (matched by name within the batch) and photos are linked.
6. Run **photosFromChecklists**: photos are taken straight from the checklists for students who still have none.
7. **Deploy → New deployment → Web app**: Execute as **Me**, Who has access **Anyone** → copy the `/exec` URL.

## Step 2 — Connect the website
Edit `config.js` and paste the URL into `API_URL`.

## Step 3 — GitHub Pages
Settings → Pages → Deploy from a branch → `main` / root → Save.
- Dashboard: `https://zulhisham-aviation.github.io/practical-assessment-dashboard/`
- Student form: `…/practical-assessment-dashboard/?page=update`

Without `API_URL`, the site opens in **demo mode** (sample names).

## Adding the latest batch
1. Save the new batch checklist in the **022 GAMBAR STUDENT AMT** folder as `AMT_<batch>_checklist.docx` (e.g. `AMT_12027_checklist.docx`), with the same table: NO | PHOTO | NAME | IC NO. | MATRIC NO.
2. Open the **PA Tracker API** Apps Script project → choose **importNewBatches** → Run.
3. Done. The batch appears with names, IC numbers, matric numbers and photos. The semester is worked out from the intake date (1/yyyy = January, 2/yyyy = July), and the dashboard is ordered from Semester 1 upwards.

No redeploy is needed to add a batch.

## Task status
Each task has two separate marks: **Validation** and **Assessment** (both can be ticked together).
In the *Records* sheet: `X` = Validation only, `A` = Assessment only, `L` = both.

## Batch analysis
Schedule status (on track / needs attention / behind), Validation → Assessment funnel, ready-for-assessment list, bottleneck tasks, Internal vs External, risk flags, 12-week trend and a student × task heatmap.
"Due tasks" are the tasks from semesters before the batch's current semester.

## Updating the Apps Script code
Deploy → Manage deployments → Edit → Version: New version → Deploy (the URL stays the same).
