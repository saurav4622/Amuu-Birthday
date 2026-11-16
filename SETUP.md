# Quick Setup Guide

## Step 1: Install Dependencies

```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

## Step 2: Configure Email (Optional for Local Development)

For local testing without email, copy the example file and leave `EMAIL_USER` and `EMAIL_PASS` empty. The OTP will be printed in the backend terminal. Set a private `ADMIN_PASSWORD` in `server\.env` for the admin page. Admin content saves require a Firebase service-account JSON in `FIREBASE_SERVICE_ACCOUNT_JSON`.

1. Copy the example environment file:
   ```bash
   cd server
   copy .env.example .env
   ```
   (On Linux/Mac: `cp .env.example .env`)

2. Edit `.env` file with your settings:

   **For Gmail:**
   - Go to https://myaccount.google.com/apppasswords
   - Generate an App Password
   - Use that password in `.env`

   ```env
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USER=your-email@gmail.com
   EMAIL_PASS=your-16-char-app-password
   EMAIL_FROM=your-email@gmail.com
   PORT=3001
   NODE_ENV=development
   ADMIN_PASSWORD=use-a-long-unique-password
   CLIENT_ORIGIN=http://localhost:3000
   ```

For admin content editing, set `FIREBASE_SERVICE_ACCOUNT_JSON` to the Firebase service-account JSON on one line. In Firebase Console, open **Project settings → Service accounts → Generate new private key**. Keep this value private and never commit `.env`.

## Step 3: Start Servers

**Terminal 1 - Backend:**
```bash
cd server
npm start
```

**Terminal 2 - Frontend:**
```bash
cd client
npm run dev
```

## Step 4: Access the App

1. Open browser: `http://localhost:3000`
2. Enter your email address
3. Check the backend terminal for the 6-digit OTP if email is not configured; otherwise check your inbox
4. Enter OTP to login
5. Enjoy the birthday surprise! 🎉

## Troubleshooting

**Email not working?**
- Make sure `.env` file exists in `server/` folder
- For Gmail: Use a valid App Password, not your regular password
- Check server console for error messages

**Port already in use?**
- Change PORT in `.env` file
- Update `vite.config.js` proxy target if needed

## Production deployment

The backend runs on Vercel and the frontend is hosted on Firebase Hosting. Configure these backend environment variables in Vercel before deploying:

- `NODE_ENV=production`
- `FIREBASE_SERVICE_ACCOUNT_JSON` (service account for the Firebase project)
- `ADMIN_PASSWORD` (unique password of at least 16 characters)
- `CLIENT_ORIGIN` (the exact Firebase Hosting origin, for example `https://annu-birthday-project.web.app`)
- `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, and `EMAIL_FROM` (valid SMTP credentials; Gmail requires an App Password)

Add these values in **Vercel → Project → Settings → Environment Variables**. Use a new, unique admin password; do not reuse the old hardcoded password. `FIREBASE_SERVICE_ACCOUNT_JSON` is the full service-account JSON, stored as a secret environment variable. `CLIENT_ORIGIN` must exactly match your public Firebase Hosting URL or custom domain.

For Gmail's `EMAIL_PASS`, create an App Password from the Google account that owns `EMAIL_USER`; do not use the normal account password. The live endpoint previously returned SMTP `535 5.7.8`, so replace the rejected deployed credentials and redeploy the backend.

Set `VITE_API_URL` in the frontend build environment to the deployed backend origin (for example, `https://amuu-birthday.vercel.app`), then build and deploy the backend and frontend:

```powershell
cd server
vercel --prod
cd ..
cd client
npm run build
cd ..
firebase deploy --only hosting,firestore:rules
```

The Firestore rules allow public reads of `birthdayContent` for the birthday pages and deny browser writes; admin content updates go through the authenticated backend. The backend uses Firestore to persist OTPs and sessions across Vercel instances.

After deployment, verify `GET https://<backend-host>/api/auth/test-email` reports a valid email configuration and test user login, admin login, admin save, and logout on the deployed site.
