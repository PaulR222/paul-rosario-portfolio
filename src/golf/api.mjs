import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {courses} from '../../public/golf/v1/front-nine.mjs';
import {simulate} from './simulate.mjs';

const derive=promisify(scrypt);
const token=()=>randomBytes(32).toString('hex');
const digest=value=>createHash('sha256').update(value).digest('hex');
const cookie='landing_spot_session';
const rounds='id,course,card,revision,total,status';
const validHole=(course,n)=>Number.isInteger(n)&&n>=1&&n<=courses[course].holes.length;
function courseId(id='augusta'){
  if(typeof id!=='string'||!Object.hasOwn(courses,id))throw new Problem(400,'Unknown course.');
  return id;
}
class Problem extends Error{
  constructor(status,message){super(message);this.status=status;}
}
const changed=()=>new Problem(409,'Your round changed. Reload to continue from the saved shot.');
const passwordKey=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});

async function limit(db,key,max){
  const {rows:[row]}=await db.query(`insert into golf.limits values ($1,1,now()+interval '1 minute')
    on conflict(key) do update set
      attempts=case when golf.limits.expires<now() then 1 else golf.limits.attempts+1 end,
      expires=case when golf.limits.expires<now() then now()+interval '1 minute' else golf.limits.expires end
    returning attempts`,[digest(key)]);
  if(row.attempts>max)throw new Problem(429,'Too many attempts. Try again in a minute.');
}

async function authenticate(db,{action,username,password},ip){
  if(typeof username!=='string'||!/^[a-zA-Z0-9_]{3,20}$/.test(username))
    throw new Problem(400,'Use 3–20 letters, numbers or underscores.');
  if(typeof password!=='string'||password.length<12||password.length>128)
    throw new Problem(400,'Use a password with 12–128 characters.');
  await limit(db,'auth:'+ip,15);
  await limit(db,'user:'+username.toLowerCase(),8);
  let player;
  if(action==='register'){
    const salt=token(),hash=await passwordKey(password,salt);
    const result=await db.query(`insert into golf.players(username,password_hash) values($1,$2)
      on conflict do nothing returning id,username`,[username,salt+'.'+hash.toString('hex')]);
    player=result.rows[0];
    if(!player)throw new Problem(409,'That username is taken.');
  }else{
    const result=await db.query('select id,username,password_hash from golf.players where lower(username)=lower($1)',[username]);
    player=result.rows[0];
    const [salt,hash]=player?.password_hash.split('.')??[token(),null];
    const key=await passwordKey(password,salt);
    if(!hash||!timingSafeEqual(key,Buffer.from(hash,'hex')))throw new Problem(401,'Incorrect username or password.');
  }
  const session=token();
  await db.query('delete from golf.sessions where expires<now()');
  await db.query('delete from golf.limits where expires<now()');
  await db.query('insert into golf.sessions(token,player) values($1,$2)',[digest(session),player.id]);
  return {session,player};
}

async function account(db,player,course='augusta'){
  if(!player)return {username:null};
  const states=Object.fromEntries(Object.keys(courses).map(id=>[id,{round:null,best:null}]));
  const active=await db.query(`select ${rounds} from golf.rounds where player=$1 and status='playing'`,[player.id]);
  // Retain retired one-hole scorecards in storage without ranking them against nine.
  const best=await db.query(`select course,min(total) as score from golf.rounds
    where player=$1 and status='finished'
      and (course!='alpine' or card->($2::text)->>'completed'='true') group by course`,[player.id,String(courses.alpine.holes.length)]);
  for(const round of active.rows)states[round.course].round=round;
  for(const row of best.rows)states[row.course].best=row.score;
  return {username:player.username,courses:states,...states[course]};
}

async function board(db,course,hole,offset,player){
  const courseHoles=courses[course].holes;
  if((hole!==0&&!validHole(course,hole))||!Number.isSafeInteger(offset)||offset<0||offset>1000000)
    throw new Problem(400,'Invalid leaderboard.');
  // One real scorecard per player, earliest qualifying finish for equal scores.
  const {rows}=await db.query(`with candidates as (
    select player,card,total,updated,case when $1::int=0 then total
      else (card->($1::int)::text->>'strokes')::int end score
    from golf.rounds where course=$4 and status='finished' and card->($5::text)->>'completed'='true'
  ), best as (
    select distinct on (player) * from candidates order by player,score,updated
  ), ranked as (
    select username,score,total,card,rank() over(order by score)::int as place,
      row_number() over(order by score,username) as rownum,
      player=$3::uuid as mine from best join golf.players on id=player
  ) select * from ranked where (rownum>$2::int and rownum<=$2::int+26) or mine order by rownum`,[hole,offset,player?.id??null,course,String(courseHoles.length)]);
  const format=r=>({username:r.username,rank:r.place,score:r.score,total:r.total,
    scores:courseHoles.map(h=>r.card[h.number].strokes)});
  const own=rows.find(r=>r.mine);
  const page=rows.filter(r=>r.rownum>offset&&r.rownum<=offset+26);
  return {leaders:page.slice(0,25).map(format),more:page.length>25,mine:own?format(own):null};
}

