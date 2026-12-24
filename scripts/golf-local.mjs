// Private preview only. Keep the database outside public/ and out of Git.
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {extname,resolve,sep} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {golfApi} from '../src/golf/api.mjs';

const port=Number(process.env.PORT||3100);
const root=resolve('public');
await mkdir('work',{recursive:true,mode:0o700});
const db=new PGlite(process.env.NODE_ENV==='test'?'memory://':'work/augusta-pg');
await db.exec(await readFile('db/golf.sql','utf8'));
const api=golfApi(db,{secure:Boolean(process.env.CODEX_PREVIEW_HOST)});
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.avif':'image/avif','.png':'image/png','.jpg':'image/jpeg','.gz':'application/gzip','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api/golf'){
      let body='';
      for await(const chunk of req){
        body+=chunk;
        if(body.length>4096){res.writeHead(413).end();return;}
      }
      const response=await api(new Request(url,{headers:req.headers,method:req.method,body:body||undefined}),req.socket.remoteAddress);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(await response.text());
      return;
    }
    if(url.pathname==='/'){res.writeHead(302,{Location:'/golf/'}).end();return;}
    const path=/^\/golf\/?$/.test(url.pathname)?'/golf/index.html':url.pathname;
    if(!path.startsWith('/golf/')&&!['/site-nav.css','/site-nav.js','/favicon.svg'].includes(path))throw new Error();
    const file=resolve(root,'.'+decodeURIComponent(path));
    if(!file.startsWith(root+sep)||!(await stat(file)).isFile())throw new Error();
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});
    createReadStream(file).pipe(res);
  }catch{res.writeHead(404).end();}
});
server.listen(port,process.env.CODEX_PREVIEW_HOST?'0.0.0.0':'127.0.0.1',()=>console.log('Local golf on',port));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(async()=>{await db.close();process.exit(0);}));
