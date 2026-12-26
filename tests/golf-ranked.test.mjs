import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {golfApi} from '../src/golf/api.mjs';
import {simulate} from '../src/golf/simulate.mjs';

test('accounts, independent saves, out-of-order rounds and tied scores',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  const schema=await readFile('db/golf.sql','utf8');
  await db.exec(schema);
  // Exercise real database transitions using deterministic per-hole outcomes.
  let strokes=4;
  const api=golfApi(db,{solver:async (hole,previous)=>({
    entry:{x:0,z:1,strokes:previous?strokes:1,completed:Boolean(previous)},animation:{heading:0},
  })});
  const browser=()=>{
    let cookie='';
    return async (body,expected=200,query='')=>{
      const headers={cookie,'Content-Type':'application/json','X-Golf':'1'};
      const response=await api(new Request('https://test.invalid/api/golf'+query,{
        headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
      }));
      const session=response.headers.get('set-cookie');
      if(session){
        assert.match(session,/HttpOnly; SameSite=Lax;.*Secure/);
        cookie=session.split(';')[0];
      }
      const data=await response.json();
      assert.equal(response.status,expected,data.error);
      return data;
    };
  };
  const a=browser(),b=browser(),phone=browser(),guest=browser();
  const credentials={username:'Ace',password:randomUUID()};
  const register={...credentials,action:'register'};
  assert.equal((await a(register)).username,'Ace');
  await guest({...register,username:'ace'},409);
  await b({...register,username:'Birdie',password:randomUUID()});
  await guest({action:'start'},401);
  const start=async player=>(await player({action:'start'})).round;
  const hit=(player,round,hole,expected=200)=>player({action:'shot',roundId:round.id,revision:round.revision,hole},expected);
  const board=async(hole=0,who=guest)=>who(null,200,'?board='+hole);
  const first=await start(a);
  assert.equal((await start(a)).id,first.id);
  const one=(await hit(a,first,18)).round;
  // Cards can stay open at once. No course may consume another's shots.
  const alpineStart={action:'start',course:'alpine'};
  const alpine=(await a(alpineStart)).round;
  const alpineHit=(round,hole=1,expected=200)=>a({action:'shot',course:'alpine',
    roundId:round.id,revision:round.revision,hole},expected);
  assert.notEqual(alpine.id,one.id);
  await alpineHit(one,1,409);
  await alpineHit(alpine,10,409);
  await a({action:'start',course:'unknown'},400);
  await guest(null,400,'?board=0&course=unknown');
  const alpineBoard=()=>guest(null,200,'?board=0&course=alpine');
  const partial=(await alpineHit(alpine)).round;
  assert.deepEqual((await alpineBoard()).leaders,[]);
  assert.deepEqual((await a()).courses.alpine.round,partial);
  assert.deepEqual((await a()).courses.augusta.round,one);
  // Upgrade a populated two-course installation without losing either card.
  await db.exec(`alter table golf.rounds drop constraint rounds_course_check;
    alter table golf.rounds add constraint rounds_course_check check(course in ('augusta','alpine'));`);
  await db.exec(schema);
  await db.query('delete from golf.limits');
  const kuroshio={course:'kuroshio'};
  let coast=(await a({...kuroshio,action:'start'})).round;
  const swing=(round,hole,status)=>a({...kuroshio,action:'shot',roundId:round.id,revision:round.revision,hole},status);
  const scores=()=>guest(null,200,'?board=0&course=kuroshio');
  await swing(one,1,409);
  await swing(coast,19,409);
  for(let n=18;n>=1;n--){
    coast=(await swing(coast,n)).round;
    assert.equal(coast.total,null);
    if(n===1)assert.deepEqual((await scores()).leaders,[]);
    coast=(await swing(coast,n)).round;
  }
  assert.equal(coast.status,'finished');
  assert.equal(coast.total,72);
  const states=(await a()).courses;
  assert.deepEqual(states.kuroshio,{round:null,best:72});
  assert.deepEqual(states.augusta.round,one);
  assert.deepEqual(states.alpine.round,partial);
  assert.deepEqual((await scores()).leaders,[{rank:1,username:'Ace',total:72,score:72,scores:Array(18).fill(4)}]);
  assert.deepEqual((await board()).leaders,[]);
  assert.deepEqual((await alpineBoard()).leaders,[]);
  await db.query('delete from golf.limits');
  // Completed cards from the old single-hole course must not outrank nine holes.
  await db.query(`insert into golf.rounds (course,player,status,total,card)
    select 'alpine',id,'finished',4,$1 from golf.players where username='Ace'`,
    [JSON.stringify({1:{completed:true,strokes:4}})]);
  let done=(await alpineHit(partial)).round;
  assert.equal(done.total,null);
  assert.equal((await a()).courses.alpine.best,null);
  assert.deepEqual((await alpineBoard()).leaders,[]);
  for(let n=9;n>=2;n--){
    done=(await alpineHit(done,n)).round;
    assert.deepEqual((await alpineBoard()).leaders,[]);
    done=(await alpineHit(done,n)).round;
  }
  assert.equal(done.total,36);
  assert.equal(done.status,'finished');
  assert.equal((await a()).courses.alpine.round,null);
  assert.equal((await a()).courses.alpine.best,36);
  assert.deepEqual((await alpineBoard()).leaders,[{rank:1,username:'Ace',total:36,score:36,scores:Array(9).fill(4)}]);
  assert.deepEqual((await board()).leaders,[]);
  assert.equal((await a()).best,null);
  const another=(await a(alpineStart)).round;
  assert.notEqual(another.id,alpine.id);
  await a({action:'abandon',course:'alpine',roundId:another.id,revision:0});
  assert.deepEqual((await a()).round,one);
  assert.equal(one.card[18].strokes,1);
  await db.query('delete from golf.limits');
  await hit(a,first,18,409);
  await hit(b,one,18,409);
  const restored=await phone({...credentials,action:'login'});
  assert.deepEqual(restored.round,one);
  let round=(await hit(phone,one,18)).round;
  await hit(phone,round,18,409);
  const finish=async(player,current,last)=>{
    for(let i=1;i<=last;i++){
      current=(await hit(player,current,i)).round;
      current=(await hit(player,current,i)).round;
      if(i===16&&last===17)assert.deepEqual((await board()).leaders,[]);
    }
    return current;
  };
  round=await finish(a,round,17);
  assert.equal(round.total,72);
  assert.equal((await a()).round,null);
  assert.equal((await a()).best,72);
  assert.equal((await board(0,a)).mine.rank,1);
  assert.equal((await board(18)).leaders[0].score,4);
  await finish(b,await start(b),18);
  assert.deepEqual((await board()).leaders.map(r=>r.rank),[1,1]);
  // A later slower round never replaces the best or adds a duplicate row.
  strokes=5;
  const third=browser(),other={...register,username:'Chip'};
  await third(other);
  const abandoned=await start(third);
  await third({action:'abandon',roundId:abandoned.id,revision:0});
  await hit(third,abandoned,1,409);
  await finish(third,await start(third),18);
  assert.deepEqual((await board()).leaders.map(r=>r.rank),[1,1,3]);
  await db.query('delete from golf.limits');
  await finish(a,await start(a),18);
  const leaders=(await board()).leaders;
  assert.deepEqual(leaders.map(r=>r.total),[72,72,90]);
  assert.equal(leaders[0].scores.length,18);
  assert.deepEqual(Object.keys(leaders[0]).sort(),['rank','score','scores','total','username']);
  await a({action:'logout'});
  assert.equal((await a()).username,null);
  assert.equal((await phone()).username,'Ace');
});

