
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updatePassword,
  updateEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  runTransaction,
  updateDoc,
  deleteDoc,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

// Firebase-Konfiguration
const firebaseConfig = {
  apiKey: "AIzaSyDn0kz2lelg7bOvjL7uwsbpDx4Y--kDwD4",
  authDomain: "blue-chat2027.firebaseapp.com",
  projectId: "blue-chat2027",
  storageBucket: "blue-chat2027.firebasestorage.app",
  messagingSenderId: "685981047806",
  appId: "1:685981047806:web:687c6dbad3ce132b68feaf",
  measurementId: "G-LJVJWF4QR2"
};

// Firebase starten
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

const $ = id => document.getElementById(id);

let me = null;
let activeGroup = null;
let activeRole = null;
let stopGroups = null;
let stopMessages = null;
let stopRequests = null;
let groupsCache = [];

const usernameKey = name =>
  name.toLowerCase().trim().replace(/[^a-z0-9._-]/g, "");

const show = (id, on = true) =>
  $(id).classList.toggle("hidden", !on);

function notice(msg) {
  $("notice").textContent = msg;
  $("notice").style.display = "block";
  setTimeout(() => {
    $("notice").style.display = "none";
  }, 3600);
}

function safeName(s) {
  return String(s || "").replace(/[<>]/g, "").trim();
}

function code12() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 12; i++) {
    s += chars[Math.floor(Math.random() * chars.length)];
  }
  return s;
}

function dateText(ts) {
  return ts?.toDate
    ? ts.toDate().toLocaleString("de-DE", {
        dateStyle: "short",
        timeStyle: "short"
      })
    : "gerade eben";
}

// REGISTRIERUNG
$("registerBtn").onclick = async () => {
  const email = $("email").value.trim();
  const pass = $("password").value;

  if (!email || pass.length < 6) {
    return notice(
      "Bitte eine gültige E-Mail und ein Passwort mit mindestens 6 Zeichen eingeben."
    );
  }

  try {
    const cred = await createUserWithEmailAndPassword(
      auth,
      email,
      pass
    );

    await setDoc(doc(db, "users", cred.user.uid), {
      name: "Mitglied",
      email,
      photoURL: "",
      createdAt: serverTimestamp()
    });

    notice("Konto erstellt! Lege jetzt deinen Benutzernamen fest.");

    setTimeout(() => show("settingsPanel", true), 500);

  } catch (e) {
    notice(
      e.code === "auth/email-already-in-use"
        ? "Diese E-Mail-Adresse ist bereits registriert."
        : e.message || "Registrierung fehlgeschlagen."
    );
  }
};

// ANMELDUNG
$("loginBtn").onclick = async () => {
  const email = $("email").value.trim();
  const pass = $("password").value;

  if (!email || !pass) {
    return notice("Bitte E-Mail-Adresse und Passwort eingeben.");
  }

  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (e) {
    notice("Anmeldung fehlgeschlagen. E-Mail oder Passwort prüfen.");
  }
};

// ABMELDUNG
$("logoutBtn").onclick = () => signOut(auth);

// EINSTELLUNGEN ÖFFNEN
$("settingsBtn").onclick = () => {
  show(
    "settingsPanel",
    $("settingsPanel").classList.contains("hidden")
  );
};

// BENUTZERNAME ÄNDERN
$("saveProfileBtn").onclick = async () => {
  const name = safeName($("newUsername").value);
  const key = usernameKey(name);

  if (name.length < 2 || name.length > 24 || !key) {
    return notice("Benutzername muss 2–24 Zeichen lang sein.");
  }

  try {
    const userRef = doc(db, "users", me.uid);
    const oldKey = usernameKey(me.name || "");

    await runTransaction(db, async tx => {
      const newRef = doc(db, "usernames", key);
      const snap = await tx.get(newRef);

      if (snap.exists() && snap.data().uid !== me.uid) {
        throw new Error("Dieser Benutzername ist bereits vergeben.");
      }

      tx.set(newRef, {
        uid: me.uid,
        name
      });

      if (oldKey && oldKey !== key) {
        tx.delete(doc(db, "usernames", oldKey));
      }

      tx.update(userRef, { name });
    });

    me.name = name;
    await updateGroupMemberNames(name);

    notice("Benutzername gespeichert.");

  } catch (e) {
    notice(e.message || "Benutzername konnte nicht gespeichert werden.");
  }
};

