import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore, collection, addDoc, query, onSnapshot, orderBy, serverTimestamp, setDoc, doc, getDocs, where, or, and } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Layout Elements
const messagesArea = document.getElementById('messages-area');
const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const logoutBtn = document.getElementById('logout-btn');
const usersListEl = document.getElementById('users-list');
const chatTitle = document.getElementById('chat-title');
const chatStatus = document.getElementById('chat-status');
const chatAvatar = document.getElementById('chat-avatar');

// Mobile Menu
const menuBtn = document.getElementById('menu-btn');
const sidebar = document.getElementById('sidebar');
const overlay = document.getElementById('sidebar-overlay');

let currentUser = null;
let currentChatId = 'general'; // Default room
let messageUnsubscribe = null;

// Auth Check
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'index.html';
        return;
    }
    currentUser = user;

    // Save user to 'users' collection for listing
    await saveUser(user);

    // Init App
    initUsersListener();
    loadChat('general');
});

// Save User Profile to Firestore
async function saveUser(user) {
    const email = user.email;
    const namePart = email.split('@')[0];
    const displayName = namePart.charAt(0).toUpperCase() + namePart.slice(1);

    try {
        await setDoc(doc(db, "users", user.uid), {
            uid: user.uid,
            email: email,
            displayName: displayName,
            lastSeen: serverTimestamp()
        }, { merge: true });
    } catch (e) {
        console.error("Error saving user", e);
    }
}

// Listen for Users
// Listen for Users
function initUsersListener() {
    const q = query(collection(db, "users"));

    onSnapshot(q, (snapshot) => {
        let content = `
            <div class="user-item ${currentChatId === 'general' ? 'active' : ''}" onclick="window.switchChat('general')">
                <div class="avatar" style="background: linear-gradient(135deg, #f59e0b, #d97706)">#</div>
                <div class="user-details">
                    <div class="user-name">General Chat</div>
                    <div class="user-status">Public Room</div>
                </div>
            </div>
            <div style="border-bottom: 1px solid var(--glass-border); margin: 0.5rem 0;"></div>
        `;

        const otherUsers = [];
        snapshot.forEach(doc => {
            const user = doc.data();
            if (user.uid !== currentUser.uid) {
                otherUsers.push(user);
            }
        });

        if (otherUsers.length === 0) {
            content += `<div style="padding: 1rem; color: var(--text-muted); text-align: center; font-size: 0.9rem;">
                No other users yet.<br>Invitation: Open this site in another tab!
            </div>`;
        } else {
            otherUsers.forEach(user => {
                const chatId = getChatId(currentUser.uid, user.uid);
                const isActive = currentChatId === chatId;

                content += `
                <div class="user-item ${isActive ? 'active' : ''}" onclick='window.switchChat("${chatId}", ${JSON.stringify({ displayName: escapeHtml(user.displayName), email: escapeHtml(user.email) })})'>
                    <div class="avatar">${user.displayName.charAt(0)}</div>
                    <div class="user-details">
                        <div class="user-name">${escapeHtml(user.displayName)}</div>
                        <div class="user-status">Click to chat</div>
                    </div>
                </div>`;
            });
        }

        usersListEl.innerHTML = content;
    }, (error) => {
        console.error("Users Listener Error:", error);
        usersListEl.innerHTML = `
            <div class="user-item active" onclick="window.switchChat('general')">
                <div class="avatar">#</div>
                <div class="user-details">
                    <div class="user-name">General Chat</div>
                </div>
            </div>
            <div style="padding: 1rem; color: #ef4444; font-size: 0.85rem; text-align: center;">
                Cannot list users.<br>
                ${error.code === 'permission-denied' ? '<b>Enable Firestore Test Mode</b> in Console.' : error.message}
            </div>
        `;
    });
}