test('ranked Rapier simulates a drive and sinks a short putt without client scores',async()=>{
  const input={label:'DR',direction:-1.68,power:1,curve:0,tee:0};
  const drive=await simulate(1,null,input);
  assert.ok(drive.animation.frames.length>500);
  assert.ok(drive.animation.landing>0);
  assert.equal(drive.entry.strokes,1);
  assert.equal(await simulate(1,drive.entry,input),null);
  const {cup}=JSON.parse(await readFile('public/golf/v1/terrain/hole-1-layout.json','utf8'));
  const putt=await simulate(1,{x:cup[0],z:cup[1]+.035,strokes:3},{...input,label:'PT',power:.22,direction:-Math.PI/2});
  assert.equal(putt.entry.completed,true);
  assert.equal(putt.entry.strokes,4);
  const alpineDrive=await simulate(1,null,input,'alpine');
  assert.ok(alpineDrive.animation.landing>0);
  assert.equal(alpineDrive.entry.strokes,1);
  const alpinePutt=await simulate(1,{x:cup[0],z:cup[1]+.035,strokes:3},
    {...input,label:'PT',power:.22,direction:-Math.PI/2},'alpine');
  assert.deepEqual(alpinePutt.entry,putt.entry);
  assert.equal(await simulate(10,null,input,'alpine'),null);
});
