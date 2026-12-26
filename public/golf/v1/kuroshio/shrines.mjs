import {Batch,tint,mix} from './geometry.mjs';

const {sin,cos}=Math;
const red=tint('#e54116',1.4),lacquer=tint('#a4240f'),cream=tint('#fff3cf');
const lead=tint('#28393a'),gold=tint('#f4af38'),timber=tint('#492f21');

function shimenawa(g,x,y,z,sag,span){
  const straw=tint('#bc944d');
  const at=t=>[x+(t-.5)*span,y-sag*sin(t*Math.PI),z];
  for(let j=0;j<18;j++)g.pole(at(j/18),at((j+1)/18),.012,.012,straw,4);
  for(let j=0;j<5;j++){
    const [u,v,w]=at((j+.5)/5);
    g.pole([u,v,w],[u,v-.105,w],.007,.024,straw,6);
    const [a,b]=at((j+1)/5-.05);
    for(let k=0;k<3;k++){
      const dx=a-k*.012,dy=b-k*.03;
      g.quad([dx-.03,dy-.021,w],[dx+.004,dy-.051,w],
        [dx+.019,dy-.029,w],[dx-.019,dy,w],cream);
    }
  }
}

export function torii(){
  const g=new Batch();
  for(const sign of [-1,1]){
    const x=.782*sign;
    g.pole([x,-.11,0],[x,.28,0],.148,.134,lead,14);
    g.pole([x,.28,0],[x,.298,0],.135,.134,gold,14);
    g.pole([x,.29,0],[x*.925,1.75,0],.117,.093,red,14);
    g.pole([x*.925,1.724,0],[x*.925,1.77,0],.142,.142,lead,14);
    g.pole([x*.925,1.766,0],[x*.925,1.81,0],.12,.111,gold,14);
    for(const side of [-1,1]){
      g.pole([x,0,side*.38],[x,.13,side*.38],.067,.067,lead,8);
      g.pole([x,.13,side*.38],[x,.65,side*.38],.054,.047,red,8);
      g.box([x,.65,side*.38],[.124,.053,.144],lead);
      g.box([x,.53,side*.224],[.068,.097,.54],red);
    }
    g.box([.91*sign,1.528,0],[.045,.13,.15],lead);
    g.box([1.11*sign,1.421,0],[.035,.156,.148],gold);
  }
  g.box([0,1.415,0],[2.2,.15,.135],red);
  g.box([0,1.64,0],[.175,.37,.133],lacquer);
  g.box([0,1.64,.079],[.248,.338,.023],gold);
  g.box([0,1.64,.094],[.205,.289,.01],lead);
  for(let i=0;i<3;i++)g.box([0,1.56+i*.078,.104],[.041,.036,.009],gold,.71*i);
  shimenawa(g,0,1.342,.043,.14,1.55);
  // The kasagi curves upward at each end. Build the painted underside,
  // black cap and narrow brass trim as a single continuous profile.
  for(const [w,y,h,d,c] of [[1.32,1.84,.154,.221,red],[1.39,1.949,.105,.303,lead],[1.41,2.02,.019,.32,gold]]){
    const p=(u,k,s)=>[w*u,y+.157*u**4+.5*k*h,s*d*.5];
    for(let j=0;j<20;j++){
      const a=j/10-1,b=(j+1)/10-1;
      for(const sign of [-1,1]){
        g.quad(p(a,-1,sign),p(b,-1,sign),p(b,1,sign),p(a,1,sign),c);
        g.quad(p(a,sign,-1),p(b,sign,-1),p(b,sign,1),p(a,sign,1),c);
      }
    }
    for(const u of [-1,1])g.quad(p(u,-1,-1),p(u,-1,1),p(u,1,1),p(u,1,-1),c);
  }
  return g;
}