// Switch Chat Room
// Switch Chat Room
window.switchChat = (chatId, user = null) => {
    currentChatId = chatId;

    // Update Header
    if (chatId === 'general') {
        chatTitle.textContent = "General Chat";
        chatStatus.textContent = "Public Room";
        chatAvatar.textContent = "#";
        chatAvatar.style.background = "linear-gradient(135deg, #f59e0b, #d97706)";
    } else if (user) {
        // user might be a plain object now
        chatTitle.textContent = user.displayName;
        chatStatus.textContent = user.email;
        chatAvatar.textContent = user.displayName.charAt(0);
        chatAvatar.style.background = "linear-gradient(135deg, #10b981, #059669)";
    }

    // Force re-render of list to update 'active' class immediately is tricky without calling init again.
    // Instead we just manually toggle classes in DOM for instant feedback
    const items = document.querySelectorAll('.user-item');
    items.forEach(el => {
        // Remove active from all
        el.classList.remove('active');
        // Add active if it matches our click (simple heuristic: if it has the onclick with our chatId)
        if (el.getAttribute('onclick') && el.getAttribute('onclick').includes(chatId)) {
            el.classList.add('active');
        }
    });

    // Close sidebar on mobile
    if (window.innerWidth <= 768) toggleSidebar(false);

    loadChat(chatId);
}

// Load Messages
function loadChat(chatId) {
    if (messageUnsubscribe) messageUnsubscribe();
    messagesArea.innerHTML = '<div style="text-align: center; color: var(--text-muted); padding-top: 2rem;">Loading history...</div>';

    const collectionName = chatId === 'general' ? 'messages' : `chats/${chatId}/messages`;

    // We try to query. Note: Sub-collections might require index in some complex queries, 
    // but basic time ordering usually works fine in test mode.
    const q = query(
        collection(db, collectionName),
        orderBy("createdAt", "asc")
    );

    messageUnsubscribe = onSnapshot(q, (snapshot) => {
        messagesArea.innerHTML = '';
        const messages = [];
        snapshot.forEach(doc => messages.push({ id: doc.id, ...doc.data() }));

        if (messages.length === 0) {
            messagesArea.innerHTML = `<div style="text-align: center; color: var(--text-muted); padding-top: 2rem;">No messages here yet.</div>`;
            return;
        }

        messages.forEach(msg => renderMessage(msg));
        scrollToBottom();
    }, (error) => {
        console.error("Chat Load Error", error);
        messagesArea.innerHTML = `<div style="text-align: center; color: var(--danger); padding-top: 2rem;">Error loading chat.<br>Check Firestore Rules.</div>`;
    });
}

function renderMessage(msg) {
    if (!msg.text) return;
    const isMe = msg.uid === currentUser.uid;

    const div = document.createElement('div');
    div.className = `message ${isMe ? 'sent' : 'received'}`;

    let timeStr = '';
    if (msg.createdAt) {
        const date = msg.createdAt.toDate();
        timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    div.innerHTML = `
        <div class="msg-bubble">
            ${escapeHtml(msg.text)}
        </div>
        <div class="msg-meta">
            ${timeStr}
        </div>
    `;
    messagesArea.appendChild(div);
}

function scrollToBottom() {
    messagesArea.scrollTop = messagesArea.scrollHeight;
}

// Helpers
function getChatId(uid1, uid2) {
    return [uid1, uid2].sort().join('_');
}

function toggleSidebar(show) {
    if (show) {
        sidebar.classList.add('open');
        overlay.classList.remove('hidden');
        setTimeout(() => overlay.style.opacity = '1', 10);
    } else {
        sidebar.classList.remove('open');
        overlay.style.opacity = '0';
        setTimeout(() => overlay.classList.add('hidden'), 300);
    }
}

// Events
chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    if (!text || !currentUser) return;

    messageInput.value = '';

    const collectionName = currentChatId === 'general' ? 'messages' : `chats/${currentChatId}/messages`;

    try {
        await addDoc(collection(db, collectionName), {
            text: text,
            uid: currentUser.uid,
            createdAt: serverTimestamp()
        });
    } catch (e) {
        console.error("Send Error", e);
    }
});

logoutBtn.addEventListener('click', () => {
    signOut(auth).then(() => window.location.reload());
});

menuBtn.addEventListener('click', () => toggleSidebar(true));
overlay.addEventListener('click', () => toggleSidebar(false));

function escapeHtml(text) {
    if (!text) return text;
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
