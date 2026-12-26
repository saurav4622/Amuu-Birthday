import 'dotenv/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import admin from 'firebase-admin';

const memory = new Map();
let firestore = null;

const hash = (value) => createHash('sha256').update(value).digest('hex');
const safeEqual = (left, right) => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
};

const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (serviceAccountJson) {
  try {
    const serviceAccount = JSON.parse(serviceAccountJson);
    if (serviceAccount.private_key) {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
    if (!admin.apps.length) {
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    }
    firestore = admin.firestore();
    console.log('✅ Connected to Firebase Firestore for session and OTP persistence.');
  } catch (error) {
    console.error(`⚠️ Failed to initialize Firebase Admin SDK: ${error.message}`);
    console.warn('⚠️ Falling back to in-memory storage for OTPs and sessions.');
  }
} else {
  if (process.env.NODE_ENV === 'production') {
    console.warn('⚠️ FIREBASE_SERVICE_ACCOUNT_JSON is not set in production. Using in-memory store for OTPs and sessions.');
  }
}

const otpId = (email) => hash(email.trim().toLowerCase());
const sessionId = (token) => hash(token);

export const saveOtp = async (email, otpHash, expiresAt) => {
  const id = otpId(email);
  const value = { otpHash, expiresAt, attempts: 0 };
  if (firestore) {
    await firestore.collection('authOtps').doc(id).set(value);
  } else {
    memory.set(`authOtps/${id}`, value);
  }
};

export const deleteOtp = async (email) => {
  const id = otpId(email);
  if (firestore) {
    await firestore.collection('authOtps').doc(id).delete();
  } else {
    memory.delete(`authOtps/${id}`);
  }
};

export const consumeOtp = async (email, submittedOtpHash, now = Date.now()) => {
  const id = otpId(email);
  const key = `authOtps/${id}`;

  if (firestore) {
    const reference = firestore.collection('authOtps').doc(id);
    return firestore.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists) return { success: false, message: 'OTP not found. Please request a new one.' };

      const data = snapshot.data();
      if (now > data.expiresAt || data.attempts >= 5) {
        transaction.delete(reference);
        return {
          success: false,
          message: now > data.expiresAt
            ? 'OTP has expired. Please request a new one.'
            : 'Too many incorrect attempts. Please request a new OTP.',
        };
      }

      if (!safeEqual(data.otpHash, submittedOtpHash)) {
        transaction.update(reference, { attempts: data.attempts + 1 });
        return { success: false, message: 'Invalid OTP. Please try again.' };
      }

      transaction.delete(reference);
      return { success: true, message: 'OTP verified successfully' };
    });
  }

  const data = memory.get(key);
  if (!data) return { success: false, message: 'OTP not found. Please request a new one.' };
  if (now > data.expiresAt) {
    memory.delete(key);
    return { success: false, message: 'OTP has expired. Please request a new one.' };
  }
  if (data.attempts >= 5) {
    memory.delete(key);
    return { success: false, message: 'Too many incorrect attempts. Please request a new OTP.' };
  }
  if (!safeEqual(data.otpHash, submittedOtpHash)) {
    data.attempts += 1;
    return { success: false, message: 'Invalid OTP. Please try again.' };
  }

  memory.delete(key);
  return { success: true, message: 'OTP verified successfully' };
};

export const createSession = async ({ token, email, role, expiresAt }) => {
  const id = sessionId(token);
  const value = { email, role, expiresAt };
  if (firestore) {
    await firestore.collection('authSessions').doc(id).set(value);
  } else {
    memory.set(`authSessions/${id}`, value);
  }
};

export const findSession = async (token, now = Date.now()) => {
  const id = sessionId(token);
  const key = `authSessions/${id}`;
  let session;

  if (firestore) {
    const reference = firestore.collection('authSessions').doc(id);
    const snapshot = await reference.get();
    if (!snapshot.exists) return null;
    session = snapshot.data();
    if (now > session.expiresAt) {
      await reference.delete();
      return null;
    }
  } else {
    session = memory.get(key);
    if (!session) return null;
    if (now > session.expiresAt) {
      memory.delete(key);
      return null;
    }
  }

  return session;
};

export const deleteSession = async (token) => {
  const id = sessionId(token);
  if (firestore) {
    await firestore.collection('authSessions').doc(id).delete();
  } else {
    memory.delete(`authSessions/${id}`);
  }
};

export const saveBirthdayContent = async (phaseId, data) => {
  if (firestore) {
    await firestore.collection('birthdayContent').doc(phaseId).set(data);
    return;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not configured on the server; content could not be persisted to Firestore.');
  }
  memory.set(`birthdayContent/${phaseId}`, data);
};
