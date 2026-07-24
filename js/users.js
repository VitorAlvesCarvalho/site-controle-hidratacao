import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

import { db } from "./firebase.js";

export async function getUserProfile(uid) {
  const snapshot = await getDoc(doc(db, "users", uid));

  if (!snapshot.exists()) {
    throw new Error("USER_PROFILE_NOT_FOUND");
  }

  return {
    uid: snapshot.id,
    ...snapshot.data(),
  };
}

export async function getCoupleUsers(coupleId) {
  const usersQuery = query(collection(db, "users"), where("coupleId", "==", coupleId));
  const snapshot = await getDocs(usersQuery);

  return snapshot.docs
    .map((userDoc) => ({
      uid: userDoc.id,
      ...userDoc.data(),
    }))
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "pt-BR"));
}
