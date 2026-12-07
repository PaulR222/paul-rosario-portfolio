export function golfAudio() {
  let context, master, noise;
  let recordings;
  let enabled=true;
  try { enabled=localStorage.getItem('landing-spot-sound')!=='off'; } catch { /* Storage is optional. */ }
  const sources=new Map(['drive','strike','putt'].map(name=>[
    name,fetch(new URL('./audio/'+name+'.wav',import.meta.url))
      .then(response=>response.ok?response.arrayBuffer():null)
      .catch(()=>null),
  ]));

  function unlock() {
    if(!enabled)return;
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Audio)return;
    if(!context){
      try { context=new Audio(); } catch { return; }
      master=context.createGain();
      master.gain.value=.49;
      master.connect(context.destination);
      noise=context.createBuffer(1,Math.floor(context.sampleRate*.34),context.sampleRate);
      const samples=noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=2*Math.random()-1;
      recordings=new Map(Array.from(sources,([name,source])=>[
        name,source.then(bytes=>bytes?context.decodeAudioData(bytes):null).catch(()=>null),
      ]));
    }
    if(context.state==='suspended')context.resume().catch(()=>{});
  }

  function tone(now,frequency,end,duration,volume,type='sine',attack=.005){
    const oscillator=context.createOscillator();
    const envelope=context.createGain();
    oscillator.type=type;
    oscillator.frequency.setValueAtTime(frequency,now);
    oscillator.frequency.exponentialRampToValueAtTime(end,now+duration);
    envelope.gain.setValueAtTime(.0001,now);
    envelope.gain.exponentialRampToValueAtTime(volume,now+attack);
    envelope.gain.exponentialRampToValueAtTime(.0001,now+duration);
    oscillator.connect(envelope).connect(master);
    oscillator.start(now);
    oscillator.stop(now+duration+.02);
  }

  function crunch(now,frequency,end,duration,volume,type='bandpass'){
    const source=context.createBufferSource();
    const filter=context.createBiquadFilter();
    const envelope=context.createGain();
    source.buffer=noise;
    filter.type=type;
    filter.Q.value=.86;
    filter.frequency.setValueAtTime(frequency,now);
    filter.frequency.exponentialRampToValueAtTime(end,now+duration);
    envelope.gain.setValueAtTime(volume,now);
    envelope.gain.exponentialRampToValueAtTime(.0001,now+duration);
    source.connect(filter).connect(envelope).connect(master);
    source.start(now);
    source.stop(now+duration);
  }

  return {
    get enabled(){return enabled;},
    unlock,
    toggle(){
      enabled=!enabled;
      try {localStorage.setItem('landing-spot-sound',enabled?'on':'off');} catch { /* Storage is optional. */ }
      if(enabled)unlock();
      if(master)master.gain.setTargetAtTime(enabled ? .49 : 0,context.currentTime,.018);
      return enabled;
    },
    play(event,power=1){
      if(!enabled||!context)return;
      const now=context.currentTime;
      if(recordings.has(event)){
        recordings.get(event).then(buffer=>{
          if(!buffer||!enabled)return;
          const source=context.createBufferSource();
          const level=context.createGain();
          source.buffer=buffer;
          level.gain.value=event==='putt'?.63+power*.26:.58+power*.39;
          source.connect(level).connect(master);
          source.start();
        });
      }else if(event==='sand'){
        crunch(now,800,270,.22,.28,'lowpass');
        tone(now,125,65,.08,.08);
      }else if(event==='land'){
        crunch(now,850,220,.085,.21,'lowpass');
        tone(now,190,80,.09,.22);
      }else if(event==='splash'){
        crunch(now,1100,330,.28,.30);
        tone(now,190,310,.15,.16);
        tone(now+.065,275,505,.14,.11);
      }else if(event==='cup'){
        // Dry lip tick, a lower impact from the liner, then two diminishing ball taps.
        crunch(now,3100,1650,.034,.27);
        tone(now,1570,1460,.052,.19,'sine',.001);
        tone(now,2270,2110,.026,.085,'sine',.001);
        for(const [delay,strength] of [[.035,1],[.085,.52],[.119,.23]]){
          crunch(now+delay,1900,620,.048,.21*strength);
          tone(now+delay,386,322,.17,.39*strength,'sine',.002);
          tone(now+delay,812,771,.13,.16*strength,'sine',.001);
          tone(now+delay,1230,1160,.072,.09*strength,'sine',.001);
        }
      }
    },
  };
}
