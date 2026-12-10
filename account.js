import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const form=document.getElementById("profileForm");
const nameInput=document.getElementById("accountName");
const emailInput=document.getElementById("accountEmail");
const message=document.getElementById("accountMessage");
const saveButton=document.getElementById("saveProfile");
let currentUser=null;

onAuthStateChanged(auth, async user=>{
  if(!user){window.location.replace("auth.html");return;}
  currentUser=user;
  emailInput.value=user.email||"";
  try{
    const ref=doc(db,"users",user.uid);
    const snap=await getDoc(ref);
    nameInput.value=(snap.exists()?snap.data().name:"")||user.displayName||"";
  }catch(error){
    console.error("Could not load account profile:",error);
    message.textContent="Could not load profile details. Please try again.";
    message.classList.add("error");
  }
});

form.addEventListener("submit",async event=>{
  event.preventDefault();
  if(!currentUser)return;
  const name=nameInput.value.trim();
  if(!name){message.textContent="Please enter your name.";return;}
  saveButton.disabled=true;
  message.classList.remove("error");
  message.textContent="Saving your profile…";
  try{
    await setDoc(doc(db,"users",currentUser.uid),{
      uid:currentUser.uid,name,email:currentUser.email||"",role:"customer",updatedAt:serverTimestamp()
    },{merge:true});
    message.textContent="Profile updated successfully.";
  }catch(error){
    console.error("Profile update failed:",error);
    message.textContent="Could not save changes: "+(error.code||error.message);
    message.classList.add("error");
  }finally{saveButton.disabled=false;}
});

document.getElementById("signOutButton").addEventListener("click",async()=>{
  try{await signOut(auth);window.location.replace("index.html");}
  catch(error){message.textContent="Sign out failed: "+error.message;message.classList.add("error");}
});
