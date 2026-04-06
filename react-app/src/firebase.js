import { initializeApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyBOsrSaIeJlmEFpuT4Lgb1sLIxbQ75yyQU',
  authDomain: 'cellmanagement-5df42.firebaseapp.com',
  projectId: 'cellmanagement-5df42',
  storageBucket: 'cellmanagement-5df42.firebasestorage.app',
  messagingSenderId: '564712849062',
  appId: '1:564712849062:web:4412c60d68b323a4663e67',
}

const app = initializeApp(firebaseConfig)

export const db = getFirestore(app)
