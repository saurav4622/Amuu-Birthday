import { createHash, randomInt } from 'node:crypto';
import nodemailer from 'nodemailer';
import { consumeOtp, deleteOtp, saveOtp } from './storage.js';

export const getCleanEmailPass = () => (process.env.EMAIL_PASS || '').replace(/\s+/g, '');

// Configure email transporter
export const createTransporter = () => {
  const host = process.env.EMAIL_HOST || 'smtp.gmail.com';
  const cleanPass = getCleanEmailPass();

  const options = {
    auth: {
      user: process.env.EMAIL_USER,
      pass: cleanPass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  };

  if (host === 'smtp.gmail.com') {
    options.service = 'gmail';
  } else {
    options.host = host;
    options.port = parseInt(process.env.EMAIL_PORT || '587', 10);
    options.secure = options.port === 465;
  }

  return nodemailer.createTransport(options);
};

// Generate a 6-digit OTP
export const generateOTP = () => {
  return randomInt(100000, 1000000).toString();
};

// Send OTP via email
export const sendOTP = async (email) => {
  let otp;
  let otpStored = false;

  try {
    otp = generateOTP();
    const otpHash = createHash('sha256').update(otp).digest('hex');
    await saveOtp(email, otpHash, Date.now() + 5 * 60 * 1000);
    otpStored = true;

    const hasEmailConfig = Boolean(process.env.EMAIL_USER && getCleanEmailPass());
    const isDevMode = (process.env.NODE_ENV !== 'production' && !hasEmailConfig) || process.env.ALLOW_DEV_OTP === 'true';

    // Development mode: Log OTP to console instead of sending email
    if (isDevMode) {
      console.log('\n🎉 ============================================');
      console.log('📧 OTP REQUESTED FOR:', email);
      console.log('🔑 YOUR OTP CODE IS:', otp);
      console.log('⏰ This OTP expires in 5 minutes');
      console.log('💡 Running in development/demo mode');
      console.log('============================================\n');
      return { success: true, message: 'OTP generated! Check server console for the code.', devMode: true, otp };
    }

    if (!hasEmailConfig) {
      await deleteOtp(email);
      return { success: false, message: 'OTP email service is not configured on the server.' };
    }

    // Send OTP by email when credentials are configured.
    const transporter = createTransporter();

    const mailOptions = {
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to: email,
      subject: '🎉 Hii baby, Happy Birthday!',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 10px;">
          <div style="background: white; padding: 30px; border-radius: 10px;">
            <h1 style="color: #667eea; text-align: center;">🎂 Happy Birthday! 🎉</h1>
            <p style="font-size: 16px; color: #333; line-height: 1.6;">
              Hello! babe, I am so excited to wish you a happy birthday!👋
            </p>
            <p style="font-size: 16px; color: #333; line-height: 1.6;">
              Your One-Time Password (OTP) to access your special birthday surprise is:
            </p>
            <div style="text-align: center; margin: 30px 0;">
              <div style="display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 15px 30px; border-radius: 8px; font-size: 32px; font-weight: bold; letter-spacing: 5px;">
                ${otp}
              </div>
            </div>
            <p style="font-size: 14px; color: #666; line-height: 1.6;">
              This OTP will expire in 5 minutes. If you didn't request this, please ignore this email.
            </p>
            <p style="font-size: 14px; color: #666; margin-top: 20px;">
              Have a wonderful birthday! 🎈🎁✨
            </p>
          </div>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`✅ OTP email sent successfully to ${email}`);
    return { success: true, message: 'OTP sent successfully to ' + email };
  } catch (error) {
    console.error('❌ Error sending OTP:', error.message);

    // If running in development, allow OTP verification via console/response
    if (process.env.NODE_ENV !== 'production' && otpStored) {
      console.log('\n🎉 ============================================');
      console.log('📧 Email failed, but OTP is available for testing:');
      console.log('🔑 YOUR OTP CODE IS:', otp);
      console.log('⏰ This OTP expires in 5 minutes');
      console.log('============================================\n');
      return {
        success: true,
        message: 'Email failed (' + error.message + '), but OTP is generated for dev mode.',
        devMode: true,
        otp
      };
    }

    if (otpStored) await deleteOtp(email);
    return {
      success: false,
      message: 'Could not send verification email. Please check that SMTP credentials are valid, or contact the site administrator.'
    };
  }
};

// Verify OTP
export const verifyOTP = async (email, otp) => {
  const otpHash = createHash('sha256').update(otp).digest('hex');
  return consumeOtp(email, otpHash);
};