async function play(db,player,body,solver){
  const {action,roundId,revision,hole}=body;
  const course=courseId(body.course);
  const courseHoles=courses[course].holes;
  if(action==='start'){
    await db.query(`insert into golf.rounds(player,course) values($1,$2) on conflict do nothing`,[player.id,course]);
    return account(db,player,course);
  }
  if(typeof roundId!=='string'||!/^[a-f0-9-]{36}$/.test(roundId)||!Number.isSafeInteger(revision))throw changed();
  return db.transaction(async tx=>{
    const {rows:[round]}=await tx.query(`select ${rounds} from golf.rounds
      where player=$1 and course=$2 and status='playing' for update`,[player.id,course]);
    if(!round||round.id!==roundId||revision!==round.revision)throw changed();
    if(action==='abandon'){
      await tx.query("update golf.rounds set status='abandoned',updated=now() where id=$1",[roundId]);
      return account(tx,player,course);
    }
    if(action!=='shot'||!validHole(course,hole)||round.card[hole]?.completed)throw changed();
    const {label,direction,power,curve,tee}=body;
    const swing={label,direction,power,curve,tee};
    const result=await solver(hole,round.card[hole],swing,course);
    if(!result)throw new Problem(400,'Check your club and try again.');
    const {entry,animation}=result;
    round.card[hole]=entry;
    round.revision++;
    if(courseHoles.every(h=>round.card[h.number]?.completed)){
      round.total=courseHoles.reduce((n,h)=>n+round.card[h.number].strokes,0);
      round.status='finished';
    }
    await tx.query(`insert into golf.shots(round_id,revision,hole,swing,result) values($1,$2,$3,$4,$5)`,
      [roundId,round.revision,hole,JSON.stringify(swing),JSON.stringify({...entry,heading:animation.heading,penalty:animation.penalty})]);
    await tx.query(`update golf.rounds set card=$1,revision=$2,status=$3,total=$4,updated=now() where id=$5`,
      [JSON.stringify(round.card),round.revision,round.status,round.total,roundId]);
    return {round,animation};
  });
}

// Both the private preview and Next route use this same handler and schema.
export function golfApi(db,{secure=true,solver=simulate}={}){
  return async function handle(request,ip='shared'){
    const headers=new Headers({'Cache-Control':'private, no-store'});
    const setSession=value=>headers.set('Set-Cookie',cookie+'='+value+'; Path=/api/golf; HttpOnly; SameSite=Lax; Max-Age='+(value?2592000:0)+(secure?'; Secure':''));
    try{
      const url=new URL(request.url);
      const raw=request.headers.get('cookie')?.split(/;\s*/).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
      const session=raw&&digest(raw);
      const player=session?(await db.query(`select p.id,p.username from golf.sessions s join golf.players p
        on p.id=s.player where s.token=$1 and s.expires>now()`,[session])).rows[0]:null;
      let result;
      if(request.method==='GET'){
        const query=url.searchParams;
        const course=courseId(query.get('course')??undefined);
        result=query.has('board')?await board(db,course,Number(query.get('board')),Number(query.get('offset')),player):await account(db,player,course);
      }else{
        // Require a same-origin fetch. No CORS opt-in or form POSTs.
        if(request.method!=='POST'||request.headers.get('x-golf')!=='1'||!request.headers.get('content-type')?.startsWith('application/json')||
           ['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')))throw new Problem(403,'Use the golf game to continue.');
        if(Number(request.headers.get('content-length'))>4096)throw new Problem(413,'Request too large.');
        const text=await request.text();
        if(text.length>4096)throw new Problem(413,'Request too large.');
        let body;
        try{body=JSON.parse(text);}catch{throw new Problem(400,'Invalid request.');}
        const action=body?.action;
        if(action==='register'||action==='login'){
          const auth=await authenticate(db,body,ip);
          setSession(auth.session);
          result=await account(db,auth.player);
        }else if(action==='logout'){
          if(session)await db.query('delete from golf.sessions where token=$1',[session]);
          setSession('');
          result={username:null};
        }else{
          if(!player)throw new Problem(401,'Sign in again to resume this round.');
          await limit(db,'play:'+player.id,60);
          result=await play(db,player,body,solver);
        }
      }
      return Response.json(result,{headers});
    }catch(error){
      const known=error instanceof Problem;
      if(!known)console.error('Golf request failed',error.code??error.name);
      return Response.json({error:known?error.message:'Could not save or load your round. Please reload.'},{status:known?error.status:503,headers});
    }
  };
}
