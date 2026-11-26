import { db } from '@/utils/firebase';
import { Deck } from '@/utils/storage';
import { collection, getDocs, doc, setDoc } from 'firebase/firestore';

// Tworzy czytelne i unikalne ID dokumentu Firestore (slug tytułu bez znaków diakrytycznych + losowy sufiks).
function generateCustomDocId(title: string): string {
  const cleanSlug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);

  const randomSuffix = Math.random().toString(36).substring(2, 7);

  return `${cleanSlug || 'set'}_${randomSuffix}`;
}

export async function createSetInDB(newDeck: Omit<Deck, 'id'>): Promise<string> {
  const customId = generateCustomDocId(newDeck.title);
  const docRef = doc(db, 'flashcard sets', customId);

  await setDoc(docRef, {
    ...newDeck,
    createdAt: new Date().toISOString(),
  });

  return customId;
}

export async function getSetsFromDB(): Promise<Deck[]> {
  const querySnapshot = await getDocs(collection(db, 'flashcard sets'));

  return querySnapshot.docs.map((docSnap) => {
    const data = docSnap.data();

    return {
      id: docSnap.id,
      title: data.title ?? '',
      description: data.description ?? '',
      category: data.category ?? 'Ogólne',
      cards: Array.isArray(data.cards) ? data.cards : [],
    };
  });
}