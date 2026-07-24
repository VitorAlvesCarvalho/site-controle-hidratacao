import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB_uNFOQuW0jJUTO2jTUyQ_8qaIIK2tvSU",
  authDomain: "gerenciamento-agua-bebida.firebaseapp.com",
  projectId: "gerenciamento-agua-bebida",
  storageBucket: "gerenciamento-agua-bebida.firebasestorage.app",
  messagingSenderId: "1065379390952",
  appId: "1:1065379390952:web:1255929fbc176bd91d705d",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
