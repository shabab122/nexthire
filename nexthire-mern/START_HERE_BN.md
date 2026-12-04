# NextHire v1.4 চালু করার নিয়ম

Node.js 24 LTS ব্যবহার করো। জিপ extract করে nexthire-mern ফোল্ডারে terminal খুলো। আগের private .env ও database থাকলে সেগুলো সংরক্ষণ করো। নতুন জিপে কোনো real .env বা node_modules রাখা হয়নি।

প্রথমে একবারে একটি command চালাও:

```bash
npm ci
```

এটি প্রয়োজনীয় packages install করবে।

```bash
npm run setup
```

এটি নতুন server/.env ও random private keys তৈরি করবে। আগের settings ও valid backup key রাখবে; backup key না থাকলে বা blank থাকলে সেটি একবার যোগ করবে। এই key হারালে encrypted backup restore করা যাবে না।

```bash
npm run dev:demo
```

এবার http://localhost:5173 খুলো। প্রথমবার temporary MongoDB download হতে পারে। Demo বন্ধ করলে তার data মুছে যায়; নিজের data রাখতে README-এর persistent database পদ্ধতি ব্যবহার করো।

| Account   | Email                 | Password      |
| --------- | --------------------- | ------------- |
| Candidate | candidate@example.com | Candidate123! |
| Recruiter | recruiter@example.com | Recruiter123! |
| Admin     | admin@example.com     | Admin123!     |

এগুলো শুধু local demo account। Public server-এ এগুলো ব্যবহার করবে না। নিজের database-এর জন্য npm run admin:create দিয়ে private admin বানাতে পারবে।

## এই ভার্সনে কী দেখবে

- Login page থেকে Forgot password। Local mode-এ reset email দেখতে npm run mail:inbox চালাও।
- Dashboard-এর Account security থেকে password পরিবর্তন। পরিবর্তনের পর সব device-এ আবার login লাগবে।
- Admin login করলে account management, recruiter verification, job moderation, reports ও support inbox।
- Recruiter dashboard থেকে Company profile, logo upload, Hiring team এবং Get verified।
- Company owner/manager team invite link দিতে পারবে। যে email-কে invite করা হয়েছে, সেই email-এর recruiter account দিয়েই join করতে হবে।
- নতুন unverified recruiter-এর job admin review-এর আগে public হবে না।
- Job details page থেকে সন্দেহজনক চাকরি report করা যাবে।

Real inbox-এ email পাঠাতে নিজের SMTP provider-এর settings server/.env-এ বসাতে হবে। এখানে password বা API key পাঠানোর প্রয়োজন নেই। SMTP setup ও production চালানোর বিস্তারিত README.md-এ আছে। Email verification এখন Email verification পেজে আছে।

## v1.2-এর নতুন ফিচার পরীক্ষা

1. Candidate হিসেবে login করে My profile থেকে PDF CV (সর্বোচ্চ 5 MB) ও profile photo (PNG/JPEG/WebP, সর্বোচ্চ 3 MB) upload করো।
2. Career details থেকে Education, Work experience, Projects ও Certifications যোগ করো। Add to profile draft-এর পরে Save career profile চাপতে হবে।
3. Job-এ apply করার সময় uploaded CV বা আগের মতো HTTPS resume link বেছে নিতে পারবে।
4. Recruiter-এর Applicants পেজ থেকে নাম/skills/status দিয়ে খুঁজে candidate-এর সম্পূর্ণ profile দেখা যাবে।
5. পরের application stage নিজে select করে Update stage চাপো। Candidate সেই পরিবর্তন ও message timeline-এ দেখতে পাবে।
6. Header-এর bell বা Notifications পেজে application ও connection updates দেখো; mark read ও email preferences-ও আছে।
7. বাস্তব email-এর জন্য আগের SMTP settings দরকার। Local file mode-এ npm run mail:inbox দিয়ে messages দেখবে।

CV MongoDB-তে private থাকে। পুরোনো application-এ পাঠানো CV, profile-এর CV পরে বদলালেও বদলায় না। নতুন account email verify করতে পারবে; পুরোনো account-এর access থাকবে। নিজের database ও .env আগের মতোই রাখবে; database reset করতে হবে না।

## v1.3-এর নতুন ফিচার: ১১–১৫

