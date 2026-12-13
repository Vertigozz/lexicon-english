// Run from the repo root. No real user, microphone, remote service or AI call.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const adapter = `
import {createLocalAudioTrack as create} from './real.js';
export const RoomEvent = new Proxy({}, {get: (_, name) => name});
export const Track = {Kind: {Audio:'audio', Video:'video'}, Source:{Microphone:'mic'}};
export async function createLocalAudioTrack(options) {
  if (window.deny) throw new DOMException('Denied','NotAllowedError');
  return window.capture ? create(options) : {mediaStreamTrack:new EventTarget(),stop(){this.stopped=true}};
}
export class Room {
  constructor() {
    this.id = rooms.push(this);
    window.room = this;
    this.remoteParticipants = new Map();
    this.canPlaybackAudio = true;
    this.state = {phase:'listening',seq:1,turn:1,timingId:'abcdef0123456789'};
    this.localParticipant = {
      setTrackSubscriptionPermissions: (all, participants) => {this.permissions = [all,participants]},
      publishTrack: async track => {this.track=track},
      performRpc: async ({method,payload,responseTimeout}) => {
        if(method==='lexicon.timing') {
          reports.push(JSON.parse(payload));
          if(window.failTiming) throw Error('diagnostics unavailable');
          return '';
        }
        if(method==='lexicon.status') {
          this.timeout = responseTimeout;
          this.lookups = (this.lookups || 0) + 1;
          if (window.dropOnce) {window.dropOnce=false;throw Error('interrupted')}
          if(window.pending) {
            const wait = pending;
            window.pending=null;
            return wait;
          }
        }
        if(method==='lexicon.ready') this.state.lessonPlan = payload || 'free';
        if(method==='lexicon.commit') this.state = {...this.state,phase:'thinking',seq:this.state.seq+1};
        return JSON.stringify(this.state);
      }
    };
  }
  on(event, handler) { this[event]=handler }
  async startAudio() {}
  async connect() {}
  async disconnect() {this.closed=true}
  push(update) {
    Object.assign(this.state,update);
    this.DataReceived(new TextEncoder().encode(JSON.stringify(this.state)), {identity:'worker'},null,'lexicon.state');
  }
}`;
async function check(browser,width) {
  const mobile = width < 768;
  const page = await browser.newPage({viewport:{width,height:mobile?844:940},isMobile:mobile,hasTouch:mobile});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file) return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="ru">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="cadence.css">
      <link rel="stylesheet" href="speaking.css"><div id="app" data-route="speaking"></div></html>`});
    if (file==='vendor/livekit.js') return route.fulfill({contentType:'text/javascript',body:adapter});
    if (!/^(fonts\/[-a-z0-9]+\.woff2|vendor\/real\.js|[-a-z]+\.(js|css))$/.test(file)) return route.abort();
    return route.fulfill({path:path.resolve(file==='vendor/real.js'?'vendor/livekit.js':file)});
  });
  const button = name => page.locator('.speaking-'+name);
  const click = name => mobile ? button(name).tap() : button(name).click();
  const active = () => page.waitForFunction(() => window.room?.track?.mediaStreamTrack.enabled);
  const end = async () => {
    await click('end');
    await page.waitForFunction(() => !document.querySelector('.speaking-start').disabled);
  };
  await page.goto('https://localhost/#speaking');
  await page.evaluate(async () => {
    window.callChanges=[]; window.rooms=[]; window.deletes=[]; window.reports=[]; window.logs=[];
    console.debug=(key,data)=>{if(key==='[Lexicon tutor]') logs.push(data)};
    window.hold = () => {window.pending=new Promise((resolve,reject)=>{window.late=resolve;window.fail=reject})};
    window.fetch=async (url,options)=>{
      if(options.method==='DELETE'){deletes.push(url.searchParams.get('sessionId'));return new Response(null,{status:204})}
      const prefs=Object.fromEntries(url.searchParams);
      room.state={...room.state,...prefs};
      if(window.slowAvatar) room.state.phase="starting";
      if (window.legacy) delete room.state.timingId;
      if(window.reserve) await reserve;
      const now=Date.now();
      return Response.json({...prefs,workerIdentity:'worker',avatarIdentity:'avatar',sessionId:'private-'+room.id,
        participantToken:'private-token',serverNow:new Date(now),connectBy:new Date(now+(window.budget||75000))});
    };
    const {createNavigation}=await import('./navigation.js');
    const {pageHeading}=await import('./ui.js');
    const {mountSpeaking}=await import('./speaking.js');
    const nav=createNavigation({});
    nav.mount(document.querySelector('#app'),pageHeading('Europe/Moscow','Разговорная практика','')+
      '<div id="speaking-root"></div>',{status:{},user:{id:'private-user'},state:{settings:{theme:'light'}}},0);
    window.mount=()=>mountSpeaking(document.querySelector('#speaking-root'),
      {endpoint:'https://localhost/tutor',onCallChange:value=>callChanges.push(value),getAccessToken:async()=> 'private-access'});
    window.dispose=mount();
    await document.fonts.ready;
  });
  const fits = async () => assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await fits();
  // Late success and failure from A, both arriving while B is listening.
  for(const initial of [true,false]){
    if(initial) await page.evaluate(()=>hold());
    await click('start');
    if(initial) await page.waitForFunction(()=>room.timeout && !pending);
    else {
      await active();
      await page.evaluate(()=>{hold();room.Reconnecting();room.Reconnected()});
    }
    await end();
    await click('start'); await active();
    await page.evaluate(initial => initial ? late(JSON.stringify({seq:2,phase:'listening',mode:'auto'})) : fail(Error('late')),initial);
    assert.equal(await page.evaluate(()=>!room.closed && room.track.mediaStreamTrack.enabled),true);
    await end();
  }
  // Two overlapping recoveries in the same room and a newer data packet.
  await click('start'); await active();
  assert.equal(await page.evaluate(()=>{
    hold();room.Reconnecting();room.Reconnected();window.oldFail=fail;
    hold();room.SignalReconnecting();room.Reconnected();
    room.push({phase:'thinking',seq:3});
    return room.track.mediaStreamTrack.enabled;
  }),false);
  await page.evaluate(()=>{late(JSON.stringify({...room.state,seq:2,phase:'listening'}));oldFail(Error('stale'))});
  await page.getByText('Тьютор готовит ответ…').waitFor();
  await page.evaluate(()=>room.push({phase:'listening',seq:4,turn:2})); await active();
  assert.deepEqual(await page.evaluate(()=>room.permissions),[false,[{participantIdentity:'worker',allowAll:true}]]);
  await click('mic');
  await page.evaluate(()=>{room.Reconnecting();room.Reconnected()});
  await page.getByText(/Твой ход/).waitFor();
  assert.equal(await page.evaluate(()=>room.track.mediaStreamTrack.enabled),false);
  await end();
  // One failed status read is recoverable. A legacy worker gets no new RPC.
  const baseline = await page.evaluate(()=>{window.legacy=true;return reports.length});
  await click('start'); await active();
  await page.evaluate(()=>{window.dropOnce=true;room.Reconnecting();room.Reconnected()});
  await page.waitForFunction(()=>room.lookups===3 && room.track.mediaStreamTrack.enabled);
  await end();
  assert.equal(await page.evaluate(()=>{window.legacy=false;return reports.length}),baseline);
  // Cancel while POST is in flight. Its slot must be released exactly once.
  await page.evaluate(()=>{window.reserve=new Promise(resolve=>window.releasePost=resolve)});
  await click('start'); await page.waitForFunction(()=>!room.closed);
  await click('end');
  assert.equal(await button('start').isDisabled(),true);
  await page.evaluate(()=>{dispose();window.dispose=mount()});
  assert.equal(await button('start').isDisabled(),true);
  await page.evaluate(()=>releasePost());
  await page.waitForFunction(()=>!document.querySelector('.speaking-start').disabled);
  assert.equal(await page.evaluate(()=>deletes.filter(id=>id==='private-'+room.id).length),1);
  // Hard deadline on startup, denial before reservation.
  await page.evaluate(()=>{hold();window.budget=350});
  await click('start');
  await page.waitForFunction(()=>logs.at(-1)?.reason==='connect_timeout'||logs.at(-1)?.reason==='status_timeout');
  assert.ok(await page.evaluate(()=>room.timeout<=350 && room.closed));
  await page.evaluate(()=>{late('{}');window.budget=null;window.deny=true});
  await click('start'); await page.getByText(/Разреши микрофон/).waitFor();
  await page.evaluate(()=>{window.deny=false;window.capture=true;window.failTiming=true});
  await page.evaluate(()=>{
    window.capture=false;window.slowAvatar=true;
    const original=window.setTimeout;
    window.setTimeout=(fn,ms,...args)=>original(fn,ms===10000?100:ms,...args);
  });
  await click('start');
  await click('voice-retry');
  await page.waitForFunction(()=>document.querySelector('#speaking-mediaMode').value==='voice');
  assert.ok(await page.evaluate(()=>room.closed && room.track.stopped));
  await page.evaluate(()=>{window.capture=true;window.slowAvatar=false});
  // Real SDK local track using Chrome's synthetic capture device. Loop back
  // a silent WebRTC stream, then a tone, without any ICE servers.
  await page.selectOption('#speaking-mediaMode','voice');
  await click('start'); await active(); await fits();
  await page.evaluate(async()=>{
    window.outbound=new RTCPeerConnection({iceServers:[]});
    window.inbound=new RTCPeerConnection({iceServers:[]});
    window.sound=new AudioContext();
    const dest=sound.createMediaStreamDestination();
    window.tone=sound.createOscillator();tone.connect(dest);
    inbound.onicecandidate=e=>{if(e.candidate) outbound.addIceCandidate(e.candidate)};
    outbound.onicecandidate=e=>{if(e.candidate) inbound.addIceCandidate(e.candidate)};
    inbound.ontrack=e=>room.TrackSubscribed({kind:'audio',
      attach:el=>{el.srcObject=e.streams[0]}, detach:el=>{el.srcObject=null},
      getRTCStatsReport:()=>e.receiver.getStats()
    },{}, {identity:'worker'});
    outbound.addTrack(dest.stream.getAudioTracks()[0],dest.stream);
    await outbound.setLocalDescription(await outbound.createOffer());
    await inbound.setRemoteDescription(outbound.localDescription);
    await inbound.setLocalDescription(await inbound.createAnswer());
    await outbound.setRemoteDescription(inbound.localDescription);
    room.ActiveSpeakersChanged([room.localParticipant]);room.ActiveSpeakersChanged([]);
  });
  await page.waitForFunction(()=>!document.querySelector('audio').paused && document.querySelector('audio').currentTime>0);
  await click('done');
  await page.evaluate(()=>room.push({phase:'speaking',seq:3}));
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>reports.some(r=>r.event==='signal')),false);
  await page.evaluate(()=>tone.start());
  await page.waitForFunction(()=>reports.some(r=>r.event==='signal'));
  const signal=await page.evaluate(()=>reports.find(r=>r.event==='signal'));
  assert.ok(signal.turn===1 && signal.commit_to_signal_ms>=280 && signal.voice_end_to_signal_ms>=280);
  await page.evaluate(()=>room.push({phase:'listening',seq:4,turn:2})); await active();
  for (const theme of ['light','dark']) {
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
    await fits();
    assert.ok(await button('done').isVisible());
    if(process.env.TUTOR_SCREENSHOTS) await page.screenshot({
      path:path.join(process.env.TUTOR_SCREENSHOTS,width+'-'+theme+'.png'),fullPage:true});
  }
  await end();
  assert.equal(await page.evaluate(()=>room.track.mediaStreamTrack.readyState),'ended');
  await page.evaluate(()=>{tone.stop();outbound.close();inbound.close();sound.close();window.capture=false});
  await page.selectOption('#speaking-voiceModel','live');
  await page.selectOption('#speaking-practice','lesson');
  await page.selectOption('#speaking-lessonPlan','a2_trip');
  await page.selectOption('#speaking-mediaMode','avatar');
  await click('start'); await active();
  assert.deepEqual(await page.evaluate(()=>[room.state.mode,room.state.lessonPlan]),['auto','a2_trip']);
  assert.ok(await button('done').isHidden());
  await page.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));return dispose()});
  assert.equal(await page.evaluate(()=>room.closed && room.track.stopped),true);
  assert.ok(await page.evaluate(()=>reports.some(r=>r.event==='recovered') && reports.some(r=>r.event==='active') &&
    reports.some(r=>r.event==='end' && r.elapsed_ms<10000) && !JSON.stringify([reports,logs]).includes('private-')));
  const changes = await page.evaluate(()=>callChanges);
  assert.ok(changes.length && changes.length%2===0 && changes.every((v,i)=>v===(i%2===0)));
  assert.deepEqual(errors,[]);
  console.log(width,'OK: stale replies, reconnect, mute, cancellation, deadline, denial, WebRTC, lesson, leave');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
    args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
  try { for(const width of [390,1440,320]) await check(browser,width); }
  finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
