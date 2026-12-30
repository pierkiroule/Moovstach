// Snapshots contain only scene/selection metadata, not image pixels. Asset
// lifetimes are managed independently by the editor's reachability pass.
export class EditHistory {
  #past=[];#future=[];#limit;
  constructor(limit=16){this.#limit=limit;}
  get canUndo(){return this.#past.length>0;}
  get canRedo(){return this.#future.length>0;}
  commit(before){this.#past.push(before);if(this.#past.length>this.#limit)this.#past.shift();this.#future.length=0;}
  undo(current){if(!this.canUndo)return null;this.#future.push(current);return this.#past.pop();}
  redo(current){if(!this.canRedo)return null;this.#past.push(current);return this.#future.pop();}
  states(){return [...this.#past,...this.#future];}
  clear(){this.#past.length=0;this.#future.length=0;}
}
