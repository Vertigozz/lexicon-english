import {validatePackage,mergePackage} from './core.js?v=63';
import {equal} from './sync-state.js?v=3';

export function installSharedDecks(state,rows) {
  // Stage all merges first so a malformed package cannot partially update a batch.
  const decks = new Map(state.decks.map(pkg => [pkg.deck.id,pkg]));
  let changed = false;
  for (const {id,package:pkg} of rows) {
    const error = validatePackage(pkg).errors[0];
    if (error || pkg.deck.id !== id) throw new Error('Колода в каталоге повреждена: '+(error || id));
    const previous = decks.get(id);
    const next = previous ? mergePackage(previous,pkg) : structuredClone(pkg);
    if (!equal(previous,next)) {
      decks.set(id,next);
      changed = true;
    }
  }
  if (changed) state.decks = [...decks.values()];
  return changed;
}

export class SharedDecks {
  constructor(client,owner) {
    this.client = client;
    this.key = 'lexicon-catalog-v1:'+owner;
    this.admin = false;
    this.revisions = new Map();
    this.generation = 0;
    // A revision is useful only together with the local package's sync stamp.
    try { this.installed = new Map(JSON.parse(localStorage.getItem(this.key))); }
    catch { this.installed = new Map(); }
  }

  async packages(ids,blocked) {
    const rows = [];
    for (let i=0;i<ids.length;i+=20) {
      if (blocked?.()) return [];
      const {data,error} = await this.client.from('lexicon_decks')
        .select('id,revision,package').in('id',ids.slice(i,i+20));
      if (error) throw error;
      rows.push(...data);
    }
    return rows;
  }

  async refresh(user,getState,blocked) {
    const generation = ++this.generation;
    const [role,catalog] = await Promise.all([
      this.client.from('lexicon_admins').select('user_id').eq('user_id',user.id).maybeSingle(),
      this.client.from('lexicon_decks').select('id,revision').order('id')
    ]);
    if (blocked() || generation !== this.generation) return;
    if (role.error) this.admin = false;
    if (role.error || catalog.error) throw role.error || catalog.error;
    this.admin = Boolean(role.data);
    const revisions = new Map(catalog.data.map(row => [row.id,row.revision]));
    const state = getState();
    const localIds = new Set(state.decks.map(pkg => pkg.deck.id));
    const ids = [...revisions.keys()].filter(id => {
      const saved = this.installed.get(id);
      return !localIds.has(id) || !saved?.stamp || saved.revision !== revisions.get(id) ||
        saved.stamp !== state.sync?.decks?.[id];
    });
    const rows = await this.packages(ids,blocked);
    if (blocked() || generation !== this.generation) return;
    if (rows.length !== ids.length || rows.some(r => !revisions.has(r.id) || revisions.get(r.id) !== r.revision)) {
      throw new Error('Каталог изменился во время загрузки. Повтори обновление.');
    }
    this.revisions = revisions;
    return rows;
  }

  remember(rows,state) {
    for (const {id,revision} of rows) {
      const stamp = state.sync?.decks?.[id];
      if (stamp) this.installed.set(id,{revision,stamp});
    }
    try { localStorage.setItem(this.key,JSON.stringify([...this.installed])); }
    catch { /* The in-memory index still works without browser storage. */ }
  }

  async publish(pkg,title) {
    if (!this.admin) throw new Error('Загрузка и переименование доступны только администратору.');
    this.generation++;
    const id = pkg.deck.id;
    const revision = this.revisions.get(id) ?? 0;
    const [old] = revision ? await this.packages([id]) : [];
    const conflict = 'Колоду изменили в другом окне. Обнови каталог и повтори.';
    if ((old?.revision ?? 0) !== revision) throw new Error(conflict);
    if (title !== undefined) {
      pkg = structuredClone(old?.package || pkg);
      pkg.deck.title = title;
    }
    const error = validatePackage(pkg).errors[0];
    if (error) throw new Error(error);
    if (!pkg.deck.title.trim() || pkg.deck.title.length>200) throw new Error('Название должно содержать от 1 до 200 символов.');
    const merged = mergePackage(old?.package,pkg);
    const {data,error:failure} = await this.client.rpc('lexicon_publish_deck',{new_package:merged,expected_revision:revision});
    if (failure) throw failure;
    if (!data?.length) throw new Error(conflict);
    this.generation++;
    this.revisions.set(id,data[0].revision);
    return data[0];
  }
}
