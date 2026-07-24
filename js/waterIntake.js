import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

import { db } from "./firebase.js";
import { getMonthRange } from "./dateUtils.js";

function dailyDocRef(uid, dateId) {
  return doc(db, "waterIntake", uid, "daily", dateId);
}

function dailyCollectionRef(uid) {
  return collection(db, "waterIntake", uid, "daily");
}

function normalizeDailyDoc(snapshot, fallbackDate) {
  const data = snapshot.exists() ? snapshot.data() : {};

  return {
    date: data.date || fallbackDate,
    bottles: Number(data.bottles || 0),
    updatedAt: data.updatedAt || null,
  };
}

export async function getDailyIntake(uid, dateId) {
  const snapshot = await getDoc(dailyDocRef(uid, dateId));
  return normalizeDailyDoc(snapshot, dateId);
}

export function watchDailyIntake(uid, dateId, onChange, onError) {
  return onSnapshot(
    dailyDocRef(uid, dateId),
    (snapshot) => onChange(normalizeDailyDoc(snapshot, dateId)),
    onError,
  );
}

export async function changeBottleCount(uid, dateId, delta) {
  const ref = dailyDocRef(uid, dateId);

  if (delta > 0) {
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);

      if (snapshot.exists()) {
        transaction.update(ref, {
          bottles: increment(delta),
          date: dateId,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      transaction.set(ref, {
        date: dateId,
        bottles: delta,
        updatedAt: serverTimestamp(),
      });
    });
    return;
  }

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    const currentBottles = snapshot.exists() ? Number(snapshot.data().bottles || 0) : 0;

    if (currentBottles <= 0) {
      return;
    }

    transaction.update(ref, {
      bottles: increment(-1),
      date: dateId,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function getDayForUsers(users, dateId) {
  const entries = await Promise.all(
    users.map(async (user) => [user.uid, await getDailyIntake(user.uid, dateId)]),
  );

  return Object.fromEntries(entries);
}

export async function getMonthForUsers(users, monthId) {
  const { start, end } = getMonthRange(monthId);
  const result = {};
  const days = new Map();

  await Promise.all(
    users.map(async (user) => {
      const monthQuery = query(
        dailyCollectionRef(user.uid),
        where(documentId(), ">=", start),
        where(documentId(), "<=", end),
        orderBy(documentId()),
      );
      const snapshot = await getDocs(monthQuery);
      let total = 0;

      snapshot.forEach((dailyDoc) => {
        const data = normalizeDailyDoc(dailyDoc, dailyDoc.id);
        total += data.bottles;

        if (!days.has(data.date)) {
          days.set(data.date, {});
        }

        days.get(data.date)[user.uid] = data.bottles;
      });

      result[user.uid] = {
        date: monthId,
        bottles: total,
      };
    }),
  );

  return {
    totals: result,
    breakdown: [...days.entries()]
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([date, values]) => ({ date, values })),
  };
}

export async function getTotalForUsers(users) {
  const entries = await Promise.all(
    users.map(async (user) => {
      const snapshot = await getDocs(dailyCollectionRef(user.uid));
      let total = 0;

      snapshot.forEach((dailyDoc) => {
        total += Number(dailyDoc.data().bottles || 0);
      });

      return [
        user.uid,
        {
          date: "all",
          bottles: total,
        },
      ];
    }),
  );

  return Object.fromEntries(entries);
}
