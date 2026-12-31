// Lighting is a visual preference. The round and its scores still belong to the course.
const choices=new Map();
const key=course=>'landing-spot-light-'+course;

export function lightingFor(course,options){
  if(course==='augusta')return 'daylight';
  const light=options?.get('light');
  if(light==='golden'||light==='daylight')return light;
  if(choices.has(course))return choices.get(course);
  try{
    const saved=localStorage.getItem(key(course));
    if(saved==='golden'||saved==='daylight')return saved;
  }catch{/* Storage is optional. */}
  return 'golden';
}

export function chooseLighting(course,light){
  if(course==='augusta')return;
  choices.set(course,light);
  try{localStorage.setItem(key(course),light);}catch{/* Play links carry the selection too. */}
}
