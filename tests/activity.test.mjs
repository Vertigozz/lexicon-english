import test from 'node:test';
import assert from 'node:assert/strict';
import {activityPeriod,activitySummary,dailyActivity} from '../activity.js';

test('calendar uses local event dates and counts submissions only for the current deck',()=>{
  const base={deckId:'a',sessionId:'s',date:'2026-01-01',at:'2025-12-31T23:15:00Z',type:'attempt'};
  const events=[{...base,type:'session_started',kind:'review'},
    {...base,correct:false},{...base,correct:true},{...base,type:'context_shown'},
    {...base,type:'session_completed',kind:'review'},{...base,deckId:'b'},
    {...base,date:'2026-01-03',sessionId:'open'},{...base,date:'2026-01-04'},{...base,date:'invalid'}];
  const days=dailyActivity(events,'a','2026-01-03');
  assert.deepEqual([...days.keys()],['2026-01-01','2026-01-03']);
  assert.deepEqual(activitySummary(days,'2026-01-01','2026-01-03'),{total:3,active:2,best:1,top:'Повторение'});
  assert.deepEqual(activitySummary(days,'2026-01-02','2026-01-02'),{total:0,active:0,best:0,top:'—'});
});

test('best streak is clipped to the selected period, including leap day and both endpoints',()=>{
  const events=['2024-02-27','2024-02-28','2024-02-29','2024-03-01','2024-03-03']
    .map(date=>({date,type:'attempt',deckId:'a',sessionId:'s'}));
  events.push({type:'session_completed',kind:'initial',sessionId:'s',deckId:'a'});
  const days=dailyActivity(events,'a','2024-03-04');
  assert.deepEqual(activitySummary(days,'2024-02-28','2024-03-03'),{total:4,active:4,best:3,top:'Изучение'});
});

test('calendar switches across year boundaries and from the 31st into February',()=>{
  assert.deepEqual(activityPeriod('month','2024-03-31',-1),
    {start:'2024-02-01',end:'2024-02-29',label:'Февраль 2024'});
  assert.equal(activityPeriod('month','2025-01-01',-1).start,'2024-12-01');
  assert.deepEqual(activityPeriod('year','2024-02-29',1),
    {start:'2025-01-01',end:'2025-12-31',label:'2025'});
});