// BENUTZERNAME IN GRUPPEN AKTUALISIEREN
async function updateGroupMemberNames(name) {
  for (const g of groupsCache) {
    const memberRef = doc(
      db,
      "groups",
      g.id,
      "members",
      me.uid
    );

    try {
      await updateDoc(memberRef, { name });
    } catch (_) {}
  }
}

// PASSWORT ÄNDERN
$("savePasswordBtn").onclick = async () => {
  const pass = $("newPassword").value;

  if (pass.length < 6) {
    return notice("Das neue Passwort muss mindestens 6 Zeichen haben.");
  }

  try {
    await updatePassword(auth.currentUser, pass);

    $("newPassword").value = "";
    notice("Passwort geändert.");

  } catch (e) {
    notice(
      e.code === "auth/requires-recent-login"
        ? "Bitte abmelden und erneut anmelden, bevor du dein Passwort änderst."
        : e.message
    );
  }
};

// E-MAIL ÄNDERN
$("saveEmailBtn").onclick = async () => {
  const email = $("newEmail").value.trim();

  if (!email) {
    return notice("Bitte eine neue E-Mail-Adresse eingeben.");
  }

  try {
    await updateEmail(auth.currentUser, email);

    await updateDoc(doc(db, "users", me.uid), {
      email
    });

    notice("E-Mail-Adresse geändert.");

  } catch (e) {
    notice(
      e.code === "auth/requires-recent-login"
        ? "Bitte erneut anmelden, bevor du deine E-Mail änderst."
        : e.message
    );
  }
};

// PROFILBILD HOCHLADEN
$("avatarInput").onchange = async e => {
  const file = e.target.files[0];
  e.target.value = "";

  if (!file) return;

  if (
    !file.type.startsWith("image/") ||
    file.size > 5 * 1024 * 1024
  ) {
    return notice("Bitte ein Bild bis maximal 5 MB auswählen.");
  }

  try {
    const r = ref(storage, `profile/${me.uid}/avatar`);

    await uploadBytes(r, file, {
      contentType: file.type
    });

    const url = await getDownloadURL(r);

    await updateDoc(doc(db, "users", me.uid), {
      photoURL: url
    });

    me.photoURL = url;

    renderCurrentProfile();
    notice("Profilbild aktualisiert.");

  } catch (err) {
    notice(err.message || "Profilbild konnte nicht hochgeladen werden.");
  }
};

// PROFIL ANZEIGEN
function renderCurrentProfile() {
  $("profileName").textContent = me?.name || "Mitglied";
  $("profileEmail").textContent = auth.currentUser?.email || "";

  $("profileAvatar").src = me?.photoURL || "";

  $("profileAvatar").classList.toggle(
    "hidden",
    !me?.photoURL
  );

  $("avatarPlaceholder").classList.toggle(
    "hidden",
    !!me?.photoURL
  );

  $("newUsername").value = me?.name || "";
  $("newEmail").value = auth.currentUser?.email || "";
}

// LOGIN-STATUS ÜBERWACHEN
onAuthStateChanged(auth, async user => {
  me = user;

  show("authView", !user);
  show("appView", !!user);
  show("logoutBtn", !!user);
  show("settingsBtn", !!user);

  if (user) {
    const u = await getDoc(doc(db, "users", user.uid));
    const data = u.exists() ? u.data() : {};

    me.name = data.name || "Mitglied";
    me.photoURL = data.photoURL || "";

    listenGroups();
    renderCurrentProfile();

  } else {
    if (stopGroups) stopGroups();
    if (stopMessages) stopMessages();
    if (stopRequests) stopRequests();

    activeGroup = null;
    show("settingsPanel", false);
  }
});

