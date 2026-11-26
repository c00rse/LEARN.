import { getApp, getApps, initializeApp } from "firebase/app";
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCoAnGTfnyNX11IqlJoE5bs7CVKWi-K5Kc",
  authDomain: "repeat-it-f7c91.firebaseapp.com",
  projectId: "repeat-it-f7c91",
  storageBucket: "repeat-it-f7c91.firebasestorage.app",
  messagingSenderId: "26399407921",
  appId: "1:26399407921:web:bf0d1aa3a5e16991753a10"
};

// Reużywamy istniejącą instancję aplikacji, aby uniknąć błędu ponownej inicjalizacji podczas Fast Refresh.
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);