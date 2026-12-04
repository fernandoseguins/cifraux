// Configuração pública do Firebase (não é segredo: a segurança fica nas regras do Firestore).
import type { FirebaseOptions } from 'firebase/app';

const PROJECT: FirebaseOptions | null = null;

/** Em desenvolvimento, VITE_FIRESTORE_EMULATOR=localhost:8080 usa o emulador local. */
export const EMULATOR: string = import.meta.env.VITE_FIRESTORE_EMULATOR ?? '';

export const FIREBASE_CONFIG: FirebaseOptions | null = EMULATOR ? { projectId: 'demo-cifraux', apiKey: 'demo', appId: 'demo' } : PROJECT;