// GRUPPEN LADEN
function listenGroups() {
  if (stopGroups) stopGroups();

  stopGroups = onSnapshot(
    query(
      collection(db, "groups"),
      where("memberIds", "array-contains", me.uid)
    ),
    async snap => {
      groupsCache = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));

      renderGroups();

      if (
        activeGroup &&
        !groupsCache.some(g => g.id === activeGroup)
      ) {
        closeChat();
      }
    },
    e => notice(e.message)
  );
}

// GRUPPEN ANZEIGEN
function renderGroups() {
  $("groupList").innerHTML = "";

  groupsCache.forEach(g => {
    const b = document.createElement("button");

    b.className =
      "group-item" +
      (g.id === activeGroup ? " active" : "");

    b.textContent = "💬 " + g.name;
    b.onclick = () => openGroup(g.id);

    $("groupList").append(b);
  });
}

// GRUPPE ERSTELLEN
$("createGroupBtn").onclick = async () => {
  const name = safeName($("newGroupName").value);

  if (name.length < 2) {
    return notice("Gruppenname ist zu kurz.");
  }

  try {
    const group = await addDoc(
      collection(db, "groups"),
      {
        name,
        ownerId: me.uid,
        memberIds: [me.uid],
        createdAt: serverTimestamp()
      }
    );

    await setDoc(
      doc(db, "groups", group.id, "members", me.uid),
      {
        name: me.name,
        role: "owner",
        joinedAt: serverTimestamp()
      }
    );

    $("newGroupName").value = "";

    openGroup(group.id);
    notice("Gruppe erstellt.");

  } catch (e) {
    notice(e.message);
  }
};

// GRUPPE BEITRETEN
$("joinBtn").onclick = async () => {
  const code = $("inviteInput").value.trim().toUpperCase();

  if (!/^[A-Z0-9]{12}$/.test(code)) {
    return notice("Der Einladungscode muss 12 Zeichen haben.");
  }

  try {
    const inv = await getDoc(doc(db, "invites", code));

    if (!inv.exists()) {
      return notice("Einladungscode nicht gefunden.");
    }

    const gid = inv.data().groupId;

    const blocked = await getDoc(
      doc(db, "groups", gid, "blocked", me.uid)
    );

    if (blocked.exists()) {
      return notice("Du bist für diese Gruppe gesperrt.");
    }

    const member = await getDoc(
      doc(db, "groups", gid, "members", me.uid)
    );

    if (member.exists()) {
      return notice("Du bist bereits Mitglied.");
    }

    await setDoc(
      doc(db, "groups", gid, "requests", me.uid),
      {
        uid: me.uid,
        name: me.name,
        createdAt: serverTimestamp()
      }
    );

    $("inviteInput").value = "";

    notice("Beitrittsanfrage gesendet. Warte auf die Admins.");

  } catch (e) {
    notice(e.message);
  }
};

// GRUPPE ÖFFNEN
async function openGroup(id) {
  activeGroup = id;

  const g = groupsCache.find(x => x.id === id);
  if (!g) return;

  const m = await getDoc(
    doc(db, "groups", id, "members", me.uid)
  );

  if (!m.exists()) return closeChat();

  activeRole = m.data().role;

  show("emptyChat", false);
  show("chatView", true);

  $("chatTitle").textContent = g.name;

  $("roleLabel").textContent =
    activeRole === "owner"
      ? "Gruppenbesitzer"
      : activeRole === "admin"
        ? "Administrator"
        : "Mitglied";

  show(
    "adminBtn",
    activeRole === "owner" || activeRole === "admin"
  );

  renderGroups();
  renderAdmin();

  if (stopMessages) stopMessages();

  stopMessages = onSnapshot(
    query(
      collection(db, "groups", id, "messages"),
      orderBy("createdAt", "asc")
    ),
    snap => {
      $("messages").innerHTML = "";

      snap.forEach(d => renderMessage(d.data()));

      $("messages").scrollTop =
        $("messages").scrollHeight;
    },
    e => notice(e.message)
  );
}

// CHAT SCHLIESSEN
function closeChat() {
  activeGroup = null;

  if (stopMessages) stopMessages();

  show("chatView", false);
  show("emptyChat", true);

  renderGroups();
}

