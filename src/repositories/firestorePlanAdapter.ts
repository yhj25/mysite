import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    setDoc,
    type Firestore,
} from 'firebase/firestore';
import type {
    PlanCollectionAdapter,
    StudyPlanDocument,
} from './planRepository';

export class FirebasePlanCollectionAdapter implements PlanCollectionAdapter {
    private db: Firestore;

    constructor(db: Firestore) {
        this.db = db;
    }

    private resolveDocRef(docPath: string) {
        const segments = docPath.split('/').filter(Boolean);
        if (segments.length < 2) {
            throw new Error(`잘못된 Firestore 문서 경로: ${docPath}`);
        }
        const [first, ...rest] = segments;
        return doc(this.db, first, ...rest);
    }

    private resolveCollectionRef(collectionPath: string) {
        const segments = collectionPath.split('/').filter(Boolean);
        if (segments.length === 0) {
            throw new Error(`잘못된 Firestore 컬렉션 경로: ${collectionPath}`);
        }
        const [first, ...rest] = segments;
        return collection(this.db, first, ...rest);
    }

    public async listDocs(
        collectionPath: string
    ): Promise<Array<{ id: string; data: Partial<StudyPlanDocument> }>> {
        const colRef = this.resolveCollectionRef(collectionPath);
        const snapshot = await getDocs(colRef);
        return snapshot.docs.map((item) => ({
            id: item.id,
            data: item.data() as Partial<StudyPlanDocument>,
        }));
    }

    public async setDoc(docPath: string, data: StudyPlanDocument): Promise<void> {
        const docRef = this.resolveDocRef(docPath);
        await setDoc(docRef, data);
        console.log('[Firestore setDoc]', docPath, data);
    }

    public async deleteDoc(docPath: string): Promise<void> {
        const docRef = this.resolveDocRef(docPath);
        await deleteDoc(docRef);
    }
}