import {cloudConfig} from './cloud-config.js';
import {mergeStates,packState,unpackState,sameState,snapshotState} from './sync-state.js?v=3';
import {validateBackup} from './core.js?v=63';

export const configured=Boolean(cloudConfig.url&&cloudConfig.publishableKey);
const CLOUD_TIMEOUT=12000;

function withDeadline(promise){
  let timer;
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Cloud startup timed out')),CLOUD_TIMEOUT);});
  return Promise.race([promise,timeout]).finally(()=>clearTimeout(timer));
}

async function cloudFetch(input,options){
  if(options?.signal)return fetch(input,options);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),CLOUD_TIMEOUT);
  try{return await fetch(input,{...options,signal:controller.signal});}
  finally{clearTimeout(timer);}
}

export class CloudSync {
  constructor({catalog,read,write,changed,status,account,recovery}) {
    Object.assign(this,{catalog,read,write,changed,status,account,recovery});
    this.user=null;this.generation=0;this.changeVersion=0;this.dirty=false;this.lastSyncedUser=null;
  }
  async start(){
    if(!configured){this.status('unconfigured');return;}
    const urlParams = new URLSearchParams(location.hash.slice(1));
    const recoveryToken = urlParams.get('type') === 'recovery' ? urlParams.get('access_token') : null;
    let lastRecoveryToken;
    const notifyRecovery = session => {
      if (!session?.user || !session.access_token || session.access_token === lastRecoveryToken) return;
      lastRecoveryToken = session.access_token;
      this.recovery?.(session.user);
    };
    const {createClient}=await withDeadline(import('./vendor/supabase.js?v=34'));
    this.client=createClient(cloudConfig.url,cloudConfig.publishableKey,{
      auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'lexicon-cloud-auth-v1'},
      global:{fetch:cloudFetch}
    });
    let initialized=false;
    const {data:{subscription}}=this.client.auth.onAuthStateChange((event,session)=>{
      if(event==='PASSWORD_RECOVERY')notifyRecovery(session);
      if(!initialized)return;
      setTimeout(async()=>{try{await this.setUser(session?.user||null);}catch(e){this.status('error',null,e.message);}},0);
    });
    try{
      const {data,error}=await withDeadline(this.client.auth.getSession());if(error)throw error;
      if(recoveryToken && recoveryToken === data.session?.access_token)notifyRecovery(data.session);
      initialized=true;
      await this.setUser(data.session?.user||null);
    }catch(error){
      subscription.unsubscribe();
      throw error;
    }
    this.interval=setInterval(()=>{if(!document.hidden)this.sync();},15000);
  }
  async setUser(user){
    if((this.user?.id||null)===(user?.id||null)&&this.started)return this.accountTransition;
    this.started=true;this.generation++;this.user=user;this.dirty=false;this.lastSyncedUser=null;this.checkpoint=null;clearTimeout(this.timer);this.timer=null;
    const generation=this.generation;
    this.accountTransition=(async()=>{
      await this.account(user);
      if(generation!==this.generation)return;
      if(user)this.sync();else this.status('guest');
    })();
    return this.accountTransition;
  }
  async login(email,password){const {data,error}=await this.client.auth.signInWithPassword({email,password});if(error)throw error;await this.setUser(data.user);}
  async signup(email,password){
    const {data,error}=await this.client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
    if(error)throw error;if(data.session)await this.setUser(data.user);return Boolean(data.session);
  }
  async resendSignup(email){
    const {error}=await this.client.auth.resend({type:'signup',email,options:{emailRedirectTo:location.origin+location.pathname}});
    if(error)throw error;
  }
  async resetPassword(email){const {error}=await this.client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname+'?reset-password=1'});if(error)throw error;}
  async updatePassword(password){const {error}=await this.client.auth.updateUser({password});if(error)throw error;}
  async logout(){await this.sync(true);const {error}=await this.client.auth.signOut({scope:'local'});if(error)throw error;await this.setUser(null);}
  schedule(){if(!this.user)return;this.dirty=true;this.changeVersion++;this.status('pending');clearTimeout(this.timer);this.timer=setTimeout(()=>{this.timer=null;this.sync();},1500);}
  async readRemote(userId,checkpoint) {
    const select = fields => this.client.from('lexicon_progress')
      .select(fields).eq('user_id',userId).maybeSingle()
      .abortSignal(AbortSignal.timeout(15000));
    if (checkpoint?.userId === userId) {
      const {data,error} = await select('revision,updated_at');
      if (error) throw error;
      if (data && data.revision === checkpoint.revision) {
        return {row:data,remote:checkpoint.local,cached:true};
      }
    }
    const {data:row,error} = await select('document,revision,updated_at');
    if (error) throw error;
    if (!row) return {row:null,remote:null};
    const remote = unpackState(row.document,this.catalog());
    const errors = validateBackup({format:'lexicon-backup',version:1,state:remote});
    if (errors.length) throw new Error('Облачная копия не прошла проверку. Локальные данные сохранены.');
    return {row,remote};
  }

  sync(strict=false){
    const user=this.user,generation=this.generation;
    if(!user)return Promise.resolve();
    if(this.flight?.generation===generation)return strict?this.flight.promise.then(()=>this.sync(true)):this.flight.promise;
    clearTimeout(this.timer);this.timer=null;
    const version=this.changeVersion;
    const promise=(async()=>{
      if(generation!==this.generation)return;
      if(!navigator.onLine){this.status('offline');if(strict)throw new Error('Подключись к интернету и повтори синхронизацию.');return;}
      if(strict||this.dirty||this.lastSyncedUser!==user.id)this.status('syncing');
      try {
        for (let attempt=0; attempt<6; attempt++) {
          // A checkpoint is the last verified common state. Always re-read
          // after a conflicting write, an explicit sync or an account change.
          const checkpoint = !strict && !attempt ? this.checkpoint : null;
          const {row,remote,cached} = await this.readRemote(user.id,checkpoint);
          if (generation !== this.generation) return;
          const local = await this.read(user.id);
          if (generation !== this.generation) return;
          if (!local) throw new Error('Локальная копия ещё не готова.');
          if (cached && sameState(local,remote) && version === this.changeVersion) {
            this.dirty = false;
            this.status('synced',row.updated_at);
            return true;
          }
          const merged = mergeStates(local,remote);
          let savedAt = row?.updated_at, revision = row?.revision;
          const document = packState(merged,this.catalog());
          const needsUpload = cached ? !sameState(remote,merged)
            : !row || !sameState(row.document.state,document.state);
          if (needsUpload) {
            const {data:commit,error:writeError}=await this.client.rpc('lexicon_save_progress',{expected_revision:row?.revision||0,new_document:document}).abortSignal(AbortSignal.timeout(15000));
            if(writeError)throw writeError;if(generation!==this.generation)return;
            if(!commit?.length)continue;
            savedAt=commit[0].updated_at;
            revision=commit[0].revision;
          }
          const needsMerge=!sameState(local,merged);
          const saved=needsMerge?await this.write(merged,user.id):await this.read(user.id);
          if(generation!==this.generation)return;
          if(needsMerge)await this.changed(saved);
          if(!sameState(saved,merged))continue;
          this.checkpoint = revision == null ? null : {userId:user.id,revision,local:snapshotState(saved)};
          if(version===this.changeVersion)this.dirty=false;
          this.lastSyncedUser=user.id;this.status(this.dirty?'pending':'synced',savedAt);return !this.dirty;
        }
        throw new Error('Другой сеанс активно меняет данные. Повторим синхронизацию автоматически.');
      }catch(error){this.status('error',null,error.message);if(strict)throw error;}
    })();
    this.flight={generation,promise};
    promise.finally(()=>{
      if(this.flight?.promise===promise)this.flight=null;
      if(generation===this.generation&&version!==this.changeVersion&&!this.timer)this.timer=setTimeout(()=>{this.timer=null;this.sync();},1500);
    }).catch(()=>{});
    return promise;
  }
}
