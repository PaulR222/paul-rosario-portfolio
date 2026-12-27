import assert from 'node:assert/strict';
import test from 'node:test';
import {PerspectiveCamera,Vector3} from '../public/golf/v1/vendor/three.module.min.js';
import {clubs} from '../public/golf/v1/course-model.mjs';
import {createShotTrail} from '../public/golf/v1/shot-trail.mjs';

const camera=new PerspectiveCamera(49,1,.025,160);
camera.position.set(0,1,2);
camera.lookAt(0,0,0);
camera.updateMatrixWorld();

function endpoint(geometry){
  return new Vector3().fromBufferAttribute(geometry.attributes.position,geometry.drawRange.count-1);
}

test('each iron keeps its white trail on the ball through bounce, slow roll and sample recycling',()=>{
  const trail=createShotTrail();
  const {geometry,children:[roll]}=trail.line;
  for(const club of clubs.filter(c=>c.group==='Irons')){
    trail.sample(new Vector3(0,.2,0),0,'flight',club);
    assert.equal(roll.visible,false);
    for(let i=1;i<400;i++){
      const ball=new Vector3(i*.002,i===2?.06:0,-i*.001);
      trail.sample(ball,i*.032,'rolling',club);
      trail.faceCamera(camera,600);
      assert.ok(endpoint(geometry).distanceTo(ball)<1e-6,club.name);
      assert.ok(roll.visible);
      const last=roll.geometry.drawRange.count/6*2;
      const edges=roll.geometry.attributes.position;
      const left=new Vector3().fromBufferAttribute(edges,last);
      const right=new Vector3().fromBufferAttribute(edges,last+1);
      assert.ok(left.distanceTo(right)>0);
      assert.ok(left.lerp(right,.5).distanceTo(ball)<1e-6,club.name);
    }
    trail.clear();
    assert.equal(geometry.drawRange.count,0);
    assert.equal(roll.visible,false);
  }
});

test('classic iron hops get the same ground trail before entering the rolling phase',()=>{
  const trail=createShotTrail();
  const iron=clubs.find(c=>c.label==='7I');
  trail.sample(new Vector3(0,.02,0),0,'flight',iron);
  trail.sample(new Vector3(.1,.04,0),.06,'flight',iron,true);
  trail.faceCamera(camera,400);
  assert.equal(trail.line.children[0].visible,true);
});

test('driver still traces rollout with its original line and putts stay clear',()=>{
  const trail=createShotTrail();
  const drive=clubs.find(c=>c.label==='DR');
  const ball=new Vector3(.1,0,.2);
  trail.sample(new Vector3(),0,'flight',drive);
  trail.sample(ball,.05,'rolling',drive);
  trail.faceCamera(camera,600);
  assert.ok(endpoint(trail.line.geometry).distanceTo(ball)<1e-6);
  assert.equal(trail.line.children[0].visible,false);
  trail.clear();
  trail.sample(ball,0,'rolling',clubs.find(c=>c.label==='PT'));
  assert.equal(trail.line.geometry.drawRange.count,0);
});

test('iron rollout stays two CSS pixels wide when resizing or zooming',()=>{
  const trail=createShotTrail();
  const iron=clubs.find(c=>c.label==='9I');
  trail.sample(new Vector3(),0,'flight',iron);
  trail.sample(new Vector3(.1,0,0),.05,'rolling',iron);
  const edges=trail.line.children[0].geometry.attributes.position;
  for(const [width,height,zoom] of [[390,844,1],[1440,900,2],[844,390,.7]]){
    const view=new PerspectiveCamera(49,width/height,.025,160);
    view.position.set(0,1,2).multiplyScalar(zoom);
    view.lookAt(0,0,0);
    trail.faceCamera(view,height);
    const projectedY=i=>new Vector3().fromBufferAttribute(edges,i).project(view).y*height/2;
    assert.ok(Math.abs(Math.abs(projectedY(0)-projectedY(1))-2)<.01);
  }
});