// NACHRICHT ANZEIGEN
function renderMessage(m) {
  const el = document.createElement("div");

  el.className =
    "message" + (m.uid === me.uid ? " mine" : "");

  const meta = document.createElement("div");
  meta.className = "meta";

  if (m.photoURL) {
    const avatar = document.createElement("img");

    avatar.className = "message-avatar";
    avatar.src = m.photoURL;
    avatar.alt = "";

    meta.append(avatar);
  }

  const who = document.createElement("span");

  who.textContent =
    `${m.name || "Mitglied"} · ${dateText(m.createdAt)}`;

  meta.append(who);
  el.append(meta);

  if (m.text) {
    const p = document.createElement("p");
    p.textContent = m.text;
    el.append(p);
  }

  if (m.url && m.type === "image") {
    const img = document.createElement("img");

    img.src = m.url;
    img.alt = "Geteiltes Foto";

    el.append(img);
  }

  if (m.url && m.type === "audio") {
    const audio = document.createElement("audio");

    audio.controls = true;
    audio.src = m.url;

    el.append(audio);
  }

  $("messages").append(el);
}

// TEXTNACHRICHT SENDEN
$("messageForm").onsubmit = async e => {
  e.preventDefault();

  const text = $("messageInput").value.trim();

  if (!text || !activeGroup) return;

  try {
    await addDoc(
      collection(db, "groups", activeGroup, "messages"),
      {
        uid: me.uid,
        name: me.name,
        photoURL: me.photoURL || "",
        text,
        type: "text",
        createdAt: serverTimestamp()
      }
    );

    $("messageInput").value = "";

  } catch (e) {
    notice(e.message);
  }
};

// FOTO UND AUDIO HOCHLADEN
async function uploadMedia(file, type) {
  if (!file || !activeGroup) return;

  const max =
    type === "image"
      ? 8 * 1024 * 1024
      : 20 * 1024 * 1024;

  if (file.size > max) {
    return notice(
      type === "image"
        ? "Foto maximal 8 MB."
        : "Audio maximal 20 MB."
    );
  }

  try {
    const path =
      `groups/${activeGroup}/${me.uid}/${Date.now()}_` +
      file.name.replace(/[^a-zA-Z0-9._-]/g, "_");

    const r = ref(storage, path);

    await uploadBytes(r, file);

    const url = await getDownloadURL(r);

    await addDoc(
      collection(db, "groups", activeGroup, "messages"),
      {
        uid: me.uid,
        name: me.name,
        photoURL: me.photoURL || "",
        type,
        url,
        fileName: file.name,
        createdAt: serverTimestamp()
      }
    );

    notice(
      type === "image"
        ? "Foto gesendet."
        : "Audio gesendet."
    );

  } catch (e) {
    notice(e.message);
  }
}

$("photoInput").onchange = e => {
  uploadMedia(e.target.files[0], "image");
  e.target.value = "";
};

$("audioInput").onchange = e => {
  uploadMedia(e.target.files[0], "audio");
  e.target.value = "";
};

// ADMIN-BEREICH ÖFFNEN
$("adminBtn").onclick = () => {
  show(
    "adminPanel",
    $("adminPanel").classList.contains("hidden")
  );
};

