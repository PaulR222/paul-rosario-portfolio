import {courses,isAlpine,readRound} from './front-nine.mjs';
import {createHole} from './course-model.mjs';
export * from './course-model.mjs';
import {terrainFile,terrainUrl} from './assets.mjs';

const options=new URLSearchParams(globalThis.location?.search);
const {number}=readRound(options);
const alpine=isAlpine(options);
const diagnostics=options.get('debug')==='performance';
const terrainStarted=diagnostics?performance.now():0;
const asset=file=>terrainFile(terrainUrl(number,file));
export const aerialData=alpine||typeof document==='undefined'?null:asset('aerial.webp').then(r=>r.blob()).catch(()=>null);
const [layout,heightFile,lieFile]=await Promise.all(['layout.json','heights.bin','lies.bin'].map(asset));
const terrainHeaders=diagnostics?performance.now():0;
const [data,heights,lies]=await Promise.all([
  layout.json(),heightFile.arrayBuffer().then(bytes=>new Float32Array(bytes)),
  lieFile.arrayBuffer().then(bytes=>new Uint8Array(bytes)),
]);
const terrainDecoded=diagnostics?performance.now():0;
export const hole=createHole(number,data,heights,lies);
hole.wind=courses[alpine?'alpine':'augusta'].wind;
export const lowestTerrainHeight=hole.lowestTerrainHeight;
export const terrainTiming=diagnostics?{terrainStarted,terrainHeaders,terrainDecoded,greenReady:performance.now()}:null;
