import assert from 'node:assert/strict';
import test from 'node:test';
import {Box3,Matrix4,Vector3,Triangle} from '../public/golf/v1/vendor/three.module.min.js';
import {readGolfer,golferFile,loadGolfer} from '../public/golf/v1/characters.mjs';
import {isAlpine,roundUrl,selectedCourse,startsRound} from '../public/golf/v1/front-nine.mjs';
import {boardUrl,playUrl} from '../public/golf/v1/ranked.mjs';
import {clubs,metresPerUnit} from '../public/golf/v1/course-model.mjs';
import {visibleBallRadius} from '../public/golf/v1/collision-course.mjs';

test('first visits and unknown characters use the original golfer',async()=>{
  for(const query of ['', 'golfer=', 'golfer=unknown','golfer=../other.mjs']){
    const params=new URLSearchParams(query);
    assert.equal(startsRound(params),false);
    assert.equal(readGolfer(params),'original');
    assert.equal(golferFile(params.get('golfer')),golferFile('original'));
  }
  const player=await loadGolfer('original',metresPerUnit);
  assert.ok(player.root.getObjectByName('Glove'));
  assert.equal(typeof player.pose,'function');
});

test('the golfer travels with all course links, round changes and ranked resumes',t=>{
  const initial=globalThis.location;
  t.after(()=>{if(initial)globalThis.location=initial;else delete globalThis.location;});
  for(const id of ['original','samurai','powell','powell-blue']){
    globalThis.location=new URL('https://example.test/golf?quality=high&physics=classic&golfer='+id);
    for(const course of ['augusta','alpine','kuroshio']){
      const selected=new URLSearchParams(playUrl(course,3,'round-123'));
      assert.equal(selectedCourse(selected),course);
      assert.equal(readGolfer(selected),id);
      assert.equal(isAlpine(selected),course==='alpine');
      assert.equal(selected.get('round'),'round-123');
      assert.equal(selected.get('quality'),'high');
      assert.equal(selected.get('physics'),'classic');
      const next=new URLSearchParams(roundUrl(selected,{number:4}));
      assert.equal(readGolfer(next),id);
      assert.equal(selectedCourse(next),course);
      assert.equal(readGolfer(new URLSearchParams(boardUrl(course))),id);
    }
  }
});

test('Dallas uniforms share a two-handed swing and keep their own jersey colors',async()=>{
  const players=await Promise.all(['powell','powell-blue'].map(id=>loadGolfer(id,metresPerUnit)));
  const [a,b]=players.map(({model})=>model.getObjectByName('Jersey').children[0].geometry.attributes);
  assert.deepEqual(a.position.array,b.position.array);
  assert.notDeepEqual(a.color.array,b.color.array);
  for(const {root,model,pose} of players){
    const part=name=>model.getObjectByName(name);
    assert.ok(part('Powell 7'));
    assert.ok(part('Dallas 7'));
    assert.equal(part('Basketball'),undefined);
    const radius=visibleBallRadius/root.scale.x;
    const at=sweep=>{
      pose({club:clubs[0],sweep,ballHeight:radius,ballRadius:radius});
      root.updateMatrixWorld();
      return part('Grip').position.clone();
    };
    const address=at(0);
    const top=at(-1.76);
    assert.ok(top.y>address.y+.7&&top.x<address.x);
    const finish=at(1.88);
    assert.ok(finish.y>address.y+.7&&finish.x>address.x);
    for(const side of ['L','R']){
      const shoe=part('Shoe.'+side);
      const sole=new Box3().setFromObject(shoe,true);
      assert.ok(Math.abs(sole.min.y)*metresPerUnit<.0001);
    }
    assert.deepEqual(at(0),address);
  }
});

for(const id of ['samurai','powell','powell-blue']){
  test(id+' keeps both hands on all 16 clubs and meets the ball at impact',async()=>{
    const {root,model,pose,stance}=await loadGolfer(id,metresPerUnit);
    const grip=model.getObjectByName('Grip');
    const hands=['Glove.L',id==='samurai'?'Glove.R':'Hand.R'].map(name=>model.getObjectByName(name));
    const ball=new Vector3(.5,.05,-12);
    const radius=visibleBallRadius/root.scale.x;
    const shaft=model.getObjectByName('Shaft');
    const casting=model.getObjectByName('Club head');
    const tri=new Triangle(),pt=new Vector3();
    for(const club of clubs){
      const height=radius+(club.label==='DR'?.048:0)/(metresPerUnit*root.scale.x);
      const putt=club.label==='PT';
      for(const sweep of putt?[-.495,0,.67]:[-1.76,-1.1,0,.6,1.88]){
        pose({x:ball.x,y:ball.y,z:ball.z,direction:-1.35,ballHeight:height,ballRadius:radius,sweep,club});
        root.updateMatrixWorld();
        const {lateral,behind}=stance(club);
        assert.ok(model.parent.position.distanceTo(new Vector3(-lateral,0,behind))<1e-8);
        const visible=casting.children.filter(c=>c.visible);
        assert.equal(visible.length,1);
        const head=visible[0];
        assert.equal(head.name,'Head · '+club.label);
        const axis=new Vector3(0,.012/1.6,0).applyMatrix4(head.userData.socket.matrixWorld);
        const end=new Vector3(0,-1,0).applyMatrix4(shaft.matrixWorld);
        assert.ok(end.distanceTo(axis)<1e-7,club.name);
        for(const [i,hand] of hands.entries()){
          const hold=new Vector3(0,i?-.052:.052,0).applyMatrix4(grip.matrixWorld);
          assert.ok(hand.getWorldPosition(pt).distanceTo(hold)<1e-7,club.name);
        }
        if(putt)assert.ok(grip.position.y<1,'putter stays low');
        if(sweep!==0)continue;
        const face=head.getObjectByName('Casting');
        const target=ball.clone();
        target.y+=height*root.scale.x;
        target.applyMatrix4(new Matrix4().copy(face.matrixWorld).invert());
        const {index,attributes:{position}}=face.geometry;
        let nearest=Infinity;
        for(let i=0;i<index.count;i+=3){
          tri.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
          nearest=Math.min(nearest,tri.closestPointToPoint(target,pt).distanceTo(target));
        }
        const gap=nearest*face.matrixWorld.getMaxScaleOnAxis()-visibleBallRadius;
        assert.ok(Math.abs(gap)*metresPerUnit<.0001,club.name);
      }
    }
  });
}
