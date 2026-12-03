# NextHire v1.3 চালু করার নিয়ম

Node.js 24 LTS ব্যবহার করো। জিপ extract করে nexthire-mern ফোল্ডারে terminal খুলো। আগের private .env ও database থাকলে সেগুলো সংরক্ষণ করো। নতুন জিপে কোনো real .env বা node_modules রাখা হয়নি।

প্রথমে একবারে একটি command চালাও:

```bash
npm ci
```

এটি প্রয়োজনীয় packages install করবে।

```bash
npm run setup
```

এটি নতুন server/.env তৈরি করবে; আগেরটি থাকলে বদলাবে না।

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

Real inbox-এ email পাঠাতে নিজের SMTP provider-এর settings server/.env-এ বসাতে হবে। এখানে password বা API key পাঠানোর প্রয়োজন নেই। SMTP setup ও production চালানোর বিস্তারিত README.md-এ আছে। Email verification এই ভার্সনে যোগ করা হয়নি।

## v1.2-এর নতুন ফিচার পরীক্ষা

1. Candidate হিসেবে login করে My profile থেকে PDF CV (সর্বোচ্চ 5 MB) ও profile photo (PNG/JPEG/WebP, সর্বোচ্চ 3 MB) upload করো।
2. Career details থেকে Education, Work experience, Projects ও Certifications যোগ করো। Add to profile draft-এর পরে Save career profile চাপতে হবে।
3. Job-এ apply করার সময় uploaded CV বা আগের মতো HTTPS resume link বেছে নিতে পারবে।
4. Recruiter-এর Applicants পেজ থেকে নাম/skills/status দিয়ে খুঁজে candidate-এর সম্পূর্ণ profile দেখা যাবে।
5. পরের application stage নিজে select করে Update stage চাপো। Candidate সেই পরিবর্তন ও message timeline-এ দেখতে পাবে।
6. Header-এর bell বা Notifications পেজে application ও connection updates দেখো; mark read ও email preferences-ও আছে।
7. বাস্তব email-এর জন্য আগের SMTP settings দরকার। Local file mode-এ npm run mail:inbox দিয়ে messages দেখবে।

CV MongoDB-তে private থাকে। পুরোনো application-এ পাঠানো CV, profile-এর CV পরে বদলালেও বদলায় না। Email verification এখনো যোগ করা হয়নি। নিজের database ও .env আগের মতোই রাখবে; database reset করতে হবে না।

## v1.3-এর নতুন ফিচার: ১১–১৫

1. Recruiter → My job posts → Applicants → Open hiring board। প্রতিটি stage আলাদা থাকবে; পুরোনো status পরিবর্তনের নিয়মই চলবে।
2. Candidate card-এর Private notes & interview খুলে নোট লিখবে। এই নোট শুধু তুমি দেখবে; candidate বা অন্য recruiter দেখবে না।
3. একই tools-এর Interviews tab থেকে তারিখ, সময়, meeting link/location দিয়ে invitation পাঠাবে। সময় তোমার device-এর timezone অনুযায়ী। একই candidate বা organiser-এর সময়ের সংঘর্ষ হলে অন্য সময় নিতে হবে।
4. Candidate → Interviews থেকে accept, decline বা নতুন সময় চাইতে পারবে। Recruiter revised invitation পাঠালে আবার accept করতে হবে। Notifications-এ update ও reminder থাকবে।
5. Applicant card বা My applications-এর View application থেকে Message চাপো। Messages-এ reply, read status, block/unblock ও received message report করা যাবে। Admin → Message reports থেকে review করবে।
6. Find a job-এ filter বসিয়ে Save this search চাপো। Saved searches & alerts থেকে edit, pause/resume ও remove করা যাবে। নতুন মিলে যাওয়া চাকরির alert Notifications-এ আসবে।
7. Candidate dashboard-এর For you-তে profile skills ও project technologies অনুযায়ী চাকরি দেখবে। আগে apply করা বা বন্ধ/expired চাকরি সেখানে থাকবে না। Skill match না থাকলে সেটা পরিষ্কারভাবে দেখাবে।

Email verification এখনো পিছিয়ে রাখা হয়েছে। নতুন email alerts-এর জন্য আগের SMTP settings ব্যবহার করবে। Reminders ও job alerts স্বয়ংক্রিয়ভাবে চালাতে API process চালু রাখতে হবে। আলাদা কোনো API key লাগে না।

আগের installation থেকে upgrade করলে database ও private .env রাখবে। নতুন folder-এ npm ci এবং npm run build চালিয়ে আগের মতো npm start বা npm run dev ব্যবহার করবে। Database reset করার প্রয়োজন নেই। বিস্তারিত docs/UPGRADE_v1.3.md-এ আছে।
