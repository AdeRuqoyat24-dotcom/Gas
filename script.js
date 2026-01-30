import { auth, db, storage } from "./firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, setDoc, collection, addDoc, getDocs, updateDoc, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";

// Log activity
async function logActivity(user, action) {
    await addDoc(collection(db, "activityLogs"), { user, action, time: serverTimestamp() });
}

// Generate GASF ID
function generateUserID(year, count) {
    const half = (new Date().getMonth() < 6) ? "A" : "B";
    const padded = String(count).padStart(3, "0");
    return `GASF${year.slice(-2)}-${padded}-${half}`;
}

// Register
window.register = async function(){
    const userCred = await createUserWithEmailAndPassword(auth, email.value, password.value);
    const uid = userCred.user.uid;

    const passRef = ref(storage, `passports/${uid}`);
    await uploadBytes(passRef, passport.files[0]);
    const passportURL = await getDownloadURL(passRef);

    await setDoc(doc(db, "users", uid), {
        fullName: fullName.value,
        joinAs: joinAs.value,
        gender: gender.value,
        nationality: nationality.value,
        stateOfOrigin: stateOfOrigin.value,
        dateOfBirth: dob.value,
        contactNumber: contact.value,
        whatsappNumber: whatsapp.value,
        email: email.value,
        passportURL,
        yearJoined: yearJoined.value,
        employmentStatus: employment.value,
        role: "user",
        status: "pending",
        createdAt: serverTimestamp()
    });

    await logActivity(fullName.value, "Registered (Pending Approval)");
    alert("Registration successful, awaiting admin approval.");
};

// Login
window.login = async function(){
    let q = query(collection(db,"users"), where("email","==",loginID.value));
    let snap = await getDocs(q);
    let emailToLogin = loginID.value;

    if(snap.empty){
        q = query(collection(db,"users"), where("gasfID","==",loginID.value));
        snap = await getDocs(q);
        if(snap.empty){ alert("User not found"); return; }
        emailToLogin = snap.docs[0].data().email;
        if(snap.docs[0].data().status!=="approved"){ alert("Not approved"); return; }
    }

    await signInWithEmailAndPassword(auth, emailToLogin, loginPass.value);
    window.location = snap.docs[0].data().role === "admin" ? "admin.html" : "dashboard.html";
};

// Logout
window.logout = function(){ auth.signOut(); localStorage.clear(); window.location="index.html"; };

// Admin Approval
export async function loadPendingApprovals(){
    const snap = await getDocs(collection(db,"users"));
    const pendingUsers = document.getElementById("pendingUsers");
    pendingUsers.innerHTML = "";
    snap.forEach(d=>{
        if(d.data().status==="pending"){
            pendingUsers.innerHTML+=`
                <li>${d.data().fullName} (${d.data().joinAs})
                <button onclick="approve('${d.id}')">Approve</button>
                <button onclick="reject('${d.id}')">Reject</button></li>`;
        }
    });
}

window.approve = async function(uid){
    const userRef = doc(db,"users",uid);
    const year = (await userRef.get()).data().yearJoined;
    const yearCountSnap = await getDocs(query(collection(db,"users"), where("yearJoined","==",year)));
    const idNum = yearCountSnap.size + 1;
    const gasfID = generateUserID(year,idNum);

    await updateDoc(userRef,{status:"approved",gasfID});
    await logActivity((await userRef.get()).data().fullName,"Approved and Assigned ID: "+gasfID);
    alert("User Approved with ID: "+gasfID);
};

window.reject = async function(uid){
    const userRef = doc(db,"users",uid);
    await updateDoc(userRef,{status:"rejected"});
    await logActivity((await userRef.get()).data().fullName,"Rejected");
    alert("User Rejected");
};