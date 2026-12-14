import {makeBatches} from './ptcg-glossary.js';
// Do not hide the source until all pieces of a long paragraph are translated.
export function inlineResults(blocks,results,warnings={}){
 const ids=new Map();
 for(const item of makeBatches(blocks).flat()){const index=Number(item.id.split(':')[0]);if(!ids.has(index))ids.set(index,[]);ids.get(index).push(item.id);}
 return Array.from(ids,([index,keys])=>({index,keys})).filter(r=>r.keys.every(k=>typeof results[k]==='string'&&results[k].trim())).map(r=>({index:r.index,text:r.keys.map(k=>results[k]).join(''),warning:r.keys.some(k=>warnings[k])}));
}
