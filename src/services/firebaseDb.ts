import { initializeApp, getApps, getApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';

export const FIREBASE_DB_URL =
  'https://myschool-bbfb7-default-rtdb.europe-west1.firebasedatabase.app/';

const firebaseConfig = {
  databaseURL: FIREBASE_DB_URL,
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const rtdb = getDatabase(app);
