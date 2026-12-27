import { it } from 'node:test';
import assert from 'node:assert/strict';
import { capacity, editBoard, joinBoard, startBoard, validBoard } from '../src/modules/studyRoom.js';

const slots = [
  {date:'2030-09-09',from:'08:00',to:'09:30',near:'下节课的位置',first:'1'},
  {date:'2030-09-09',from:'14:00',to:'15:30',near:'不共享的教学楼',last:'6'},
];
it('projects only the selected time ranges and binds votes to the connection',()=>{
  const b=startBoard(slots);
  assert.equal(JSON.stringify(b).includes('near'),false);
  assert.equal(joinBoard(b,1),true);
  assert.equal(joinBoard(b,1),false);
  assert.equal(joinBoard(b,2),true);
  assert.equal(editBoard(b,1,{op:'votes',sender:0,votes:[1]}),true);
  assert.deepEqual(b.members[0]?.votes,[0,1]);
  assert.equal(editBoard(b,0,{op:'fix',slot:1}),false);
  assert.equal(editBoard(b,2,{op:'votes',votes:[0,1]}),true);
  assert.equal(editBoard(b,1,{op:'fix',slot:1}),false);
  assert.equal(editBoard(b,0,{op:'fix',slot:1}),true);
  assert.equal(joinBoard(b,3),false);
  assert.equal(editBoard(b,2,{op:'votes',votes:[]}),false);
  assert.equal(validBoard(b),true);
  assert.equal(editBoard(b,0,{op:'fix',slot:null}),true);
  assert.equal(joinBoard(b,3),true);
});

it('serializes shared checklist edits and rejects forged, stale or duplicate items',()=>{
  const b=startBoard(slots);
  joinBoard(b,1);
  assert.equal(editBoard(b,1,{op:'add',id:12,by:0,text:'讨论题'}),true);
  assert.deepEqual(b.tasks,[{id:0,by:1,text:'讨论题',done:false}]);
  joinBoard(b,2);
  assert.equal(editBoard(b,2,{op:'mark',id:0,done:true}),true);
  assert.equal(b.tasks[0]?.done,true);
  assert.equal(editBoard(b,2,{op:'remove',id:0}),false);
  assert.equal(editBoard(b,1,{op:'remove',id:0}),true);
  assert.equal(editBoard(b,0,{op:'add',text:'新任务'}),true);
  assert.equal(editBoard(b,1,{op:'mark',id:0,done:true}),false);
  assert.equal(editBoard(b,3,{op:'add',text:'未加入'}),false);
  assert.equal(editBoard(b,1,{op:'add',text:'a'.repeat(81)}),false);
  assert.equal(b.tasks[0]?.done,false);
  assert.equal(validBoard(b),true);
  assert.equal(validBoard({...b,tasks:[...b.tasks,...b.tasks]}),false);
});

it('limits rooms and discards malformed or inconsistent snapshots',()=>{
  const b=startBoard(slots);
  for(let n=1;n<capacity;n++)assert.equal(joinBoard(b,n),true);
  assert.equal(joinBoard(b,capacity),false);
  for(const votes of [[1,1],[3],[-1],['1'],null])assert.equal(editBoard(b,1,{op:'votes',votes}),false);
  assert.equal(validBoard({...b,fixed:0}),false);
  for(const update of [{to:'24:60'},{date:'2029-02-29'},{from:'11:00'}]){
    assert.throws(()=>startBoard([{...slots[0]!,...update}]));
  }
  assert.throws(()=>startBoard([]));
  assert.equal(validBoard(b),true);
});
