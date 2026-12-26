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

test('both Dallas uniforms load the stationary portrait at the same scale',async()=>{
  const versions=await Promise.all(['powell','powell-blue'].map(id=>loadGolfer(id,metresPerUnit)));
  for(const {root,stationary,equip} of versions){
    assert.equal(stationary,true);
    assert.equal(root.scale.x,1/metresPerUnit);
    assert.ok(root.getObjectByName('Basketball'));
    assert.ok(root.getObjectByName('Powell 7'));
    assert.ok(root.getObjectByName('Driver · grip'));
    assert.equal(root.children.length,29);
    const driver=root.getObjectByName('Driver · crown');
    const pose=root.children.map(o=>o.matrix.clone());
    for(const club of [...clubs,clubs[0]]){
      equip(club);
      root.updateMatrixWorld();
      assert.equal(driver.visible,club.label==='DR');
      const heads=root.children.filter(o=>o.userData.socket&&o.visible);
      assert.equal(heads.length,club.label==='DR'?0:1);
      if(heads.length){
        assert.equal(heads[0].name,club.label);
        assert.ok(Math.abs(new Box3().setFromObject(heads[0],true).min.y)<1e-6);
      }
      pose.forEach((matrix,i)=>assert.ok(matrix.equals(root.children[i].matrix)));
    }
  }
  const [a,b]=versions.map(({root})=>root.getObjectByName('Jersey').children[0].geometry.attributes);
  assert.deepEqual(a.position.array,b.position.array);
  assert.notDeepEqual(a.color.array,b.color.array);
});

test('all 16 Samurai club heads meet the ball and stay connected through the swing',async()=>{
  const {root,model,pose,stance}=await loadGolfer('samurai',metresPerUnit);
  const ball=new Vector3(.5,.05,-12);
  const radius=visibleBallRadius/root.scale.x;
  const shaft=model.getObjectByName('Shaft');
  const casting=model.getObjectByName('Club head');
  const tri=new Triangle(),pt=new Vector3();
  for(const club of clubs){
    const height=radius+(club.label==='DR'?.048:0)/(metresPerUnit*root.scale.x);
    for(const sweep of [-1.1,0,.6]){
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