1. Recruiter → My job posts → Applicants → Open hiring board। প্রতিটি stage আলাদা থাকবে; পুরোনো status পরিবর্তনের নিয়মই চলবে।
2. Candidate card-এর Private notes & interview খুলে নোট লিখবে। এই নোট শুধু তুমি দেখবে; candidate বা অন্য recruiter দেখবে না।
3. একই tools-এর Interviews tab থেকে তারিখ, সময়, meeting link/location দিয়ে invitation পাঠাবে। সময় তোমার device-এর timezone অনুযায়ী। একই candidate বা organiser-এর সময়ের সংঘর্ষ হলে অন্য সময় নিতে হবে।
4. Candidate → Interviews থেকে accept, decline বা নতুন সময় চাইতে পারবে। Recruiter revised invitation পাঠালে আবার accept করতে হবে। Notifications-এ update ও reminder থাকবে।
5. Applicant card বা My applications-এর View application থেকে Message চাপো। Messages-এ reply, read status, block/unblock ও received message report করা যাবে। Admin → Message reports থেকে review করবে।
6. Find a job-এ filter বসিয়ে Save this search চাপো। Saved searches & alerts থেকে edit, pause/resume ও remove করা যাবে। নতুন মিলে যাওয়া চাকরির alert Notifications-এ আসবে।
7. Candidate dashboard-এর For you-তে profile skills ও project technologies অনুযায়ী চাকরি দেখবে। আগে apply করা বা বন্ধ/expired চাকরি সেখানে থাকবে না। Skill match না থাকলে সেটা পরিষ্কারভাবে দেখাবে।

v1.4-এ Email verification-ও যোগ হয়েছে। নতুন email alerts-এর জন্য আগের SMTP settings ব্যবহার করবে। Reminders ও job alerts স্বয়ংক্রিয়ভাবে চালাতে API process চালু রাখতে হবে। আলাদা কোনো API key লাগে না।

আগের installation থেকে upgrade করলে database ও private .env রাখবে। নতুন folder-এ npm ci এবং npm run build চালিয়ে আগের মতো npm start বা npm run dev ব্যবহার করবে। Database reset করার প্রয়োজন নেই। বিস্তারিত docs/UPGRADE_v1.3.md-এ আছে।


## v1.4-এর নতুন ফিচার

1. **Find a job → Advanced filters:** salary-এর currency আগে বেছে নাও, তারপর minimum/maximum ও month/year দাও। Skills comma দিয়ে লিখবে; সবগুলো exact skill মিলতে হবে। Posting date ও Indexed words-ও আছে। Save this search দিয়ে একই filters-এর job alert রাখা যায়।
2. **Recruiter → Analytics & reports:** date/company অনুযায়ী views, applications, stages ও CSV export। Report-এর সময় UTC; views আনুমানিক daily viewers এবং 90 দিন থাকে। Admin-এর Analytics পেজে সব অনুমোদিত scope দেখা যায়।
3. **Candidate → CV builder & feedback:** profile import করে আলাদা CV draft বানাও, Save CV draft চাপো, PDF download করো। Use saved PDF for applications চাপলে পরের application-এ এই CV যাবে; আগের application-এর CV বদলাবে না। বাংলা ও ইংরেজি PDF fonts দেওয়া আছে।
4. **CV review:** Basic checklist সবসময় চলে। নিজের server-এ Ollama চালু করে model pull করার পরে Use local Ollama AI বেছে নিলে AI review আসবে। Ollama না চললে Basic checklist বলে দেখাবে। Install ও configuration docs/BILLING_AI.md-এ দেওয়া আছে।
5. **Recruiter → Company billing:** local demo-তে fake checkout দিয়ে promotion/30-day Recruiter Pro pass পরীক্ষা করা যায়; টাকা কাটবে না। Owner/manager billing চালাবে। Pro pass-এ 3টি promotion credit থাকে, manual renewal লাগে। Real SSLCOMMERZ payment-এর জন্য নিজের merchant credentials ও verified email দরকার। এখানে কোনো password/key পাঠাবে না।
6. **Admin → Operations & recovery:** বর্তমান password confirm করে encrypted backup তৈরি/download/verify ও schedule করো। Backup থেকে recovery শুধু নতুন empty database-এ CLI দিয়ে হবে; existing database overwrite করা যাবে না। আগে docs/OPERATIONS.md পড়বে।
7. **Email verification:** নতুন registration-এর mail বা Email verification → Send verification email খুলো। Link-এর পেজে Verify my email চাপবে। Link 24 ঘণ্টা চলে ও একবার ব্যবহার হয়; resend-এর মাঝে 1 মিনিট লাগে। Local mail দেখতে npm run mail:inbox; বাস্তব mail-এর জন্য নিজের SMTP settings।

নিজের পুরোনো database, CV files ও .env রেখে upgrade করবে। npm ci → npm run setup → npm run check → npm test → npm run build চালিয়ে আগের মতো project চালু করবে। Public server-এ NODE_ENV=production, BILLING_MODE=off অথবা নিজের SSLCOMMERZ mode, HTTPS origins, SMTP এবং persistent backup disk configure করবে। বিস্তারিত docs/UPGRADE_v1.4.md-এ আছে।
