import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, addDoc, collection, query, where, orderBy, onSnapshot, serverTimestamp, runTransaction, updateDoc, deleteDoc, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

// Firebase-Konfiguration aus Firebase Console > Projekteinstellungen > Deine Apps hier einsetzen.
const firebaseConfig = {
  apiKey: "AIzaSyDn0kz2lelg7bOvjL7uwsbpDx4Y--kDwD4",
  authDomain: "blue-chat2027.firebaseapp.com",
  projectId: "blue-chat2027",
  storageBucket: "blue-chat2027.firebasestorage.app",
  messagingSenderId: "685981047806",
  appId: "1:685981047806:web:687c6dbad3ce132b68feaf",
};
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app), storage = getStorage(app);
const $ = id => document.getElementById(id);
let me=null, activeGroup=null, activeRole=null, stopGroups=null, stopMessages=null, stopRequests=null, groupsCache=[];
const usernameEmail = name => `${name.toLowerCase().replace(/[^a-z0-9._-]/g,"") || "user"}@kuba-chat.invalid`;
const show = (id,on=true)=>$(id).classList.toggle("hidden",!on);
function notice(msg){$("notice").textContent=msg;$("notice").style.display="block";setTimeout(()=>$("notice").style.display="none",3600)}
function safeName(s){return String(s||"").replace(/[<>]/g,"").trim()}
function code12(){const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";let s="";for(let i=0;i<12;i++)s+=chars[Math.floor(Math.random()*chars.length)];return s}
function dateText(ts){return ts?.toDate ? ts.toDate().toLocaleString("de-DE",{dateStyle:"short",timeStyle:"short"}) : "gerade eben"}

$("registerBtn").onclick=async()=>{
  const name=safeName($("username").value), pass=$("password").value;
  if(name.length<2||name.length>24||pass.length<6)return notice("Name: 2–24 Zeichen. Passwort: mindestens 6 Zeichen.");
  const email=usernameEmail(name);
  try{
    const usernameRef=doc(db,"usernames",email);
    await runTransaction(db,async tx=>{const snap=await tx.get(usernameRef);if(snap.exists())throw new Error("Dieser Name ist bereits vergeben.");tx.set(usernameRef,{reserved:true});});
    const cred=await createUserWithEmailAndPassword(auth,email,pass);
    await setDoc(doc(db,"users",cred.user.uid),{name,createdAt:serverTimestamp()});
    await setDoc(usernameRef,{uid:cred.user.uid,name});
    notice("Konto erstellt!");
  }catch(e){notice(e.message||"Registrierung fehlgeschlagen.");}
};
$("loginBtn").onclick=async()=>{
  const name=safeName($("username").value), pass=$("password").value;
  if(!name||pass.length<6)return notice("Bitte Name und Passwort (mindestens 6 Zeichen) eingeben.");
  try{await signInWithEmailAndPassword(auth,usernameEmail(name),pass)}catch(e){notice("Anmeldung fehlgeschlagen. Name oder Passwort prüfen.");}
};
$("logoutBtn").onclick=()=>signOut(auth);

onAuthStateChanged(auth,async user=>{
  me=user;
  show("authView",!user);show("appView",!!user);show("logoutBtn",!!user);
  if(user){const u=await getDoc(doc(db,"users",user.uid));me.name=u.exists()?u.data().name:"Mitglied";listenGroups();}
  else{if(stopGroups)stopGroups();if(stopMessages)stopMessages();if(stopRequests)stopRequests();activeGroup=null;}
});

function listenGroups(){
  if(stopGroups)stopGroups();
  stopGroups=onSnapshot(query(collection(db,"groups"),where("memberIds","array-contains",me.uid)),async snap=>{
    groupsCache=snap.docs.map(d=>({id:d.id,...d.data()}));renderGroups();
    if(activeGroup&&!groupsCache.some(g=>g.id===activeGroup))closeChat();
  },e=>notice(e.message));
}
function renderGroups(){
  $("groupList").innerHTML="";
  groupsCache.forEach(g=>{const b=document.createElement("button");b.className="group-item"+(g.id===activeGroup?" active":"");b.textContent="💬 "+g.name;b.onclick=()=>openGroup(g.id);$("groupList").append(b)});
}
$("createGroupBtn").onclick=async()=>{
  const name=safeName($("newGroupName").value);if(name.length<2)return notice("Gruppenname ist zu kurz.");
  try{
    const group=await addDoc(collection(db,"groups"),{name,ownerId:me.uid,memberIds:[me.uid],createdAt:serverTimestamp()});
    await setDoc(doc(db,"groups",group.id,"members",me.uid),{name:me.name,role:"owner",joinedAt:serverTimestamp()});
    $("newGroupName").value="";openGroup(group.id);notice("Gruppe erstellt.");
  }catch(e){notice(e.message)}
};
$("joinBtn").onclick=async()=>{
  const code=$("inviteInput").value.trim().toUpperCase();if(!/^[A-Z0-9]{12}$/.test(code))return notice("Der Einladungscode muss 12 Zeichen haben.");
  try{
    const inv=await getDoc(doc(db,"invites",code));if(!inv.exists())return notice("Einladungscode nicht gefunden.");
    const gid=inv.data().groupId, blocked=await getDoc(doc(db,"groups",gid,"blocked",me.uid));
    if(blocked.exists())return notice("Du bist für diese Gruppe gesperrt.");
    const member=await getDoc(doc(db,"groups",gid,"members",me.uid));if(member.exists())return notice("Du bist bereits Mitglied.");
    await setDoc(doc(db,"groups",gid,"requests",me.uid),{uid:me.uid,name:me.name,createdAt:serverTimestamp()});
    $("inviteInput").value="";notice("Beitrittsanfrage gesendet. Warte auf die Admins.");
  }catch(e){notice(e.message)}
};
async function openGroup(id){
  activeGroup=id;const g=groupsCache.find(x=>x.id===id);if(!g)return;
  const m=await getDoc(doc(db,"groups",id,"members",me.uid));if(!m.exists())return closeChat();
  activeRole=m.data().role;show("emptyChat",false);show("chatView",true);
  $("chatTitle").textContent=g.name;$("roleLabel").textContent=activeRole==="owner"?"Gruppenbesitzer":activeRole==="admin"?"Administrator":"Mitglied";
  show("adminBtn",activeRole==="owner"||activeRole==="admin");renderGroups();renderAdmin();
  if(stopMessages)stopMessages();
  stopMessages=onSnapshot(query(collection(db,"groups",id,"messages"),orderBy("createdAt","asc")),snap=>{
    $("messages").innerHTML="";snap.forEach(d=>renderMessage(d.data()));$("messages").scrollTop=$("messages").scrollHeight;
  },e=>notice(e.message));
}
function closeChat(){activeGroup=null;if(stopMessages)stopMessages();show("chatView",false);show("emptyChat",true);renderGroups()}
function renderMessage(m){
  const el=document.createElement("div");el.className="message"+(m.uid===me.uid?" mine":"");
  const meta=document.createElement("div");meta.className="meta";meta.textContent=`${m.name||"Mitglied"} · ${dateText(m.createdAt)}`;el.append(meta);
  if(m.text){const p=document.createElement("p");p.textContent=m.text;el.append(p)}
  if(m.url&&m.type==="image"){const img=document.createElement("img");img.src=m.url;img.alt="Geteiltes Foto";el.append(img)}
  if(m.url&&m.type==="audio"){const audio=document.createElement("audio");audio.controls=true;audio.src=m.url;el.append(audio)}
  $("messages").append(el);
}
$("messageForm").onsubmit=async e=>{
  e.preventDefault();const text=$("messageInput").value.trim();if(!text||!activeGroup)return;
  try{await addDoc(collection(db,"groups",activeGroup,"messages"),{uid:me.uid,name:me.name,text,type:"text",createdAt:serverTimestamp()});$("messageInput").value=""}catch(e){notice(e.message)}
};
async function uploadMedia(file,type){
  if(!file||!activeGroup)return;
  const max=type==="image"?8*1024*1024:20*1024*1024;
  if(file.size>max)return notice(type==="image"?"Foto maximal 8 MB.":"Audio maximal 20 MB.");
  try{
    const path=`groups/${activeGroup}/${me.uid}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
    const r=ref(storage,path);await uploadBytes(r,file);const url=await getDownloadURL(r);
    await addDoc(collection(db,"groups",activeGroup,"messages"),{uid:me.uid,name:me.name,type,url,fileName:file.name,createdAt:serverTimestamp()});
    notice(type==="image"?"Foto gesendet.":"Audio gesendet.");
  }catch(e){notice(e.message)}
}
$("photoInput").onchange=e=>{uploadMedia(e.target.files[0],"image");e.target.value=""};
$("audioInput").onchange=e=>{uploadMedia(e.target.files[0],"audio");e.target.value=""};

$("adminBtn").onclick=()=>show("adminPanel",$("adminPanel").classList.contains("hidden"));
async function renderAdmin(){
  const panel=$("adminPanel");panel.innerHTML="";
  if(!(activeRole==="owner"||activeRole==="admin"))return;
  const inviteRow=document.createElement("div");inviteRow.className="admin-row";
  const make=document.createElement("button");make.textContent="＋ Einladungscode erstellen";
  const codeText=document.createElement("span");codeText.className="hint";
  make.onclick=async()=>{
    if(activeRole!=="owner"&&activeRole!=="admin")return;
    const code=code12();await setDoc(doc(db,"invites",code),{groupId:activeGroup,createdBy:me.uid,createdAt:serverTimestamp()});
    codeText.textContent=code;const copy=document.createElement("button");copy.className="secondary";copy.textContent="Kopieren";copy.onclick=()=>navigator.clipboard.writeText(code).then(()=>notice("Code kopiert."));
    inviteRow.append(copy);notice("Einladungscode erstellt.");
  };
  inviteRow.append(make,codeText);panel.append(inviteRow);
  const reqTitle=document.createElement("strong");reqTitle.textContent="Beitrittsanfragen";panel.append(reqTitle);
  const requests=await getDocs(collection(db,"groups",activeGroup,"requests"));
  if(requests.empty){const small=document.createElement("span");small.className="hint";small.textContent="Keine offenen Anfragen.";panel.append(small)}
  requests.forEach(s=>{
    const d=s.data(),row=document.createElement("div");row.className="admin-row";const label=document.createElement("span");label.textContent=d.name;
    const accept=document.createElement("button");accept.textContent="Annehmen";accept.onclick=async()=>{
      const g=await getDoc(doc(db,"groups",activeGroup));const ids=g.data().memberIds||[];
      await setDoc(doc(db,"groups",activeGroup,"members",s.id),{name:d.name,role:"member",joinedAt:serverTimestamp()});
      await updateDoc(doc(db,"groups",activeGroup),{memberIds:[...new Set([...ids,s.id])]});
      await deleteDoc(s.ref);renderAdmin();notice("Mitglied aufgenommen.");
    };
    const decline=document.createElement("button");decline.className="secondary";decline.textContent="Ablehnen";decline.onclick=async()=>{await deleteDoc(s.ref);renderAdmin()};
    row.append(label,accept,decline);panel.append(row);
  });
  const title=document.createElement("strong");title.textContent="Mitglieder verwalten";panel.append(title);
  const members=await getDocs(collection(db,"groups",activeGroup,"members"));
  members.forEach(s=>{
    const d=s.data();if(s.id===me.uid)return;
    const row=document.createElement("div");row.className="admin-row";const label=document.createElement("span");label.textContent=`${d.name} (${d.role})`;row.append(label);
    if(activeRole==="owner"||d.role==="member"){
      const kick=document.createElement("button");kick.className="secondary";kick.textContent="Entfernen";kick.onclick=()=>removeMember(s.id);row.append(kick);
      const block=document.createElement("button");block.className="secondary";block.textContent="Sperren";block.onclick=()=>blockMember(s.id,d.name);row.append(block);
    }
    panel.append(row);
  });
  const blockedTitle=document.createElement("strong");blockedTitle.textContent="Gesperrte Personen";panel.append(blockedTitle);
  const blocked=await getDocs(collection(db,"groups",activeGroup,"blocked"));
  if(blocked.empty){const small=document.createElement("span");small.className="hint";small.textContent="Niemand gesperrt.";panel.append(small)}
  blocked.forEach(s=>{const row=document.createElement("div");row.className="admin-row";const label=document.createElement("span");label.textContent=s.data().name||s.id;const un=document.createElement("button");un.className="secondary";un.textContent="Entsperren";un.onclick=async()=>{await deleteDoc(s.ref);renderAdmin()};row.append(label,un);panel.append(row)});
}
async function removeMember(uid){
  const g=await getDoc(doc(db,"groups",activeGroup));await deleteDoc(doc(db,"groups",activeGroup,"members",uid));
  await updateDoc(doc(db,"groups",activeGroup),{memberIds:(g.data().memberIds||[]).filter(x=>x!==uid)});renderAdmin();notice("Mitglied entfernt.");
}
async function blockMember(uid,name){
  await setDoc(doc(db,"groups",activeGroup,"blocked",uid),{name,blockedBy:me.uid,createdAt:serverTimestamp()});
  await removeMember(uid);notice("Person gesperrt.");
}
