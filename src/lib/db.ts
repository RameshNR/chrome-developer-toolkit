import { openDB } from 'idb';
const DB_NAME='devtoolkit-db', VERSION=1;
export const dbPromise=openDB(DB_NAME,VERSION,{upgrade(db){
  for(const store of ['projects','environments','profiles','snippets','workflows','changes','snapshots','settings']) if(!db.objectStoreNames.contains(store)) db.createObjectStore(store,{keyPath:'id'});
}});
export async function all<T>(store:string):Promise<T[]>{return (await dbPromise).getAll(store) as Promise<T[]>}
export async function put<T extends {id:string}>(store:string,value:T){return (await dbPromise).put(store,value)}
export async function remove(store:string,id:string){return (await dbPromise).delete(store,id)}
export async function clear(store:string){return (await dbPromise).clear(store)}
/** Every item, creating `first` when the store is empty. One transaction, so two open panels cannot both create it. */
export async function allOrCreate<T extends {id:string}>(store:string,first:T):Promise<T[]>{const tx=(await dbPromise).transaction(store,'readwrite');let items=await tx.store.getAll() as T[];if(!items.length){await tx.store.put(first);items=[first]}await tx.done;return items}
