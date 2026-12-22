// Stable course order. Only the opener shares an Augusta terrain export.
export const alpineHoles=[
  ['tea-olive','Pinecrest',4,445,[.8,-.6]],
  ['larkspur','Larkspur Shelf',3,165,[-.8,-.6]],
  ['marmot','Marmot Hills',4,412,[.6,.8]],
  ['braids','Braided Creek',5,536,[-.6,-.8]],
  ['quarry','The Quarry',4,368,[1,0]],
  ['mirror','Mirror Lake',4,426,[.8,.6]],
  ['cirque','Glacial Cirque',3,192,[-1,0]],
  ['switchback','Switchback Pass',5,561,[0,-1]],
  ['alpenglow','Alpenglow',4,427,[-.6,.8]],
].map(([id,name,par,yards,wind],i)=>({
  id,number:i+1,name,par,yards,wind,
  terrain:i?'alpine/terrain/hole-'+(i+1):'terrain/hole-1',
}));
