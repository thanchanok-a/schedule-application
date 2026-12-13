# Restaurant schedule

A website that also installs on phones like an app. Managers build the weekly schedule, post open shifts, approve pick-up requests, and send schedules by email, text or LINE. Staff sign in with their email (no password) to see their shifts and ask for open ones.

Everything below uses free plans. You only pay if you later want automatic text messages, or your own web address.

---

## Setup (about 30 minutes, one time)

### 1. Put the code on GitHub
Claude does this for you once your GitHub account is connected. You'll get a private repository called `restaurant-schedule`.

### 2. Create the database (Supabase)
1. Go to **supabase.com**, sign up (free), and press **New project**. Choose the region closest to you (for example Singapore) and save the database password somewhere safe.
2. When the project is ready, open **SQL Editor** in the left menu and press **New query**.
3. Open the file `supabase/schema.sql`, copy all of it, and paste it in.
4. At the very bottom, change both copies of `manager@example.com` to **your own email**. This makes you the manager.
5. Press **Run**. It should say "Success".

### 3. Turn on sign-in codes
1. In Supabase, go to **Authentication → Emails → Templates → Magic Link**.
2. Add this line to the message: `Your sign-in code: {{ .Token }}`, then save.
   (Staff can then type the code in the app. That works better than the link when the app is installed on a phone.)

### 4. Put the website online (Vercel)
1. Go to **vercel.com** and sign up with your GitHub account (free "Hobby" plan).
2. Press **Add New → Project**, pick `restaurant-schedule`, and press **Import**.
3. Under **Environment Variables**, add these two. You'll find both in Supabase under **Project Settings → API** (or **API Keys**):
   - `VITE_SUPABASE_URL`: the Project URL
   - `VITE_SUPABASE_ANON_KEY`: the anon or publishable key (NOT the secret / service_role key)
4. Press **Deploy**. You'll get a web address like `restaurant-schedule.vercel.app`.
5. Back in Supabase, go to **Authentication → URL Configuration** and set **Site URL** to that web address.

### 5. Start using it
1. Open your web address, type your email, and sign in with the code you're emailed.
2. In the **Staff** tab, add each person with their email and mobile number.
3. Send your staff the web address. They sign in with the email you entered for them.

**Add it to a phone's home screen (works like an app):**
- iPhone: open the address in **Safari**, tap **Share**, then **Add to Home Screen**.
- Android: open the address in **Chrome**, tap the **⋮** menu, then **Install app** (or **Add to Home screen**).

---

## Sending schedules

The **Send schedule** tab has three ways to send:

| Way | Cost | How it works |
|---|---|---|
| Email / Text / LINE buttons | Free | Opens your own email, text or LINE app with the message already written. You press Send. |
| Copy | Free | Copies the message so you can paste it anywhere, such as your LINE group. |
| **Email all staff now** | Free up to 3,000 emails a month | The app sends every person their own schedule automatically. Needs step 6. |

### 6. (Optional) Automatic emails with Resend
1. Sign up at **resend.com** (free). To email your staff, Resend needs you to verify a web domain you own (for example `yourrestaurant.com`). A domain costs about $10–15 a year if you don't have one.
2. Create an API key in Resend.
3. Install the Supabase command line tool (supabase.com/docs/guides/cli), then in this folder run:
   ```
   supabase login
   supabase link --project-ref YOUR-PROJECT-REF
   supabase secrets set RESEND_API_KEY=re_xxx MAIL_FROM="Schedule <schedule@yourrestaurant.com>"
   supabase functions deploy send-schedule
   ```
4. Recommended: in Supabase **Authentication → Emails → SMTP Settings**, turn on custom SMTP using Resend's SMTP details. Supabase's built-in email only sends a few sign-in emails per hour, so you'll need this once all your staff are signing in.

Claude can walk you through this step when you're ready.

---

## For developers

- React + Vite single-page app, with Supabase for auth, Postgres and realtime.
- `supabase/schema.sql` covers tables, row-level security (staff read, managers write, staff create and cancel their own pick-up requests), and the `approve_request` function.
- `supabase/functions/send-schedule` is an Edge Function that emails weekly schedules through Resend.
- `public/manifest.webmanifest` and `public/sw.js` make it an installable PWA.
- Local run: copy `.env.example` to `.env.local`, fill in the keys, then `npm install && npm run dev`.