// ADMIN-BEREICH ANZEIGEN
async function renderAdmin() {
  const panel = $("adminPanel");
  panel.innerHTML = "";

  if (!(activeRole === "owner" || activeRole === "admin")) {
    return;
  }

  const inviteRow = document.createElement("div");
  inviteRow.className = "admin-row";

  const make = document.createElement("button");
  make.textContent = "＋ Einladungscode erstellen";

  const codeText = document.createElement("span");
  codeText.className = "hint";

  make.onclick = async () => {
    if (activeRole !== "owner" && activeRole !== "admin") {
      return;
    }

    const code = code12();

    await setDoc(doc(db, "invites", code), {
      groupId: activeGroup,
      createdBy: me.uid,
      createdAt: serverTimestamp()
    });

    codeText.textContent = code;

    const copy = document.createElement("button");
    copy.className = "secondary";
    copy.textContent = "Kopieren";

    copy.onclick = () => {
      navigator.clipboard.writeText(code)
        .then(() => notice("Code kopiert."));
    };

    inviteRow.append(copy);
    notice("Einladungscode erstellt.");
  };

  inviteRow.append(make, codeText);
  panel.append(inviteRow);

  const reqTitle = document.createElement("strong");
  reqTitle.textContent = "Beitrittsanfragen";
  panel.append(reqTitle);

  const requests = await getDocs(
    collection(db, "groups", activeGroup, "requests")
  );

  if (requests.empty) {
    const small = document.createElement("span");
    small.className = "hint";
    small.textContent = "Keine offenen Anfragen.";
    panel.append(small);
  }

  requests.forEach(s => {
    const d = s.data();

    const row = document.createElement("div");
    row.className = "admin-row";

    const label = document.createElement("span");
    label.textContent = d.name;

    const accept = document.createElement("button");
    accept.textContent = "Annehmen";

    accept.onclick = async () => {
      const g = await getDoc(
        doc(db, "groups", activeGroup)
      );

      const ids = g.data().memberIds || [];

      await setDoc(
        doc(db, "groups", activeGroup, "members", s.id),
        {
          name: d.name,
          role: "member",
          joinedAt: serverTimestamp()
        }
      );

      await updateDoc(
        doc(db, "groups", activeGroup),
        {
          memberIds: [...new Set([...ids, s.id])]
        }
      );

      await deleteDoc(s.ref);

      renderAdmin();
      notice("Mitglied aufgenommen.");
    };

    const decline = document.createElement("button");
    decline.className = "secondary";
    decline.textContent = "Ablehnen";

    decline.onclick = async () => {
      await deleteDoc(s.ref);
      renderAdmin();
    };

    row.append(label, accept, decline);
    panel.append(row);
  });

  const title = document.createElement("strong");
  title.textContent = "Mitglieder verwalten";
  panel.append(title);

  const members = await getDocs(
    collection(db, "groups", activeGroup, "members")
  );

  members.forEach(s => {
    const d = s.data();

    if (s.id === me.uid) return;

    const row = document.createElement("div");
    row.className = "admin-row";

    const label = document.createElement("span");
    label.textContent = `${d.name} (${d.role})`;

    row.append(label);

    if (activeRole === "owner" || d.role === "member") {
      const kick = document.createElement("button");

      kick.className = "secondary";
      kick.textContent = "Entfernen";
      kick.onclick = () => removeMember(s.id);

      row.append(kick);

      const block = document.createElement("button");

      block.className = "secondary";
      block.textContent = "Sperren";
      block.onclick = () => blockMember(s.id, d.name);

      row.append(block);
    }

    panel.append(row);
  });

  const blockedTitle = document.createElement("strong");
  blockedTitle.textContent = "Gesperrte Personen";
  panel.append(blockedTitle);

  const blocked = await getDocs(
    collection(db, "groups", activeGroup, "blocked")
  );

  if (blocked.empty) {
    const small = document.createElement("span");

    small.className = "hint";
    small.textContent = "Niemand gesperrt.";

    panel.append(small);
  }

  blocked.forEach(s => {
    const row = document.createElement("div");
    row.className = "admin-row";

    const label = document.createElement("span");
    label.textContent = s.data().name || s.id;

    const un = document.createElement("button");

    un.className = "secondary";
    un.textContent = "Entsperren";

    un.onclick = async () => {
      await deleteDoc(s.ref);
      renderAdmin();
    };

    row.append(label, un);
    panel.append(row);
  });
}

// MITGLIED ENTFERNEN
async function removeMember(uid) {
  const g = await getDoc(
    doc(db, "groups", activeGroup)
  );

  await deleteDoc(
    doc(db, "groups", activeGroup, "members", uid)
  );

  await updateDoc(
    doc(db, "groups", activeGroup),
    {
      memberIds: (g.data().memberIds || []).filter(
        x => x !== uid
      )
    }
  );

  renderAdmin();
  notice("Mitglied entfernt.");
}

// MITGLIED SPERREN
async function blockMember(uid, name) {
  await setDoc(
    doc(db, "groups", activeGroup, "blocked", uid),
    {
      name,
      blockedBy: me.uid,
      createdAt: serverTimestamp()
    }
  );

  await removeMember(uid);
  notice("Person gesperrt.");
}
