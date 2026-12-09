// Configuração pública do Firebase (não é segredo: a segurança fica nas regras do Firestore).
import type { FirebaseOptions } from 'firebase/app';

const PROJECT: FirebaseOptions | null = {
  apiKey: 'AIzaSyC1V6Gbrnebo8uivZDQoBuZGlb8xcM5fak',
  authDomain: 'cifraux-app.firebaseapp.com',
  projectId: 'cifraux-app',
  storageBucket: 'cifraux-app.firebasestorage.app',
  messagingSenderId: '431024900095',
  appId: '1:431024900095:web:873c2a370993bde9d189ca',
};

/** Em desenvolvimento, VITE_FIRESTORE_EMULATOR=localhost:8080 usa o emulador local. */
export const EMULATOR: string = import.meta.env.VITE_FIRESTORE_EMULATOR ?? '';

export const FIREBASE_CONFIG: FirebaseOptions | null = EMULATOR ? { projectId: 'demo-cifraux', apiKey: 'demo', appId: 'demo' } : PROJECT;