// A hipped roof built from concave rows. Lift the four tips independently
// from the pitched planes and cap the exposed ridge with ceramic tiles.
export function roof(g,y,halfWidth,halfDepth,rise,cap,tiles=lead){
  for(let side=0;side<4;side++){
    const s=side<2?1:-1;
    const p=(u,t,h=0)=>{
      const w=mix(halfWidth,cap,t),d=halfDepth*(1-t);
      const r=y+rise*(.42*t+.58*t*t)+rise*.341*u**4*(1-t)**3+h;
      return side%2?[w*s,r,-d*u*s]:[w*u*s,r,d*s];
    };
    for(let i=0;i<14;i++){
      const a=i/7-1,b=(i+1)/7-1;
      g.quad(p(a,0,-.047),p(b,0,-.047),p(b,0),p(a,0),timber,tiles);
      g.quad(p(a,0,-.05),p(b,0,-.05),p(b,.77,-.05),p(a,.77,-.05),lacquer);
      g.pole(p(a,0),p(b,0),.013,.013,tiles,5);
      for(let j=0;j<4;j++){
        const lo=j/4,hi=lo+.25;
        g.quad(p(a,lo),p(b,lo),p(b,hi),p(a,hi),tint(tiles,.83+.24*(i%2)+j*.084));
        if(!i)g.pole(p(a,lo,.012),p(a,hi,.012),.022,.022,tiles,5);
      }
    }
    g.pole(p(-1,0),p(-1,0,.048),.019,.011,gold,5);
  }
  if(cap)g.box([0,y+rise,0],[2*cap+.12,.058,.075],tiles);
}

export function pagoda(tiers=5){
  const g=new Batch();
  g.box([0,-.137,0],[1.02,.275,1.02],tint('#625853'));
  g.box([0,.047,0],[1.11,.105,1.11],tint('#b2a58b'));
  let y=.1;
  for(let j=0;j<tiers;j++){
    const r=.422-.031*j,h=j?.329:.473;
    g.box([0,y+.02,0],[2*r+.23,.051,2*r+.23],red);
    g.box([0,y+.061,0],[2*r+.245,.036,2*r+.245],timber);
    g.box([0,y+h*.5,0],[2*r,h,2*r],j?cream:timber);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      const pos=(x,z,h)=>[x*cos(a)+z*sin(a),y+h,z*cos(a)-x*sin(a)];
      for(let k=-2;k<2;k++){
        const x=k*r*.5;
        g.box(pos(x,r+.009,h*.52),[.042,h,.052],red,a);
        const panel=pos(x+.25*r,r+.003,h*.48);
        g.box(panel,[.32*r,h*.35,.012],j?timber:cream,a);
        g.box(pos(x+.22*r,r+.023,h*.48),[.012,h*.36,.02],red,a);
        g.box(pos(x,r+.085,.105),[.028,.16,.028],red,a);
      }
      for(const v of [.09,.176,h-.045])g.box(pos(0,r+.082,v),[2*r+.19,.022,.025],red,a);
    }
    y+=h;
    roof(g,y,r+.286,r+.286,j===tiers-1?.298:.282,0);
    y+=.132;
  }
  g.pole([0,y+.046,0],[0,y+.87,0],.04,.008,gold,8);
  for(let j=0;j<9;j++){
    const r=.106-.008*j;
    g.pole([0,y+.206+j*.056,0],[0,y+.234+j*.056,0],r,r*.65,gold,10);
  }
  return g;
}

export function bridge(length,rise){
  const g=new Batch();
  const arc=(t,z,h)=>[length*(t-.5),rise*4*t*(1-t)+h,z];
  for(let j=0;j<24;j++){
    const a=j/24,b=(j+1)/24;
    g.quad(arc(a,-.127,0),arc(b,-.127,0),arc(b,.127,0),arc(a,.127,0),tint('#986644',1-.163*(j%2)));
    for(const s of [-.125,.125]){
      g.quad(arc(a,s,-.069),arc(b,s,-.069),arc(b,s,0),arc(a,s,0),lacquer,red);
      for(const h of [.045,.105])g.pole(arc(a,s,h),arc(b,s,h),.01,.01,red,5);
      if(j%2===0){
        g.pole(arc(a,s,0),arc(a,s,.145),.013,.012,red,5);
        g.pole(arc(a,s,.145),arc(a,s,.163),.017,.013,gold,5);
      }
      if(j===5||j===19)g.pole(arc(a,s,-1.2),arc(a,s,-.015),.029,.029,timber,6);
    }
  }
  return g;
}
