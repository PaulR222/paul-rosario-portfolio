import assert from 'node:assert/strict';
import test from 'node:test';
import {Box3,Triangle,Vector3} from '../public/golf/v1/vendor/three.module.min.js';
import {clubs,metresPerUnit,teeSetup} from '../public/golf/v1/course-model.mjs';
import {visibleBallRadius} from '../public/golf/v1/collision-course.mjs';
import {attachBagShaft,clubParts,headSize,makeClubHead,reviewClub} from '../public/golf/v1/club-models.mjs';
import {makeGolfer} from '../public/golf/v1/golfer.mjs';

function triangles(object,visit){
  const triangle=new Triangle();
  object.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const {index,attributes:{position}}=mesh.geometry;
    for(let i=0;i<index.count;i+=3){
      triangle.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
      visit(triangle,mesh);
    }
  });
}

test('every club has a detailed head and a lighter, connected rack model',()=>{
  const parts=clubParts(true);
  for(const club of clubs){
    const head=makeClubHead(club,'rack',parts);
    // A nontrivial placement checks the inverse rotation and the scaled heel
    // offset. The shaft must end in the opening, even on the offset putter.
    head.scale.setScalar(.6/headSize(club)[0]);
    head.rotation.set(.51,-.24,Math.PI+.13,'YXZ');
    const end=new Vector3(.27,-1.24,-.21);
    const shaft=attachBagShaft(head,club,parts,end);
    const top=new Box3().setFromBufferAttribute(shaft.geometry.attributes.position).max.y;
    const actual=shaft.localToWorld(new Vector3(0,top,0));
    assert.ok(actual.distanceTo(end)<1e-6,club.name);

    const detail=reviewClub(club,parts);
    const count=model=>{
      let n=0;
      triangles(model,tri=>{assert.ok(tri.getArea()>0,club.name);n++;});
      model.traverse(mesh=>{
        if(!mesh.isMesh)return;
        const {position,normal,uv,color}=mesh.geometry.attributes;
        for(const attr of [position,normal,uv,color]){
          assert.equal(attr.count,position.count);
          assert.ok(attr.array.every(Number.isFinite),club.name);
        }
        assert.ok(uv.array.every(n=>n>=0&&n<=1),club.name);
      });
      return n;
    };
    assert.ok(count(head)<count(detail),club.name);
  }
});

test('the playing face meets the displayed ball from the ground and at each tee height',()=>{
  const golfer=makeGolfer(metresPerUnit);
  const start={x:1.25,y:.04,z:-.7},hole={tee:[start.x,start.z]};
  const scale=golfer.root.scale.x;
  const point=new Vector3();
  for(const club of clubs){
    const heights=[0];
    if(club.flight)for(const level of [-1,0,1])heights.push(teeSetup(hole,club,start,level).height);
    for(const height of heights){
      const ball=new Vector3(start.x,start.y+height+visibleBallRadius,start.z);
      golfer.pose({...start,club,direction:-.53,sweep:0,
        ballHeight:(height+visibleBallRadius)/scale,ballRadius:visibleBallRadius/scale});
      golfer.root.updateMatrixWorld(true);
      const head=golfer.root.getObjectByName(club.label);
      let nearest=Infinity,lowest=Infinity,surface;
      triangles(head,(tri,mesh)=>{
        for(const vertex of [tri.a,tri.b,tri.c]){
          vertex.applyMatrix4(mesh.matrixWorld);
          lowest=Math.min(lowest,vertex.y);
        }
        tri.closestPointToPoint(ball,point);
        const distance=point.distanceTo(ball);
        if(distance<nearest){nearest=distance;surface=mesh.name;}
      });
      assert.equal(surface,'Casting',club.name);
      assert.ok(Math.abs(nearest-visibleBallRadius)*metresPerUnit<.00002,club.name);
      assert.ok(Math.abs(lowest-start.y-height)*metresPerUnit<.00002,club.name);
    }
  }
});

test('the golfer keeps both hands centered on the active grip throughout the swing',()=>{
  const golfer=makeGolfer(metresPerUnit);
  const radius=visibleBallRadius/golfer.root.scale.x;
  const gloves=golfer.root.getObjectsByProperty('name','Glove');
  assert.equal(gloves.length,2);
  const hands=new Vector3(),other=new Vector3();
  for(const club of [...clubs,clubs[0]]){
    for(const sweep of (club.flight?[-1.76,-.5,0,.54,1.88]:[-.495,0,.67])){
      golfer.pose({x:1.35,y:-.3,z:8.7,direction:2.2,club,sweep,ballHeight:radius,ballRadius:radius});
      golfer.root.updateMatrixWorld(true);
      const active=[];
      golfer.root.traverseVisible(part=>{if(part.name==='Shaft')active.push(part);});
      assert.equal(active.length,1);
      const [shaft]=active;
      assert.equal(shaft.parent.parent.name,club.label);
      gloves[0].getWorldPosition(hands);
      hands.lerp(gloves[1].getWorldPosition(other),.5);
      shaft.worldToLocal(hands);
      const top=new Box3().setFromBufferAttribute(shaft.geometry.attributes.position).max.y;
      assert.ok(Math.hypot(hands.x,hands.z)<1e-6,club.name);
      assert.ok(top>hands.y&&hands.y>top-.167,club.name);
    }
  }
});
