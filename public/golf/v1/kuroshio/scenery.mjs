import * as T from '../vendor/three.module.min.js';
import {hole} from '../course.mjs';
import {Batch} from './geometry.mjs';
import {glide} from './wildlife.mjs';
import {wildflowers} from './wildflowers.mjs';
import {harbor} from './bay.mjs';
import {sevenFalls} from './falls.mjs';
import {hamlets} from './hamlets.mjs';
import {beaconIslet,lighthouse} from './lighthouse.mjs';
import {caldera} from './caldera.mjs';
import {reefs,boulder} from './reefs.mjs';
import {seedRandom} from './pines.mjs';
import {torii,pagoda,bridge} from './shrines.mjs';
export {shoreRocks} from './reefs.mjs';

export function landmarks(scene,rocks,uniforms){
  const random=seedRandom(hole.seed+312);
  const architecture=new Batch();
  reefs(scene,rocks,uniforms);
  wildflowers(scene,uniforms);
  const movement=[];
  const birds=glide(scene,uniforms,random);
  if(birds)movement.push(birds);
  const beacon=beaconIslet[hole.number];
  if(beacon)movement.push(lighthouse(scene,architecture,beacon,random,uniforms));
  if(hole.feature==='caldera')caldera(scene,uniforms);
  if(hole.feature==='falls')sevenFalls(scene,architecture,uniforms,random);
  if(hole.feature==='torii')architecture.append(torii(),[-1.69,0,-3.51],.76,.28);
  if(hole.feature==='lake'){
    boulder(architecture,random,3.42,0,-9.7,.847,.393);
    architecture.append(pagoda(),[3.42,.253,-9.7],.972,-.24);
    architecture.append(bridge(2.27,.195),[4.73,.343,-9.7]);
    architecture.append(bridge(3.92,.308),[-3.09,.285,-10.29],1,.79);
  }
  hamlets(scene,architecture,uniforms);
  harbor(scene,architecture,movement,random);
  if(architecture.vertices.length){
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight+=diffuseColor.rgb*.32;
        #include <opaque_fragment>
      `);
    };
    const mesh=architecture.build('Coastal landmarks',mat);
    mesh.castShadow=true;mesh.receiveShadow=true;
    scene.add(mesh);
  }
  return (t,camera)=>{for(const move of movement)move(t,camera);};
}
