import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID
};

let app;
let messaging = null;

// getMessaging() em navegador sem suporte (ex.: Safari do iPhone fora da tela de início) gera um
// erro solto a cada visita. Por isso o suporte é conferido antes; sem ele, `messaging` fica nulo.
const messagingReady = (async () => {
    try {
        if (!(await isSupported())) return;
        app = initializeApp(firebaseConfig);
        messaging = getMessaging(app);
    } catch (error) {
        console.warn('Firebase auth/init error. Did you forget to set the env vars?', error);
    }
})();

export { app, messaging, messagingReady, getToken, onMessage };
