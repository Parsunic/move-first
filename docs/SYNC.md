# Turning on accounts and sync

You need a free [Supabase](https://supabase.com) project. It takes about five minutes.

1. **Create a project** in the Supabase dashboard. Any name and region will do.
2. **Create the table.** Open the SQL editor, paste all of [`supabase/migrations/0001_attempts.sql`](../supabase/migrations/0001_attempts.sql) and run it once.
3. **Put the code in the email.** Under Authentication, find the email templates. In both the "Magic link or OTP" and "Confirm signup" templates, add this line: `Your code is {{ .Token }}`. Without it the email only has a link, which opens the browser and not the app on your home screen.
4. **Set the address.** Under Authentication, URL configuration, set the site URL to the app's address.
5. **Tell the app.** Add two environment variables in Vercel, then deploy again:
   - `VITE_SUPABASE_URL`: the project URL
   - `VITE_SUPABASE_KEY`: the publishable key. It's meant to be public. Never use the secret key here.

An Account section then appears in Settings.

## Who can sign in

Supabase's built-in email is for testing. It sends two emails an hour, and only to people in your Supabase organisation. For anyone else, connect your own email sender under Authentication, SMTP settings.

## What is stored

One row for each answer: the position, the move you played, whether it was right, and when. Settings and free play stay on the device. Row-level security lets each account read and add only its own rows, and the server fills in the owner.

Everything is still saved on the device first, so training works offline. It syncs when you sign in, open the app, come back online, or a few seconds after an answer.
