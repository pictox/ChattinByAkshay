import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// DOM Elements
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const toast = document.getElementById('toast');

// Utils
function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

// Check Auth
onAuthStateChanged(auth, (user) => {
    if (user) {
        window.location.href = 'chat.html';
    }
});

// Login
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        const btn = loginForm.querySelector('button');

        try {
            btn.textContent = 'Signing in...';
            btn.disabled = true;
            await signInWithEmailAndPassword(auth, email, password);
        } catch (error) {
            showToast(error.message);
            btn.textContent = 'Enter Chat';
            btn.disabled = false;
        }
    });
}

// Register
if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;
        const btn = registerForm.querySelector('button');

        try {
            btn.textContent = 'Creating account...';
            btn.disabled = true;
            await createUserWithEmailAndPassword(auth, email, password);
        } catch (error) {
            showToast(error.message);
            btn.textContent = 'Get Started';
            btn.disabled = false;
        }
    });
}
