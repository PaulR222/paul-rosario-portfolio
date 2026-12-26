import {section,steps} from './club-geometry.mjs?v=clubs-2';

// Each section traces the leading edge, sole grind, muscle, narrow step,
// thin upper blade and face, in that order. Heights refer to the unlofted
// striking plane. A higher loft brings a taller, more rounded toe.
export function bladeHead(body,polish,club,w,h,d,detail){
  const wedge=club.group==='Wedges';
  const rise=(club.loft-24)/36;
  // Heel-to-toe position, bottom, topline and relative thickness.
  const path=wedge?[
    [-.487,-.111,.075,.40],[-.471,-.21,.111,.67],[-.439,-.318,.13,.86],
    [-.374,-.418,.149,.965],[-.277,-.474,.188,.997],[-.154,-.491,.261,1],
    [.01,-.486,.39,1],[.181,-.454,.482,.993],
    [.285,-.398+.026*rise,.498,.978],[.362,-.33+.035*rise,.467,.943],
    [.425,-.242+.04*rise,.409,.874],[.473,-.135+.052*rise,.308,.718],
    [.496,-.01+.046*rise,.204,.499],[.50,.066,.149,.255],
  ]:[
    [-.496,-.096,.060,.37],[-.48,-.203,.118,.65],[-.446,-.311,.133,.83],
    [-.387,-.417,.122,.94],[-.291,-.471,.135,.99],[-.169,-.491,.201+.049*rise,1],
    [.01,-.495,.323+.057*rise,1],[.188,-.485,.446+.031*rise,1],
    [.303,-.466+.04*rise,.49,.99],[.380,-.43+.067*rise,.486,.948],
    [.438,-.356+.09*rise,.443-.026*rise,.858],[.479,-.22+.061*rise,.335-.045*rise,.697],
    [.499,-.063+.043*rise,.190-.032*rise,.422],[.502,.034,.112,.23],
  ];
  const front=-d*.5;
  const angle=(club.loft-(wedge?10:5))*Math.PI/180;
  const v=Math.sin(angle),z=Math.cos(angle);
  const profiles=steps((path.length-1)*(detail?5:1),t=>{
    const [x,bottom,top,k]=section(path,t*(path.length-1));
    const a=w*x,b=h*bottom,c=h*top;
    const span=Math.min(d*k,(c-b)*.72);
    const offset=span*v,depth=span*z;
    const bevel=Math.min(1,(c-b)/17)*k;
    const side=(1-k)*(1-k)*7;
    const origin=front+side;
    const pt=(y,t)=>[a,y,origin+t];
    const sole=(t,r)=>pt(b+t*offset+r*bevel,t*depth);
    const bottomEdge=b+offset;
    const thick=Math.min(depth*.68,(wedge?5.9:5.15)*k);
    const rear=depth*.94;
    const height=c-bottomEdge;
    const shelf=Math.min(1,Math.max(0,(.19-Math.abs(x-.02))/.048));
    const step=bottomEdge+height*(wedge?.346:.345)+(wedge?2.19*shelf:0);
    const cut=Math.min(1,Math.max(.055,(k-.74)*6),height/13);
    const groove=(dy,amount)=>pt(step+dy*cut,rear*amount);
    const line=wedge?.55:.805;
    return [
      pt(b+2*bevel,0),pt(b+.67*bevel,.33*bevel),sole(.084,-.04),
      sole(.205,-.38),sole(.34,-.52),sole(.497,-.53),sole(.645,-.42),sole(.791,-.108),
      sole(.92,.64),sole(.986,1.77),sole(.997,2.25),
      pt(bottomEdge+Math.min(2.9*bevel,height*.19),rear+.28*bevel),
      groove(-2.14,.979),groove(-line-.39,.945),groove(-line,.902),
      groove(line,.843),groove(line+.24,.786),
      pt(c-3.32*bevel,thick),pt(c-1.96*bevel,thick-.12*bevel),
      pt(c-.71*bevel,thick-.76*bevel),pt(c-.08*bevel,thick-1.95*bevel),
      pt(c,1.91*bevel),pt(c-.47*bevel,.62*bevel),pt(c-1.36*bevel,0),
    ];
  });
  const rows=profiles[0].map((_,i)=>profiles.map(p=>p[i]));
  const satin={tile:'satin',uv:([x,y])=>[.5-x/w,.5+y/h]};
  const skin=(first,last,color,opts={},target=body)=>target.skin(rows.slice(first,last+1),color,{open:true,...opts});
  const metal='#ffffff';
  skin(0,3,metal);
  const label={tile:club.label,uv:([x],_,r)=>[.50+(w*.313-x)/31,r/4]};
  skin(3,7,metal,detail?label:{});
  skin(7,10,metal);
  skin(10,11,'#e4e5e5',{},polish);
  skin(11,13,metal,satin);
  skin(13,14,'#e1e2e4');
  skin(14,15,(_,i)=>{
    const x=rows[14][i][0]/w;
    return x>-.348&&x<.421?'#393a3c':'#efeff0';
  });
  skin(15,16,'#939596');
  skin(16,18,metal,satin);
  if(wedge){
    skin(18,20,metal,{},polish);
    skin(20,23,metal);
  }else skin(18,23,metal);
  body.skin([rows[23],rows[0]],metal,{tile:'iron',open:true,uv:([x,y])=>[.5-x/w,.5-y/h]});
  body.cap(profiles[0],metal);
  body.cap(profiles.at(-1),metal,{flip:true});

  // A thin polymer channel on the sole of the long and middle irons.
  if(!wedge){
    const slot=(r,lift)=>profiles.slice(detail?18:4,detail?38:8).map((p,i,arr)=>{
      const t=Math.min(1,.24+Math.min(i,arr.length-1-i)*.84);
      return p[4].map((x,j)=>x+(p[5][j]-x)*(.56+.37*r*t)+(j===1?-z:j===2?v:0)*lift);
    });
    body.skin([slot(-1,.08),slot(-.88,.237),slot(.88,.237),slot(1,.08)],'#36393a',{open:true});
  }
}
