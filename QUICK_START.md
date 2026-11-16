# 🚀 Quick Start Guide

## Option 1: Development Mode (No Email Setup Required)

Perfect for testing! OTPs will be displayed in the server console.

1. **Install dependencies:**
   ```bash
   cd server
   npm install
   cd ../client
   npm install
   ```

2. **Configure local OTP mode (optional):**
   ```bash
   cd ../server
   copy .env.example .env
   ```
   Leave `EMAIL_USER` and `EMAIL_PASS` empty to print OTPs in the backend terminal. Set `ADMIN_PASSWORD` to a private password to enable admin login. For admin content editing, also configure `FIREBASE_SERVICE_ACCOUNT_JSON` in `server/.env`.

3. **Start the servers:**
   
   Terminal 1 (Backend):
   ```bash
   cd server
   npm start
   ```
   
   Terminal 2 (Frontend):
   ```bash
   cd client
   npm run dev
   ```

4. **Login:**
   - Go to `http://localhost:3000`
   - Enter any email address
   - **Check the server console/terminal** for the OTP code
   - Enter the OTP to login

That's it! No email configuration needed for testing. 🎉

---

## Option 2: Production Mode (With Email)

For a production deployment, follow the production checklist in [SETUP.md](./SETUP.md). The deployed backend requires valid SMTP credentials, a Firebase service account, a 16+ character admin password, and the frontend origin. The old hardcoded admin password has been removed; configure a new password before deploying.

---

## Troubleshooting

**OTP not showing in console?**
- Make sure the backend server is running
- Check the terminal where you ran `npm start` in the server folder

**Email not working?**
- Verify `.env` file exists in `server/` folder
- Check email credentials are correct. For Gmail, use a current App Password; update `EMAIL_USER` and `EMAIL_PASS` in the deployed backend's environment settings as well.
- For Gmail: Use App Password, not regular password
- Test with: `GET http://localhost:3001/api/auth/test-email`

**Port already in use?**
- Change `PORT` in `.env` file
- Update `vite.config.js` proxy target if needed

**Production email is failing?**
- Check the backend's `GET /api/auth/test-email` endpoint and Vercel logs.
- For Gmail, use a current App Password. Update the credentials in the deployed backend environment and redeploy.

---

## Pages Available

- `/login` - Entry point and email OTP login
- `/intro` - Phase 1: Interactive Knock-Knock & Celebration
- `/keyhole` - Phase 2: Memory Tumbler Puzzle
- `/orbit` - Phase 3: 3D Photo Sphere Orbit
- `/whispers` - Phase 4: Heartfelt Whispers & Poem
- `/stars` - Phase 5: 3D Celestial Timeline & Constellations
- `/wishes` - Phase 6: Video Wishes
- `/secret-admin/login` - Secret Admin Login & Content Dashboard

Enjoy your birthday app! 🎂🎉✨
